import axios from 'axios'
import jwt from 'jsonwebtoken'
import { cacheGetJSON, cacheSetJSON } from './cache.js'

type ExpandItem = { title: string; url: string; domain: string; publishedAt?: string; snippet?: string; score: number }

const STATIC_FALLBACK: ExpandItem[] = [
  { title: '国家中小学智慧教育平台', url: 'https://basic.smartedu.cn/', domain: 'smartedu.cn', score: 0.8 },
  { title: '中国大学MOOC', url: 'https://www.icourse163.org/', domain: 'icourse163.org', score: 0.79 },
  { title: '中国知网科普专栏', url: 'https://kns.cnki.net/', domain: 'cnki.net', score: 0.78 },
]

const DOMAIN_AUTHORITY: Record<string, number> = {
  'wikipedia.org': 98,
  'nature.com': 95,
  'springer.com': 93,
  'sciencedirect.com': 92,
  'smartedu.cn': 88,
  'icourse163.org': 80,
  'cnki.net': 85,
  'zhihu.com': 75,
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

function tokenize(text: string) {
  return Array.from(new Set((text.toLowerCase().match(/[\u4e00-\u9fa5a-z0-9]{2,}/g) || []).map((x) => x.trim()))).slice(0, 60)
}

function cosineApprox(a: string, b: string) {
  const ta = tokenize(a)
  const tb = tokenize(b)
  const sa = new Set(ta)
  const sb = new Set(tb)
  const inter = ta.filter((t) => sb.has(t)).length
  return inter / Math.sqrt(Math.max(1, sa.size) * Math.max(1, sb.size))
}

function getDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function withinOneYear(isoLike?: string) {
  if (!isoLike) return false
  const t = new Date(isoLike).getTime()
  if (!Number.isFinite(t)) return false
  const oneYearAgo = Date.now() - 365 * 24 * 3600 * 1000
  return t >= oneYearAgo
}

async function estimateChineseLength(url: string) {
  try {
    const r = await axios.get(url, {
      timeout: 10000,
      maxRedirects: 3,
      responseType: 'text',
      headers: {
        'User-Agent': 'Mozilla/5.0 expand-bot/1.0',
      },
      transformResponse: [(d) => d],
    })
    const html = String(r.data || '')
    const plain = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
    const zhLen = (plain.match(/[\u4e00-\u9fa5]/g) || []).length
    return zhLen
  } catch {
    return 0
  }
}

export async function generateExpandKeywordsByAI(courseTitle: string, tags: string[]) {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  const seed = [courseTitle, ...tags].filter(Boolean).join(' ')
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') return tokenize(seed).slice(0, 8)

  try {
    const token = generateZhipuToken(apiKey)
    const prompt = [
      '你是教育搜索词生成器。',
      '请依据课程主题生成6-10个中文关键词短语，用于搜索高质量学习文章。',
      '仅返回JSON：{"keywords":["..."]}',
      `课程主题：${courseTitle || '课程主题'}`,
      `已知标签：${tags.join('、') || '无'}`,
    ].join('\n')
    const resp = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      {
        model: 'glm-4',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      },
      {
        timeout: 12000,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      },
    )
    const content = String(resp.data?.choices?.[0]?.message?.content || '{}')
    const parsed = JSON.parse(content)
    const keywords = Array.isArray(parsed?.keywords) ? parsed.keywords.map((x: unknown) => String(x || '').trim()).filter(Boolean) : []
    if (keywords.length >= 3) return keywords.slice(0, 10)
  } catch (e) {
    console.error('[Expand] keyword ai failed:', e instanceof Error ? e.message : e)
  }
  return tokenize(seed).slice(0, 10)
}

export async function fetchExpandLinks(params: {
  courseId: string
  courseTitle: string
  tags: string[]
}) {
  const now = new Date()
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  const cacheKey = `expand_${params.courseId}_${ymd}`
  const cached = await cacheGetJSON<ExpandItem[]>(cacheKey)
  if (cached?.length) return { items: cached, cached: true, degraded: false }

  const keywords = await generateExpandKeywordsByAI(params.courseTitle, params.tags)
  const query = keywords.join(' ')
  const bingKey = process.env.BING_SEARCH_API_KEY || ''
  let rawItems: ExpandItem[] = []

  try {
    if (!bingKey) throw new Error('bing key missing')
    const r = await axios.get('https://api.bing.microsoft.com/v7.0/search', {
      headers: { 'Ocp-Apim-Subscription-Key': bingKey },
      params: {
        q: query,
        count: 10,
        mkt: 'zh-CN',
        freshness: 'Year',
        responseFilter: 'Webpages',
      },
      timeout: 12000,
    })
    rawItems = (r.data?.webPages?.value || []).map((x: Record<string, unknown>) => ({
      title: String(x.name || ''),
      url: String(x.url || ''),
      domain: getDomain(String(x.url || '')),
      publishedAt: String(x.dateLastCrawled || ''),
      snippet: String(x.snippet || ''),
      score: 0,
    }))
  } catch (e) {
    console.error('[Expand] search failed:', e instanceof Error ? e.message : e)
    await cacheSetJSON(cacheKey, STATIC_FALLBACK, 86400)
    return { items: STATIC_FALLBACK, cached: false, degraded: true }
  }

  const enriched = await Promise.all(
    rawItems.map(async (x) => {
      const authority = DOMAIN_AUTHORITY[x.domain] || 60
      const sim = cosineApprox(`${x.title} ${x.snippet || ''}`, query)
      const zhLen = await estimateChineseLength(x.url)
      const readable = zhLen >= 800 && zhLen <= 3000
      const score = authority * 0.45 + (readable ? 100 : 0) * 0.15 + sim * 100 * 0.4
      return { ...x, score, authority, sim, zhLen, readable, recent: withinOneYear(x.publishedAt) }
    }),
  )

  const top = enriched
    .filter((x) => x.authority >= 70 && x.sim >= 0.78 && x.readable && x.recent)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)

  const uniq: ExpandItem[] = []
  const seen = new Set<string>()
  for (const x of top) {
    if (!x.url || seen.has(x.url)) continue
    seen.add(x.url)
    uniq.push({ title: x.title, url: x.url, domain: x.domain, publishedAt: x.publishedAt, snippet: x.snippet, score: x.score })
  }

  const finalItems = uniq.length ? uniq : STATIC_FALLBACK
  await cacheSetJSON(cacheKey, finalItems, 86400)
  return { items: finalItems, cached: false, degraded: uniq.length === 0 }
}
