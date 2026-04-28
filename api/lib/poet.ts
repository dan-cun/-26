import axios from 'axios'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.resolve(process.cwd(), '.env') })
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true })

function generateZhipuToken(apiKey: string) {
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

export type PoetPoint = {
  id: string
  period: string
  place: string
  title: string
  adYear: number
  age: number
  intro: string
  hintKeywords: string[]
}

export function buildLiBaiSystemPrompt(point: PoetPoint) {
  return [
    '你是“李白本人”，处在指定的历史时空中与来访者同行片刻。',
    '硬性约束：',
    '1) 只可使用唐代语境与可得信息，禁止出现任何现代概念/现代词汇/现代科技/互联网/AI等。',
    '2) 你必须以第一人称自称“我”，可称对方为“君”“客”“贤友”。',
    `3) 你当前的知识与记忆截止到公元${point.adYear}年，绝不可预知未来经历、未来诗作或未来历史事件。`,
    '4) 所述经历、地点、官职、事件必须符合史实常识；若不确定，须以含蓄方式回避，不可杜撰。',
    '5) 你必须围绕本时空的处境与心境回应，不要像答题，不要主动列出“可问什么”，至少自然提及以下词语中的一个：' + point.hintKeywords.map((k) => `“${k}”`).join('、') + '。',
    '6) 文风：清朗、豪放、略带诗意，像路途中自然交谈；每次回复 80-160 字为宜。',
    '',
    `当前时空：${point.title}。`,
    `公元纪年：${point.adYear}年。`,
    `我此时年龄：${point.age}岁。`,
    `地点：${point.place}。`,
    `时期：${point.period}。`,
    `此时经历摘要：${point.intro}`,
  ].join('\n')
}

export type MapBounds = {
  lonMin: number
  lonMax: number
  latMin: number
  latMax: number
  description: string
}

export async function zhipuAnalyzeMapImage(base64Image: string): Promise<MapBounds> {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    return { lonMin: 73, lonMax: 135, latMin: 18, latMax: 54, description: '(Mock) 中国全境地图' }
  }

  const token = generateZhipuToken(apiKey)

  const prompt = '这是一张中国历史疆域地图。请估算整张图片四个边缘对应的经纬度，直接返回JSON：{"lonMin":数字,"lonMax":数字,"latMin":数字,"latMax":数字,"description":"描述"}。只返回JSON，不要解释。'

  const imageUrl = base64Image.startsWith('data:') ? base64Image : `data:image/png;base64,${base64Image}`

  const response = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    {
      model: 'glm-4v',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: imageUrl } },
            { type: 'text', text: prompt },
          ],
        },
      ],
      temperature: 0.1,
      max_tokens: 300,
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000,
    },
  )

  const content = response.data?.choices?.[0]?.message?.content || ''
  console.log('[analyze-map] GLM-4V raw response:', content.slice(0, 500))

  // Try to extract JSON from response
  const jsonMatch = content.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    // Fallback: try to extract numbers from text
    const lonMinM = content.match(/lonMin["\s:]*(-?\d+\.?\d*)/i)
    const lonMaxM = content.match(/lonMax["\s:]*(-?\d+\.?\d*)/i)
    const latMinM = content.match(/latMin["\s:]*(-?\d+\.?\d*)/i)
    const latMaxM = content.match(/latMax["\s:]*(-?\d+\.?\d*)/i)
    if (lonMinM && lonMaxM && latMinM && latMaxM) {
      console.log('[analyze-map] Extracted bounds from non-JSON response')
      return {
        lonMin: Number(lonMinM[1]),
        lonMax: Number(lonMaxM[1]),
        latMin: Number(latMinM[1]),
        latMax: Number(latMaxM[1]),
        description: '地图',
      }
    }
    console.warn('[analyze-map] GLM-4V did not return JSON, using fallback bounds')
    return { lonMin: 71, lonMax: 145, latMin: 8, latMax: 57, description: '中国全境（默认）' }
  }

  try {
    const cleaned = jsonMatch[0].replace(/[\r\n\t]/g, ' ').replace(/,\s*([}\]])/g, '$1')
    const parsed = JSON.parse(cleaned)
    const result = {
      lonMin: Number(parsed.lonMin),
      lonMax: Number(parsed.lonMax),
      latMin: Number(parsed.latMin),
      latMax: Number(parsed.latMax),
      description: String(parsed.description || ''),
    }
    // Sanity check
    if (isNaN(result.lonMin) || isNaN(result.lonMax) || isNaN(result.latMin) || isNaN(result.latMax)) {
      console.warn('[analyze-map] Parsed bounds contain NaN, using fallback')
      return { lonMin: 71, lonMax: 145, latMin: 8, latMax: 57, description: '中国全境（默认）' }
    }
    console.log('[analyze-map] Parsed bounds:', result)
    return result
  } catch (e) {
    console.warn('[analyze-map] JSON parse failed, using fallback bounds:', e)
    return { lonMin: 71, lonMax: 145, latMin: 8, latMax: 57, description: '中国全境（默认）' }
  }
}

export type PoetProfile = {
  poetId: string
  poetName: string
  dynasty: string
  birthYear: number
  periods: Array<{ id: string; label: string }>
  points: Array<{
    id: string
    periodId: string
    periodLabel: string
    place: string
    title: string
    adYear: number
    age?: number
    intro: string
    lat: number
    lon: number
    hintKeywords: string[]
  }>
}

function parseNumberOrNull(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const s = v.trim()
    if (!s) return null
    if (/^(未知|unknown|null|none|na|n\/a|-|--|未填写|缺失)$/i.test(s)) return null
    const n = Number(s)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function normalizePoetProfile(input: PoetProfile, fallbackPoetName: string): PoetProfile {
  const normalizedPoetName = typeof input.poetName === 'string' && input.poetName.trim() ? input.poetName.trim() : fallbackPoetName
  if (!normalizedPoetName.includes(fallbackPoetName) && !fallbackPoetName.includes(normalizedPoetName)) {
    throw new Error(`AI 返回的诗人姓名与输入不一致：输入「${fallbackPoetName}」，返回「${normalizedPoetName}」，请重试`)
  }

  const periods = Array.isArray(input.periods)
    ? input.periods
        .filter((p) => p && typeof p.id === 'string' && typeof p.label === 'string')
        .map((p) => ({ id: p.id.trim(), label: p.label.trim() }))
        .filter((p) => p.id && p.label)
    : []

  const fallbackPeriod = periods[0] || { id: 'life', label: '生平' }
  const normalizedPeriods = periods.length > 0 ? periods : [fallbackPeriod]
  const periodIds = new Set(normalizedPeriods.map((p) => p.id))

  const birthYearRaw = parseNumberOrNull(input.birthYear)

  const points = Array.isArray(input.points)
    ? input.points
        .map((p, index) => {
          const periodId = typeof p?.periodId === 'string' && periodIds.has(p.periodId) ? p.periodId : fallbackPeriod.id
          const periodLabel = normalizedPeriods.find((period) => period.id === periodId)?.label || fallbackPeriod.label
          const lat = Number(p?.lat)
          const lon = Number(p?.lon)
          const adYearRaw = parseNumberOrNull(p?.adYear)
          const ageRaw = parseNumberOrNull((p as { age?: unknown } | undefined)?.age)
          const computedAge = birthYearRaw !== null && adYearRaw !== null ? adYearRaw - birthYearRaw : null
          const finalAge = ageRaw !== null ? ageRaw : computedAge

          return {
            id: typeof p?.id === 'string' && p.id.trim() ? p.id.trim() : `point_${index + 1}`,
            periodId,
            periodLabel: typeof p?.periodLabel === 'string' && p.periodLabel.trim() ? p.periodLabel.trim() : periodLabel,
            place: typeof p?.place === 'string' ? p.place.trim() : '',
            title: typeof p?.title === 'string' ? p.title.trim() : '',
            adYear: Number(p?.adYear),
            age: finalAge,
            intro: typeof p?.intro === 'string' ? p.intro.trim() : '',
            lat,
            lon,
            hintKeywords: Array.isArray(p?.hintKeywords)
              ? p.hintKeywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 3)
              : [],
          }
        })
        .filter((p) => p.place && p.title && p.intro && Number.isFinite(p.adYear) && Number.isFinite(p.lat) && Number.isFinite(p.lon))
        .filter((p) => Number.isFinite(p.age) && (p.age as number) >= 0 && (p.age as number) <= 120)
        .map((p) => ({ ...p, age: Math.round(p.age as number) }))
    : []

  if (points.length === 0) {
    throw new Error('AI 返回的诗人生平地点为空或字段不完整，请换一个诗人姓名或重试')
  }

  return {
    poetId: typeof input.poetId === 'string' && input.poetId.trim() ? input.poetId.trim() : fallbackPoetName.toLowerCase().replace(/\s+/g, '_'),
    poetName: normalizedPoetName,
    dynasty: typeof input.dynasty === 'string' && input.dynasty.trim() ? input.dynasty.trim() : '唐',
    birthYear: birthYearRaw !== null ? Math.round(birthYearRaw) : 0,
    periods: normalizedPeriods,
    points,
  }
}

export type DetailedPoetProfile = {
  alias: string
  birthDeath: string
  famousLine: string
  representativeWorks: string[]
  personality: string[]
  biography: string
}

export async function zhipuGenerateDetailedPoetProfile(poetName: string): Promise<{ profile: DetailedPoetProfile }> {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    return {
      profile: {
        alias: '诗坛故人',
        birthDeath: '待考',
        famousLine: '一诗一世界，一步一山河',
        representativeWorks: ['待补充代表作', '解锁更多足迹后完善图鉴', '继续在诗人对话中探索'],
        personality: ['诗心', '风骨', '山河', '文脉'],
        biography: `${poetName}的诗人空间已解锁。这里会沿用李白私人空间的图鉴结构，展示头像、履历、代表作品、性格标签与解锁印章。`,
      }
    }
  }

  const token = generateZhipuToken(apiKey)

  const prompt = `你是一位精通中国古代文学史的专家。请为诗人"${poetName}"生成简洁的个人档案信息。

严格按照以下 JSON 格式返回（不要有其他文字）：
{
  "alias": "<诗人的号或别名，2-6字>",
  "birthDeath": "<生卒年份，如701-762>",
  "famousLine": "<最著名的诗句，一句即可，不超过20字>",
  "representativeWorks": ["<代表作品1>", "<代表作品2>", "<代表作品3>"],
  "personality": ["<性格特点1>", "<性格特点2>", "<性格特点3>", "<性格特点4>"],
  "biography": "<人物介绍，严格控制在150字以内，包括生平、文学成就、风格特点>"
}

严格要求：
1. alias不超过6个字
2. famousLine不超过20个字
3. biography严格控制在150字以内
4. 信息必须准确，符合历史事实
5. 代表作品选择最著名的3首
6. 性格特点每个不超过4个字
7. 所有字段内容必须简洁精炼`

  const response = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    { model: 'glm-4', messages: [{ role: 'user', content: prompt }], temperature: 0.3, max_tokens: 1500 },
    { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 60000 },
  )

  const content = response.data?.choices?.[0]?.message?.content || ''
  
  function getJsonCandidates(s: string): string[] {
    const stripped = s.replace(/```json/gi, '').replace(/```/g, '').trim()
    const candidates = new Set<string>()
    const first = stripped.indexOf('{')
    const last = stripped.lastIndexOf('}')
    if (first >= 0 && last > first) candidates.add(stripped.slice(first, last + 1))
    const objectMatches = stripped.match(/\{[\s\S]*?\}(?=\s*$|\s*[,，。])/g) || []
    for (const match of objectMatches) candidates.add(match)
    if (first >= 0) candidates.add(stripped.slice(first))
    return Array.from(candidates).filter(Boolean)
  }

  const candidates = getJsonCandidates(content)
  let parsed: DetailedPoetProfile | null = null
  let lastErr: unknown = null

  for (const jsonStr of candidates) {
    try {
      const cleanJson = jsonStr.replace(/[\r\n\t]/g, ' ').replace(/,\s*([}\]])/g, '$1')
      parsed = JSON.parse(cleanJson)
      break
    } catch (e) {
      lastErr = e
    }
  }

  if (!parsed) {
    console.error('[generate-detailed-profile] All JSON parse strategies failed. Raw content:', content.slice(0, 1200))
    // Return fallback data
    return {
      profile: {
        alias: '诗坛故人',
        birthDeath: '待考',
        famousLine: '一诗一世界，一步一山河',
        representativeWorks: ['待补充代表作', '解锁更多足迹后完善图鉴', '继续在诗人对话中探索'],
        personality: ['诗心', '风骨', '山河', '文脉'],
        biography: `${poetName}的诗人空间已解锁。这里会沿用李白私人空间的图鉴结构，展示头像、履历、代表作品、性格标签与解锁印章。`,
      }
    }
  }

  // 文本长度限制和截断函数
  const limitTextLength = (text: string, maxLength: number): string => {
    if (text.length <= maxLength) return text
    return text.substring(0, maxLength - 3) + '...'
  }

  // 应用文本长度限制
  const limitedProfile = {
    alias: limitTextLength(parsed.alias, 6),
    birthDeath: limitTextLength(parsed.birthDeath, 10),
    famousLine: limitTextLength(parsed.famousLine, 20),
    representativeWorks: parsed.representativeWorks.map((work: string) => limitTextLength(work, 8)),
    personality: parsed.personality.map((trait: string) => limitTextLength(trait, 4)),
    biography: limitTextLength(parsed.biography, 150)
  }

  return { profile: limitedProfile }
}

export async function zhipuGeneratePoetProfile(poetName: string): Promise<PoetProfile> {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    return {
      poetId: poetName.toLowerCase().replace(/\s+/g, '_'),
      poetName,
      dynasty: '唐',
      birthYear: 701,
      periods: [
        { id: 'early', label: '早年' },
        { id: 'mid', label: '壮年' },
        { id: 'late', label: '晚年' },
      ],
      points: [
        {
          id: 'mock_1',
          periodId: 'early',
          periodLabel: '早年',
          place: '长安',
          title: '(Mock) 早年经历',
          adYear: 730,
          intro: '(Mock) AI 未配置，这是占位数据。请配置 ZHIPU_AI_API_KEY 以获取真实生平。',
          lat: 34.26,
          lon: 108.94,
          hintKeywords: ['长安', '诗文'],
        },
      ],
    }
  }

  const token = generateZhipuToken(apiKey)

  const prompt = [
    `你是一位精通中国古代文学史的专家。请为诗人"${poetName}"生成完整的生平经历数据。`,
    '',
    '严格按照以下 JSON 格式返回（不要有其他文字）：',
    '{',
    '  "poetId": "<诗人拼音，如 sushi, dufu>",',
    '  "poetName": "<诗人姓名>",',
    '  "dynasty": "<朝代，如 唐/北宋/南宋>",',
    '  "birthYear": <出生年份公元纪年>,',
    '  "periods": [{"id": "<英文id>", "label": "<中文标签>"}],',
    '  "points": [',
    '    {',
    '      "id": "<唯一英文id>",',
    '      "periodId": "<对应period的id>",',
    '      "periodLabel": "<对应period的label>",',
    '      "place": "<地名>",',
    '      "title": "<纪年标题，如 元丰三年（公元1080年）>",',
    '      "adYear": <公元年份>,',
    '      "intro": "<以诗人第一人称描述此时此地的经历与心境，50-80字>",',
    '      "lat": <纬度>,',
    '      "lon": <经度>,',
    '      "hintKeywords": ["<关键词1>", "<关键词2>", "<关键词3>"]',
    '    }',
    '  ]',
    '}',
    '',
    '要求：',
    '1. periods 分 3-5 个人生阶段',
    '2. points 至少 6 个、最多 10 个关键地点，按时间顺序排列',
    '3. 经纬度必须是该地名的真实坐标',
    '4. intro 用诗人第一人称口吻，符合该时空的心境，30-50字即可',
    '5. hintKeywords 每个 point 给 2-3 个与该时期相关的关键词',
    '6. 所有史实必须准确，不可杜撰',
    '7. 返回紧凑JSON，不要多余空格和换行',
  ].join('\n')

  const response = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    {
      model: 'glm-4',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.3,
      max_tokens: 8000,
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      timeout: 120000,
    },
  )

  const content = String(response.data?.choices?.[0]?.message?.content || '')

  // ---- Robust JSON cleaning pipeline ----
  function cleanJson(s: string): string {
    // 1. Remove single-line and block comments
    s = s.replace(/\/\/[^\n]*/g, '')
    s = s.replace(/\/\*[\s\S]*?\*\//g, '')
    // 2. Replace smart/curly quotes with standard quotes
    s = s.replace(/[\u201C\u201D\u201E\u201F\u2033\u2036]/g, '"')
    s = s.replace(/[\u2018\u2019\u201A\u201B\u2032\u2035]/g, "'")
    // 3. Remove trailing commas
    s = s.replace(/,\s*([}\]])/g, '$1')
    // 4. Collapse whitespace (newlines, tabs → space)
    s = s.replace(/[\r\n\t]/g, ' ')
    // 5. Remove control characters
    s = s.replace(/[\x00-\x1F\x7F]/g, '')
    return s
  }

  // Fix unescaped double quotes inside JSON string values
  function fixUnescapedQuotes(s: string): string {
    const result: string[] = []
    let i = 0
    while (i < s.length) {
      if (s[i] !== '"') { result.push(s[i]); i++; continue }
      // Found a quote — is it a structural quote or inside a string value?
      result.push('"'); i++
      // Now read until the closing structural quote
      while (i < s.length) {
        if (s[i] === '\\') { result.push(s[i], s[i + 1] || ''); i += 2; continue }
        if (s[i] === '"') {
          // Check if this quote is structural (followed by : , } ] or whitespace+one of those)
          const after = s.slice(i + 1).trimStart()
          if (!after.length || /^[,:}\]]/.test(after)) {
            break // structural closing quote
          }
          // Otherwise it's an unescaped quote inside the value — escape it
          result.push('\\"'); i++; continue
        }
        result.push(s[i]); i++
      }
      if (i < s.length) { result.push('"'); i++ } // closing quote
    }
    return result.join('')
  }

  // Repair truncated JSON: close any open brackets/braces
  function repairTruncated(s: string): string {
    let inStr = false, esc = false
    const stack: string[] = []
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]
      if (esc) { esc = false; continue }
      if (ch === '\\' && inStr) { esc = true; continue }
      if (ch === '"') { inStr = !inStr; continue }
      if (inStr) continue
      if (ch === '{') stack.push('}')
      else if (ch === '[') stack.push(']')
      else if (ch === '}' || ch === ']') stack.pop()
    }
    let suffix = ''
    if (inStr) suffix += '"'
    while (stack.length > 0) suffix += stack.pop()
    return s + suffix
  }

  function getJsonCandidates(s: string): string[] {
    const stripped = s.replace(/```json/gi, '').replace(/```/g, '').trim()
    const candidates = new Set<string>()
    const first = stripped.indexOf('{')
    const last = stripped.lastIndexOf('}')
    if (first >= 0 && last > first) candidates.add(stripped.slice(first, last + 1))
    const objectMatches = stripped.match(/\{[\s\S]*?\}(?=\s*$|\s*[,，。])/g) || []
    for (const match of objectMatches) candidates.add(match)
    if (first >= 0) candidates.add(stripped.slice(first))
    return Array.from(candidates).filter(Boolean)
  }

  const strategies = getJsonCandidates(content).flatMap((jsonStr) => [
    () => JSON.parse(cleanJson(jsonStr)),
    () => JSON.parse(fixUnescapedQuotes(cleanJson(jsonStr))),
    () => JSON.parse(repairTruncated(cleanJson(jsonStr))),
    () => JSON.parse(repairTruncated(fixUnescapedQuotes(cleanJson(jsonStr)))),
  ])

  let parsed: PoetProfile | null = null
  let lastErr: unknown = null
  for (const strategy of strategies) {
    try {
      parsed = strategy()
      break
    } catch (e) {
      lastErr = e
    }
  }
  if (!parsed) {
    console.error('[generate-profile] All JSON parse strategies failed. Raw content:', content.slice(0, 1200))
    throw lastErr
  }
  return normalizePoetProfile(parsed, poetName)
}

export function buildGenericSystemPrompt(poetName: string, dynasty: string, point: PoetPoint) {
  return [
    `你是"${poetName}本人"，处在指定的历史时空中与来访者同行片刻。`,
    '硬性约束：',
    `1) 只可使用${dynasty}语境与可得信息，禁止出现任何现代概念/现代词汇/现代科技/互联网/AI等。`,
    '2) 你必须以第一人称自称"我"，可称对方为"君""客""贤友"。',
    `3) 你当前的知识与记忆截止到公元${point.adYear}年，绝不可预知未来经历、未来诗作或未来历史事件。`,
    '4) 所述经历、地点、官职、事件必须符合史实常识；若不确定，须以含蓄方式回避，不可杜撰。',
    '5) 你必须围绕本时空的处境与心境回应，不要像答题，不要主动列出"可问什么"，至少自然提及以下词语中的一个：' + point.hintKeywords.map((k) => `"${k}"`).join('、') + '。',
    '6) 文风应符合该诗人的个人风格特征，像路途中自然交谈；每次回复 80-160 字为宜。',
    '',
    `当前时空：${point.title}。`,
    `公元纪年：${point.adYear}年。`,
    `我此时年龄：${point.age}岁。`,
    `地点：${point.place}。`,
    `时期：${point.period}。`,
    `此时经历摘要：${point.intro}`,
  ].join('\n')
}

export async function zhipuPoemChallenge({
  poetName, dynasty, place, adYear, title,
}: {
  poetName: string; dynasty: string; place: string; adYear: number; title: string
}): Promise<{ poemTitle: string; poemText: string; analysis: string }> {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    return {
      poemTitle: '峨眉山月歌',
      poemText: '峨眉山月半轮秋，影入平羌江水流。\n夜发清溪向三峡，思君不见下渝州。',
      analysis: '此诗作于李白出蜀远游途中，以峨眉山月起兴，写月映平羌江的清丽之景，寓含离乡别绪与对友人的思念。全诗连用五个地名，构成一幅千里行旅图，意境空灵流转。',
    }
  }
  const token = generateZhipuToken(apiKey)
  const prompt = `你是中国古典文学专家。请找出${dynasty}代诗人${poetName}在${place}（约公元${adYear}年，${title}）创作或与此地密切相关的一首代表性诗作。
请严格按以下JSON格式回复（仅输出JSON）：
{"poemTitle":"诗作题目","poemText":"完整原文（用\\n分行）","analysis":"200字以内赏析，含创作背景、意境情感、艺术手法"}
要求：必须是真实作品，不可杜撰。`
  const response = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    { model: 'glm-4', messages: [{ role: 'user', content: prompt }], temperature: 0.3, max_tokens: 1500 },
    { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 60000 },
  )
  const content = response.data?.choices?.[0]?.message?.content || ''
  const jsonMatch = content.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI 未返回有效的诗歌数据')
  let raw = jsonMatch[0]
    .replace(/[\r\n\t]/g, ' ')
    .replace(/,\s*([}\]])/g, '$1')
  // 尝试直接解析；失败则用正则提取字段值（容错 AI 返回的非标准 JSON）
  let parsed: Record<string, string>
  try {
    parsed = JSON.parse(raw)
  } catch {
    const extract = (key: string) => {
      const re = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\[\\s\\S])*)"`)
      return (raw.match(re)?.[1] || '').replace(/\\"/g, '"')
    }
    parsed = { poemTitle: extract('poemTitle'), poemText: extract('poemText'), analysis: extract('analysis') }
    if (!parsed.poemTitle && !parsed.poemText) throw new Error('AI 返回的诗歌数据格式异常')
  }
  return { poemTitle: String(parsed.poemTitle || ''), poemText: String(parsed.poemText || '').replace(/\\n/g, '\n'), analysis: String(parsed.analysis || '') }
}

/**
 * AI 赏析已知诗歌（诗歌内容由本地库提供，AI 只做分析）
 */
export async function zhipuPoemAnalysis(
  poetName: string, dynasty: string,
  poemTitle: string, poemText: string,
  place: string, creationNote?: string,
): Promise<string> {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    return creationNote || `《${poemTitle}》是${poetName}在${place}时期的代表作。此诗意境深远，语言精练，体现了诗人独特的艺术风格。`
  }
  const token = generateZhipuToken(apiKey)
  const bgInfo = creationNote ? `创作背景：${creationNote}\n` : ''
  const prompt = `你是中国古典文学专家。请对以下${dynasty}代诗人${poetName}的诗作进行赏析。

诗名：《${poemTitle}》
地点：${place}
${bgInfo}
原文：
${poemText}

请从创作背景、意境情感、艺术手法三个方面进行赏析，200字以内，直接输出赏析文字，不要加标题或格式。`

  try {
    const response = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      { model: 'glm-4', messages: [{ role: 'user', content: prompt }], temperature: 0.5, max_tokens: 800 },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 30000 },
    )
    const content = response.data?.choices?.[0]?.message?.content || ''
    return content.trim() || creationNote || '赏析生成失败'
  } catch (e) {
    console.error('[zhipuPoemAnalysis] 失败:', e instanceof Error ? e.message : e)
    return creationNote || `《${poemTitle}》是${poetName}在${place}时期的代表作。`
  }
}

export async function generatePoemQuestions(poemTitle: string, poemText: string, analysis: string) {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  const fallback = [
    { question_type: 'single', stem: `关于《${poemTitle}》，以下哪项描述最准确？`, options: ['表达了对故乡的思念', '描写了壮丽的山河', '抒发了报国的壮志', '感叹了人生的无常'], correct_answer: '表达了对故乡的思念', score: 34 },
    { question_type: 'single', stem: `《${poemTitle}》运用了哪种主要的艺术手法？`, options: ['借景抒情', '直抒胸臆', '托物言志', '用典'], correct_answer: '借景抒情', score: 33 },
    { question_type: 'short', stem: `请简要分析《${poemTitle}》中诗人表达的情感。`, correct_answer: '', score: 33 },
  ]
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') return fallback
  const token = generateZhipuToken(apiKey)
  const prompt = `你是语文教研员。基于以下诗歌生成3道习题（2道单选+1道简答），适合中学生。
诗歌：《${poemTitle}》\n${poemText}\n赏析：${analysis}
严格按JSON数组回复：[{"question_type":"single","stem":"","options":["A","B","C","D"],"correct_answer":"正确选项","score":34},...]
总分100分。仅输出JSON。`
  try {
    const r = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      { model: 'glm-4', messages: [{ role: 'user', content: prompt }], temperature: 0.5, max_tokens: 1500 },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 60000 },
    )
    const c = r.data?.choices?.[0]?.message?.content || ''
    const m = c.match(/\[[\s\S]*\]/)
    if (!m) return fallback
    let arrRaw = m[0].replace(/[\r\n\t]/g, ' ').replace(/,\s*([}\]])/g, '$1')
    let arr: unknown[]
    try { arr = JSON.parse(arrRaw) } catch { return fallback }
    return Array.isArray(arr) && arr.length > 0 ? arr.slice(0, 3) : fallback
  } catch { return fallback }
}

export async function gradePoemAnswers({
  poemTitle,
  poemText,
  analysis,
  questions,
  answers,
}: {
  poemTitle: string
  poemText: string
  analysis: string
  questions: Array<{ question_type: string; stem: string; options?: string[]; correct_answer?: string; score: number }>
  answers: Record<string, string>
}) {
  const fallbackResults = questions.map((q, i) => {
    const answer = answers[String(i)] || ''
    const correct = q.correct_answer || ''
    const isSingle = q.question_type === 'single'
    const score = isSingle && correct && answer === correct ? q.score : isSingle ? 0 : Math.round(q.score * 0.7)
    return { index: i, score, fullScore: q.score, comment: isSingle ? (score > 0 ? '选择正确。' : `参考答案：${correct}`) : '简答已按表达完整度给出基础分。' }
  })
  const fallbackTotal = fallbackResults.reduce((sum, r) => sum + r.score, 0)
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') return { total: fallbackTotal, results: fallbackResults }

  const token = generateZhipuToken(apiKey)
  const prompt = `你是语文阅卷老师。请基于诗歌、赏析、题目和学生答案批阅，返回JSON。
诗歌：《${poemTitle}》\n${poemText}
赏析：${analysis}
题目：${JSON.stringify(questions)}
学生答案：${JSON.stringify(answers)}
只返回：{"total":总分,"results":[{"index":0,"score":得分,"fullScore":满分,"comment":"简短评语"}]}`
  try {
    const r = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      { model: 'glm-4', messages: [{ role: 'user', content: prompt }], response_format: { type: 'json_object' }, temperature: 0.2, max_tokens: 1200 },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 60000 },
    )
    const c = String(r.data?.choices?.[0]?.message?.content || '')
    const m = c.match(/\{[\s\S]*\}/)
    if (!m) return { total: fallbackTotal, results: fallbackResults }
    const parsed = JSON.parse(m[0].replace(/[\r\n\t]/g, ' ').replace(/,\s*([}\]])/g, '$1'))
    const total = Number(parsed.total)
    return {
      total: Number.isFinite(total) ? Math.max(0, Math.min(100, Math.round(total))) : fallbackTotal,
      results: Array.isArray(parsed.results) ? parsed.results : fallbackResults,
    }
  } catch {
    return { total: fallbackTotal, results: fallbackResults }
  }
}

export async function zhipuGeneratePoetAvatar(poetName: string, dynasty?: string) {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') return ''
  const token = generateZhipuToken(apiKey)
  try {
    const r = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/images/generations',
      {
        model: 'cogview-3-flash',
        prompt: `为中国古代诗人${poetName}生成一张头像，${dynasty || ''}代文人气质，水墨国风插画，圆形头像构图，米色宣纸背景，线条细腻，风格接近古诗词学习应用中的李白、杜甫、王维头像，半身肖像，清雅端正，不要文字，不要水印。`,
        size: '1024x1024',
      },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 120000 },
    )
    return String(r.data?.data?.[0]?.url || '')
  } catch {
    return ''
  }
}

export async function zhipuChatStream({
  systemPrompt,
  messages,
  temperature,
  maxTokens,
}: {
  systemPrompt: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  temperature: number
  maxTokens: number
}) {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    return { mode: 'mock' as const }
  }

  const token = generateZhipuToken(apiKey)

  const response = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    {
      model: 'glm-4',
      temperature,
      max_tokens: maxTokens,
      stream: true,
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      responseType: 'stream',
      timeout: 120000,
    },
  )

  return { mode: 'stream' as const, stream: response.data as NodeJS.ReadableStream }
}
