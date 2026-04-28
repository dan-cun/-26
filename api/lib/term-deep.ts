import axios from 'axios'
import jwt from 'jsonwebtoken'
import { cacheGetJSON, cacheSetJSON } from './cache.js'
import { logError, logInfo, logWarn } from './logger.js'

type Context = { subject?: string; grade?: string; edition?: string }

export type DeepExplainResult = {
  term: string
  explain: string
  degraded: boolean
  reason: string
  cached: boolean
}

function ymd(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function ctxKey(ctx: Context) {
  const s = [ctx.subject || '', ctx.grade || '', ctx.edition || ''].join('|')
  return Buffer.from(s).toString('base64url')
}

export function isSensitive(text: string) {
  const list = ['暴力', '色情', '赌博', '毒品', '自杀', '枪支', '爆炸', '邪教']
  return list.some((w) => text.includes(w))
}

export function looksUnfactual(text: string) {
  const risky = ['据统计', '研究表明', '权威数据显示', '世界第一', '唯一', '100%']
  if (risky.some((w) => text.includes(w))) return true
  if (/(\d{4}年|\d{2,}%)\s*/.test(text)) return true
  if (/https?:\/\//i.test(text)) return true
  return false
}

export function enforceLength150to250(text: string) {
  const t = String(text || '').trim().replace(/\s+/g, ' ')
  if (!t) return ''
  if (t.length <= 250 && t.length >= 150) return t
  if (t.length > 250) return t.slice(0, 250)
  return t
}

function generateZhipuToken(apiKey: string) {
  if (!apiKey) return ''
  const [id, secret] = apiKey.split('.')
  if (!id || !secret) return ''
  const payload = {
    api_key: id,
    exp: Math.floor(Date.now() / 1000) + 3600,
    timestamp: Math.floor(Date.now() / 1000),
  }
  /* eslint-disable @typescript-eslint/no-explicit-any */
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    header: { alg: 'HS256', sign_type: 'SIGN' } as any,
  } as any)
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

function buildPrompt(term: string, ctx: Context) {
  const subject = ctx.subject || '未指定学科'
  const grade = ctx.grade || '未指定年级'
  const edition = ctx.edition || '未指定版本'
  return [
    '你是严谨的教学助理。请为给定关键词生成一段结构化、权威且易于理解的解释。',
    '要求：',
    '1) 150–250字中文；2) 必须包含：定义、核心概念、应用场景；3) 不要编造数据、年份、引用来源；4) 避免敏感内容。',
    '5) 只返回JSON：{"explain":"..."}',
    `关键词：${term}`,
    `上下文：学科=${subject}；年级=${grade}；教材版本=${edition}`,
  ].join('\n')
}

async function callZhipuExplain(term: string, ctx: Context, timeoutMs: number) {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    const err = Object.assign(new Error('ZHIPU_AI_API_KEY missing'), { code: 'ASR_AUTH' })
    throw err
  }
  const token = generateZhipuToken(apiKey)
  if (!token) throw new Error('ZHIPU_AI_API_KEY invalid')
  const prompt = buildPrompt(term, ctx)
  const resp = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    {
      model: 'glm-4',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 260,
    },
    {
      timeout: timeoutMs,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    },
  )
  const content = String(resp.data?.choices?.[0]?.message?.content || '{}')
  const parsed = JSON.parse(content)
  const explain = String(parsed?.explain || '').trim()
  return explain
}

async function callOpenAIExplain(term: string, ctx: Context, timeoutMs: number) {
  const apiKey = process.env.OPENAI_API_KEY || ''
  if (!apiKey) throw new Error('OPENAI_API_KEY missing')
  const prompt = buildPrompt(term, ctx)
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.2,
        max_tokens: 260,
      }),
      signal: controller.signal,
    })
    if (!resp.ok) throw new Error(`openai explain failed: ${resp.status}`)
    const json = await resp.json().catch(() => ({})) as Record<string, unknown>
    const content = String(json?.choices?.[0]?.message?.content || '{}')
    const parsed = JSON.parse(content)
    return String(parsed?.explain || '').trim()
  } finally {
    clearTimeout(t)
  }
}

export async function generateDeepExplain(params: {
  termId: string
  termText: string
  ctx: Context
  fallbackExplain: string
})
  : Promise<DeepExplainResult> {
  const term = String(params.termText || '').trim()
  if (!term) {
    return { term: '', explain: '', degraded: true, reason: '关键词为空', cached: false }
  }
  const key = `term_deep_${params.termId}_${ctxKey(params.ctx)}_${ymd()}`
  const cached = await cacheGetJSON<DeepExplainResult>(key)
  if (cached?.explain) return { ...cached, cached: true }

  const started = Date.now()
  const budgetMs = 780
  let explain = ''
  let degraded = false
  let reason = ''

  try {
    const t1 = Math.max(250, budgetMs - (Date.now() - started) - 80)
    explain = await callZhipuExplain(term, params.ctx, Math.min(650, t1))
    logInfo('term_deep_explain_ok', { termId: params.termId, provider: 'zhipu' })
  } catch (e1) {
    logWarn('term_deep_explain_zhipu_failed', { message: String(e1 instanceof Error ? e1.message : e1) })
    try {
      const t2 = Math.max(180, budgetMs - (Date.now() - started) - 80)
      explain = await callOpenAIExplain(term, params.ctx, Math.min(520, t2))
      logInfo('term_deep_explain_ok', { termId: params.termId, provider: 'openai' })
    } catch (e2) {
      degraded = true
      reason = 'AI解释服务异常，已使用缓存/预设内容'
      logError('term_deep_explain_failed', e2, { termId: params.termId })
    }
  }

  explain = enforceLength150to250(explain)
  if (isSensitive(explain)) {
    degraded = true
    reason = 'AI解释包含敏感内容，已使用缓存/预设内容'
    explain = ''
  }
  if (looksUnfactual(explain)) {
    degraded = true
    reason = 'AI解释事实性校验未通过，已使用缓存/预设内容'
    explain = ''
  }
  if (!explain) {
    explain = enforceLength150to250(params.fallbackExplain)
  }
  if (!explain) {
    degraded = true
    reason = reason || '暂无可用解释'
  }

  const out: DeepExplainResult = {
    term,
    explain,
    degraded,
    reason,
    cached: false,
  }
  await cacheSetJSON(key, out, 86400)
  return out
}

