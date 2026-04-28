import axios from 'axios'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.resolve(process.cwd(), '.env') })
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true })

type QuestionType = 'single' | 'multiple' | 'blank'

export type GeneratedQuestion = {
  question_type: QuestionType
  difficulty: number
  stem: string
  options?: string[]
  correct_answer: unknown
  rubric?: { dimensions: Array<{ name: string; weight: number; description: string }> }
  score: number
  expected_seconds: number
  tags: string[]
}

function generateToken(apiKey: string) {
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

export function extractKnowledge(content: string) {
  const text = (content || '').replace(/\s+/g, ' ').trim()
  const formulaMatches = Array.from(new Set((text.match(/[A-Za-z0-9]+\s*[=≈]\s*[^，。；\s]+/g) || []).slice(0, 20)))
  const conceptCandidates = text
    .split(/[。！？；]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8)
    .slice(0, 24)
  const keywords = Array.from(new Set((text.match(/[\u4e00-\u9fa5A-Za-z]{2,12}/g) || []).filter((w) => w.length >= 2))).slice(0, 40)

  return {
    concepts: conceptCandidates,
    formulas: formulaMatches,
    keywords,
  }
}

function fallbackQuestions(knowledge: ReturnType<typeof extractKnowledge>): GeneratedQuestion[] {
  const seedTag = knowledge.keywords.slice(0, 3)
  return [
    {
      question_type: 'single',
      difficulty: 1,
      stem: `以下哪个最能概括本材料核心主题？`,
      options: ['基础概念定义', '案例分析与应用', '历史背景介绍', '实验操作步骤'],
      correct_answer: { answer: '案例分析与应用' },
      score: 20,
      expected_seconds: 60,
      tags: seedTag,
    },
    {
      question_type: 'multiple',
      difficulty: 2,
      stem: `结合材料，以下哪些属于关键知识点？`,
      options: knowledge.keywords.slice(0, 6),
      correct_answer: { answers: knowledge.keywords.slice(0, 3) },
      score: 20,
      expected_seconds: 90,
      tags: seedTag,
    },
    {
      question_type: 'blank',
      difficulty: 3,
      stem: `请补全：该主题强调"____"与"____"的协同。`,
      correct_answer: { answers: knowledge.keywords.slice(0, 2) },
      score: 20,
      expected_seconds: 90,
      tags: seedTag,
    },
    {
      question_type: 'single',
      difficulty: 4,
      stem: `根据材料内容，以下哪个描述最为准确？`,
      options: [
        '仅涉及理论概念',
        '包含理论与实践结合',
        '主要关注历史发展',
        '侧重技术操作流程'
      ],
      correct_answer: { answer: '包含理论与实践结合' },
      score: 20,
      expected_seconds: 120,
      tags: seedTag,
    },
    {
      question_type: 'multiple',
      difficulty: 5,
      stem: `请选出与本材料相关的关键词？`,
      options: knowledge.keywords.slice(0, 6),
      correct_answer: { answers: knowledge.keywords.slice(0, 3) },
      score: 20,
      expected_seconds: 150,
      tags: seedTag,
    },
  ]
}

export async function generateQuestionsByZhipu(content: string, count = 5): Promise<GeneratedQuestion[]> {
  const knowledge = extractKnowledge(content)
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') return fallbackQuestions(knowledge).slice(0, count)

  const token = generateToken(apiKey)
  const prompt = `你是资深教研员。基于材料生成${count}道"难度递进"的客观题，只允许使用以下题型：single（单选）、multiple（多选）、blank（填空）。仅输出JSON数组。字段：
-question_type,difficulty(1-5),stem,options(必填，4个选项),correct_answer,score,expected_seconds,tags(知识点标签数组)。
要求：
1. 所有题目都必须是客观题，禁止生成主观题
2. 单选题提供4个选项，只有1个正确答案
3. 多选题提供4个选项，有2-3个正确答案
4. 填空题提供1-2个填空，答案要准确
5. 总分建议100分。材料如下：
-${content.slice(0, 7000)}`

  try {
    const r = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      {
        model: 'glm-4',
        temperature: 0.7,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 120000,
      },
    )
    const c = r.data?.choices?.[0]?.message?.content || '{}'
    const parsed = JSON.parse(c)
    const arr = Array.isArray(parsed) ? parsed : parsed.questions || []
    if (!Array.isArray(arr) || arr.length === 0) return fallbackQuestions(knowledge).slice(0, count)
    return arr.slice(0, count)
  } catch {
    return fallbackQuestions(knowledge).slice(0, count)
  }
}

export function gradeObjective(question: { question_type: QuestionType; correct_answer: Record<string, unknown>; score: number }, answer: Record<string, unknown>) {
  const q = question
  const a = answer || {}
  const text = String(a.text || '').trim()
  let got = 0
  if (q.question_type === 'single') {
    got = text === String(q.correct_answer?.answer || '') ? q.score : 0
  } else if (q.question_type === 'multiple') {
    const actual = new Set((Array.isArray(a.answers) ? a.answers : text.split(/[，,\s]+/).filter(Boolean)).map((x) => String(x)))
    const expectSet = new Set((Array.isArray(q.correct_answer?.answers) ? q.correct_answer.answers : []).map((x) => String(x)))
    const inter = [...actual].filter((x) => expectSet.has(x)).length
    const precision = actual.size ? inter / actual.size : 0
    const recall = expectSet.size ? inter / expectSet.size : 0
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0
    got = Math.round(q.score * f1)
  } else if (q.question_type === 'blank') {
    const expects = (Array.isArray(q.correct_answer?.answers) ? q.correct_answer.answers : []).map((x) => String(x))
    const hit = expects.filter((e: string) => text.includes(e)).length
    got = Math.round(q.score * (expects.length ? hit / expects.length : 0))
  }
  return { score: got, feedback: got === q.score ? '回答正确，继续保持。' : '有遗漏或错误，请复习相关知识点。' }
}

export async function gradeSubjectiveByZhipu(input: {
  stem: string
  answerText: string
  score: number
  tags: string[]
  rubric?: unknown
  reference?: unknown
}) {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    const keywordHit = (input.tags || []).filter((k) => input.answerText.includes(k)).length
    const sim = Math.min(1, keywordHit / Math.max(1, input.tags.length))
    const rubricScore = Math.round(100 * sim)
    const finalScore = Math.round((input.score * rubricScore) / 100)
    return {
      final_score: finalScore,
      score_100: rubricScore,
      feedback: `命中关键词 ${keywordHit}/${input.tags.length}，建议补充概念定义与案例细节。`,
      suggestions: '按“定义-原理-案例-结论”四步作答。',
      reference_answer: JSON.stringify(input.reference || {}),
      grading_meta: { keywordHit, similarity: sim, mode: 'mock' },
    }
  }

  const token = generateToken(apiKey)
  const prompt = `你是阅卷老师。请按以下规则评分并只返回JSON：
{
 "score_100": 0-100,
 "feedback": "详细点评",
 "suggestions": "改进建议",
 "reference_answer": "参考答案（简洁）",
 "grading_meta": {"semantic":0-1,"keyword":0-1,"rubric":0-1}
}
评分规则：语义相似度40% + 关键词匹配30% + Rubric30%。
题目：${input.stem}
标签：${input.tags.join('、')}
Rubric：${JSON.stringify(input.rubric || {})}
标准答案参考：${JSON.stringify(input.reference || {})}
学生答案：${input.answerText.slice(0, 3000)}`

  try {
    const r = await axios.post(
      'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      {
        model: 'glm-4',
        temperature: 0.2,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      },
      {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        timeout: 120000,
      },
    )
    const c = r.data?.choices?.[0]?.message?.content || '{}'
    const parsed = JSON.parse(c)
    const s100 = Math.max(0, Math.min(100, Number(parsed.score_100 || 0)))
    return {
      final_score: Math.round((input.score * s100) / 100),
      score_100: s100,
      feedback: parsed.feedback || '完成作答。',
      suggestions: parsed.suggestions || '建议补充关键术语与案例论证。',
      reference_answer: parsed.reference_answer || JSON.stringify(input.reference || {}),
      grading_meta: parsed.grading_meta || {},
    }
  } catch {
    return {
      final_score: Math.round(input.score * 0.6),
      score_100: 60,
      feedback: '语义覆盖一般，论证层次偏弱。',
      suggestions: '建议增强结构化表达与关键词覆盖。',
      reference_answer: JSON.stringify(input.reference || {}),
      grading_meta: { mode: 'fallback' },
    }
  }
}

export function computeMasteryUpdate(params: {
  previous: Record<string, number>
  tags: string[]
  score100: number
}) {
  const next = { ...(params.previous || {}) }
  for (const t of params.tags || []) {
    const oldV = Number(next[t] || 0.5)
    const target = Math.max(0, Math.min(1, params.score100 / 100))
    next[t] = Number((oldV * 0.7 + target * 0.3).toFixed(4))
  }
  return next
}

