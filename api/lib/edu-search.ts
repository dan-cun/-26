import axios from 'axios'
import jwt from 'jsonwebtoken'
import { cacheGetJSON, cacheSetJSON } from './cache.js'
import { logError } from './logger.js'

type Context = { subject?: string; grade?: string; edition?: string }

export type EduSearchItem = {
  title: string
  url: string
  snippet: string
  publishedAt: string
  organization: string
  score: number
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

function getDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const ALLOW_SUFFIX = ['.edu.cn', '.gov.cn']
const ALLOW_DOMAIN = [
  'moe.gov.cn',
  'www.moe.gov.cn',
  'cnki.net',
  'www.cnki.net',
  'wanfangdata.com.cn',
  'www.wanfangdata.com.cn',
  'cssn.cn',
  'www.cssn.cn',
  'pku.edu.cn',
  'tsinghua.edu.cn',
  'nju.edu.cn',
  'fudan.edu.cn',
  'cuhk.edu.cn',
]

const BLOCK_DOMAIN = [
  'baidu.com',
  'zhihu.com',
  'csdn.net',
  'blog.csdn.net',
  'so.com',
  'bilibili.com',
  'weixin.qq.com',
]

export function scoreEduDomain(domain: string) {
  const d = domain.toLowerCase()
  if (d === 'moe.gov.cn') return 100
  if (ALLOW_DOMAIN.includes(d)) return 92
  if (ALLOW_SUFFIX.some((s) => d.endsWith(s))) return 88
  if (d.endsWith('.org') || d.endsWith('.org.cn')) return 78
  return 60
}

function withinOneYear(dateStr?: string) {
  if (!dateStr) return false
  const t = new Date(dateStr).getTime()
  if (!Number.isFinite(t)) return false
  const oneYearAgo = Date.now() - 365 * 24 * 3600 * 1000
  return t >= oneYearAgo
}

export function pickEduResults(items: EduSearchItem[]) {
  const seen = new Set<string>()
  const out: EduSearchItem[] = []
  for (const it of items.sort((a, b) => b.score - a.score)) {
    const domain = getDomain(it.url)
    if (!domain) continue
    if (BLOCK_DOMAIN.includes(domain)) continue
    const key = domain + '|' + it.title
    if (seen.has(key)) continue
    if (out.length >= 8) break
    seen.add(key)
    out.push(it)
  }
  return out
}

function shortSnippet(s: string) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  if (!t) return ''
  return t.length > 50 ? t.slice(0, 50) : t
}

const FALLBACK_LINKS: EduSearchItem[] = [
  {
    title: '教育部：课程与教学相关政策解读',
    url: 'https://www.moe.gov.cn/',
    snippet: '教育部发布的课程与教学相关政策与文件入口。',
    publishedAt: new Date().toISOString(),
    organization: '教育部',
    score: 100,
  },
  {
    title: '北京大学：教学资源与学术成果',
    url: 'https://www.pku.edu.cn/',
    snippet: '高校公开教学资源与学术成果入口，可检索相关主题。',
    publishedAt: new Date().toISOString(),
    organization: '北京大学',
    score: 92,
  },
  {
    title: '中国知网：学术论文检索入口',
    url: 'https://www.cnki.net/',
    snippet: '权威学术论文检索入口，可按关键词与学科筛选。',
    publishedAt: new Date().toISOString(),
    organization: 'CNKI',
    score: 92,
  },
]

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

function domainLabel(domain: string) {
  if (!domain) return ''
  if (domain.endsWith('.edu.cn')) return '高校'
  if (domain.endsWith('.gov.cn') || domain === 'moe.gov.cn') return '政府机构'
  return domain
}

function mapRawToItems(raw: Array<Record<string, unknown>>): EduSearchItem[] {
  return raw
    .map((x) => {
      const url = String(x?.url || x?.link || '')
      const domain = getDomain(url)
      const authority = scoreEduDomain(domain)
      const title = String(x?.name || x?.title || '').trim()
      const snippet = shortSnippet(String(x?.snippet || x?.content || ''))
      const publishedAt = String(x?.dateLastCrawled || x?.refer || new Date().toISOString())
      const organization = domainLabel(domain)
      const score = authority
      return { title, url, snippet, publishedAt, organization, score }
    })
    .filter((x) => x.title && x.url)
}

async function filterByRelevance(
  items: EduSearchItem[],
  term: string,
  apiKey: string,
): Promise<EduSearchItem[]> {
  if (items.length === 0) return []
  const token = generateZhipuToken(apiKey)
  const candidates = items.slice(0, 8).map((it, i) => `${i + 1}. 标题：${it.title}\n   链接：${it.url}\n   摘要：${it.snippet}`)
  const prompt = `我正在为术语"${term}"寻找专题参考链接。以下是候选结果：\n\n${candidates.join('\n\n')}\n\n请严格筛选，仅保留满足以下全部条件的结果：\n1. 页面内容**专门讲解**"${term}"（不是泛泛提及）\n2. 是具体的文章/教程/文档页面（不是网站首页、搜索页、目录页）\n3. 标题或URL中包含与"${term}"相关的关键词\n\n输出 JSON 数组，包含符合条件的结果编号，如 [1, 3]。如果全都不符合，输出空数组 []。仅输出 JSON。`

  try {
    const r = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      {
        model: 'glm-4-flash',
        messages: [{ role: 'user', content: prompt }],
      },
      {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        timeout: 15000,
      },
    )
    const content = String(r.data?.choices?.[0]?.message?.content || '')
    const cleaned = content.replace(/```json\s*/g, '').replace(/```/g, '').trim()
    const indices: number[] = JSON.parse(cleaned)
    if (!Array.isArray(indices)) return items
    const selected = indices
      .map((i) => items[i - 1])
      .filter(Boolean)
    return selected.length > 0 ? selected : items
  } catch {
    return items
  }
}

// Trusted knowledge sites — construct direct article URLs for each term
const KNOWLEDGE_SITES = [
  {
    name: '维基百科',
    buildUrl: (term: string) => `https://zh.wikipedia.org/wiki/${encodeURIComponent(term)}`,
    org: '维基百科',
  },
  {
    name: '百度百科',
    buildUrl: (term: string) => `https://baike.baidu.com/item/${encodeURIComponent(term)}`,
    org: '百度百科',
  },
  {
    name: '中国大百科全书',
    buildUrl: (term: string) => `https://www.zgbk.com/ecph/words?SortBy=&word=${encodeURIComponent(term)}`,
    org: '中国大百科全书',
  },
  {
    name: 'Britannica',
    buildUrl: (term: string) => `https://www.britannica.com/search?query=${encodeURIComponent(term)}`,
    org: 'Britannica',
  },
  {
    name: '知乎',
    buildUrl: (term: string) => `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(term)}`,
    org: '知乎',
  },
]

function searchKnowledgeSites(term: string): EduSearchItem[] {
  return KNOWLEDGE_SITES.map((site) => ({
    title: `${site.name} - ${term}`,
    url: site.buildUrl(term),
    snippet: `${site.org}上关于"${term}"的专题页面`,
    publishedAt: new Date().toISOString(),
    organization: site.org,
    score: 100,
  }))
}

export async function eduSearch(params: { termId: string; term: string; ctx: Context }) {
  const term = String(params.term || '').trim()
  if (!term) {
    return { items: [], degraded: true, reason: '关键词为空', cached: false }
  }

  const cacheKey = `term_search_v3_${params.termId}_${ctxKey(params.ctx)}_${ymd()}`
  const cached = await cacheGetJSON<{ items: EduSearchItem[]; degraded: boolean; reason: string }>(cacheKey)
  if (cached?.items?.length) return { ...cached, cached: true }

  const items = searchKnowledgeSites(term)
  const out = {
    items,
    degraded: false,
    reason: '',
  }
  await cacheSetJSON(cacheKey, out, 86400)
  return { ...out, cached: false }
}

