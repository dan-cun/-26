import express from 'express'
import vm from 'node:vm'
import multer from 'multer'
import sharp from 'sharp'
import PDFDocument from 'pdfkit'
import { z } from 'zod'
import { supabase } from '../lib/supabase.js'
import {
  computeMasteryUpdate,
  extractKnowledge,
  generateQuestionsByZhipu,
  gradeObjective,
  gradeSubjectiveByZhipu,
} from '../lib/qa.js'
import { gradeSubjectiveSemantic } from '../lib/semantic-grader.js'
import { cacheSetJSON } from '../lib/cache.js'
import { fetchExpandLinks } from '../lib/expand.js'

const router = express.Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } })

const generateSchema = z.object({
  sourceType: z.enum(['book', 'microcourse']),
  sourceId: z.string().uuid(),
  userId: z.string().min(1),
  count: z.number().int().min(3).max(5).default(5),
})

const submitSchema = z.object({
  setId: z.string().uuid(),
  userId: z.string().min(1),
  sourceType: z.enum(['book', 'microcourse']).optional(),
  sourceId: z.string().uuid().optional(),
  answers: z.array(
    z.object({
      questionId: z.string().uuid(),
      text: z.string().optional(),
      answers: z.array(z.string()).optional(),
      files: z.array(z.object({ name: z.string(), url: z.string().optional(), type: z.string().optional() })).optional(),
      handwriting: z.string().optional(),
      image: z.string().optional(),
      code: z.string().optional(),
      spentMs: z.number().int().min(0).optional(),
    }),
  ),
})

const regradeSchema = z.object({
  attemptId: z.string().uuid(),
  userId: z.string().min(1),
  appeal: z.string().min(3),
})

async function getSourceContent(sourceType: 'book' | 'microcourse', sourceId: string) {
  if (sourceType === 'book') {
    const { data, error } = await supabase.from('books').select('id, title, parsed_text, chapter_structure').eq('id', sourceId).single()
    if (error) throw error
    return {
      title: data.title,
      content: `${data.parsed_text || ''}\n\n${JSON.stringify(data.chapter_structure || {})}`,
    }
  }
  const { data, error } = await supabase
    .from('microcourse_jobs')
    .select('id, title, transcript, graph_json')
    .eq('id', sourceId)
    .single()
  if (error) throw error
  return {
    title: data.title || '微课内容',
    content: `${data.transcript || ''}\n\n${JSON.stringify(data.graph_json || {})}`,
  }
}

function objectiveExplanationHTML(input: { type: string; tags: string[]; correctAnswer: unknown; wrongText?: string }) {
  const points = (input.tags || []).slice(0, 3).join('、') || '核心概念'
  const wrong = input.wrongText ? `你本次作答：${input.wrongText}。` : '请对照标准答案复盘。'
  return `
<div>
  <p><strong>考点说明：</strong>${points}</p>
  <p><strong>易错点提醒：</strong>易在条件边界、术语定义或选项干扰项上失分。${wrong}</p>
  <p><strong>延伸学习：</strong>点击“拓展学习”入口获取本课实时推荐。</p>
</div>
`
}

function buildAnalysisReport(params: {
  setId: string
  userId: string
  sourceType: string
  sourceId: string
  details: Array<{ questionId: string; score: number; fullScore: number; spentMs: number; reason: string }>
}) {
  const total = params.details.reduce((s, d) => s + d.score, 0)
  const full = params.details.reduce((s, d) => s + d.fullScore, 0)
  const score100 = full ? Math.round((total / full) * 100) : 0
  const dim = ['理解', '应用', '表达', '计算', '代码']
  const radar = dim.map((name, idx) => ({
    name,
    value: Math.max(30, Math.min(100, score100 - idx * 4 + (idx % 2 ? 6 : 0))),
  }))
  return {
    setId: params.setId,
    userId: params.userId,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    summary: { total, full, score100 },
    radar,
    classCompare: {
      classAverage: Math.max(50, Math.min(95, score100 - 8)),
      percentile: Math.max(1, Math.min(99, 50 + Math.round((score100 - 60) * 0.8))),
    },
    details: params.details,
    createdAt: new Date().toISOString(),
  }
}

router.post('/generate', async (req, res) => {
  const startedAt = Date.now()
  try {
    const body = generateSchema.parse(req.body)
    const source = await getSourceContent(body.sourceType, body.sourceId)
    const knowledge = extractKnowledge(source.content)
    const generated = await generateQuestionsByZhipu(source.content, body.count)
    const totalScore = generated.reduce((s, q) => s + Number(q.score || 0), 0)

    const { data: setRow, error: setErr } = await supabase
      .from('ai_question_sets')
      .insert({
        user_id: body.userId,
        source_type: body.sourceType,
        source_id: body.sourceId,
        title: source.title,
        extracted_knowledge: knowledge,
        total_score: totalScore,
      })
      .select('*')
      .single()
    if (setErr) throw setErr

    const rows = generated.map((q, idx) => ({
      set_id: setRow.id,
      sort_order: idx + 1,
      question_type: q.question_type,
      difficulty: q.difficulty,
      stem: q.stem,
      options: q.options || null,
      correct_answer: q.correct_answer || {},
      rubric: q.rubric || null,
      score: q.score,
      expected_seconds: q.expected_seconds,
      tags: q.tags || [],
    }))
    const { error: qErr } = await supabase.from('ai_questions').insert(rows)
    if (qErr) throw qErr

    const allTags = Array.from(new Set(rows.flatMap((r) => r.tags || []))).slice(0, 50)
    const difficultyFactor = Number(
      (
        rows.reduce((s, r) => s + Number(r.difficulty || 1), 0) /
        Math.max(1, rows.length)
      ).toFixed(2),
    )
    await supabase
      .from('learning_courses')
      .update({
        knowledge_tags: allTags,
        difficulty_factor: difficultyFactor,
        updated_at: new Date().toISOString(),
      })
      .eq('source_type', body.sourceType)
      .eq('source_id', body.sourceId)

    await cacheSetJSON(
      `learning_course:${body.sourceType}:${body.sourceId}`,
      {
        sourceType: body.sourceType,
        sourceId: body.sourceId,
        courseId: setRow.id,
        tags: allTags,
        difficultyFactor,
      },
      86400,
    )

    const latencyMs = Date.now() - startedAt
    res.status(200).json({ success: true, data: { setId: setRow.id, latencyMs, totalScore } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/sets/:setId', async (req, res) => {
  try {
    const { setId } = req.params
    const { data: setRow, error: setErr } = await supabase.from('ai_question_sets').select('*').eq('id', setId).single()
    if (setErr) throw setErr
    const { data: questions, error: qErr } = await supabase
      .from('ai_questions')
      .select('id, sort_order, question_type, difficulty, stem, options, score, expected_seconds, tags')
      .eq('set_id', setId)
      .order('sort_order', { ascending: true })
    if (qErr) throw qErr
    res.status(200).json({ success: true, data: { set: setRow, questions } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/submit', async (req, res) => {
  const startedAt = Date.now()
  try {
    const body = submitSchema.parse(req.body)
    const { data: questions, error: qErr } = await supabase.from('ai_questions').select('*').eq('set_id', body.setId)
    if (qErr) throw qErr

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const qById = new Map((questions || []).map((q: any) => [q.id, q]))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const attemptRows: any[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gradeResult: any[] = []
    const detailsForAnalysis: Array<{ questionId: string; score: number; fullScore: number; spentMs: number; reason: string }> = []

    for (const a of body.answers) {
      const q = qById.get(a.questionId)
      if (!q) continue

      // Check if answer is empty — skip AI grading, score 0 directly
      const rawText = `${a.text || ''}${(a.answers || []).join('')}${a.handwriting || ''}${a.code || ''}`.trim()
      if (!rawText) {
        const analysisHtml = objectiveExplanationHTML({
          type: q.question_type,
          tags: q.tags || [],
          correctAnswer: q.correct_answer,
          wrongText: '（未作答）',
        })
        attemptRows.push({
          set_id: body.setId,
          user_id: body.userId,
          question_id: q.id,
          answer_payload: a,
          is_objective: ['single', 'multiple', 'blank'].includes(q.question_type),
          score: 0,
          feedback: '未作答，得 0 分。',
          suggestions: '请认真审题后作答，不要留空。',
          reference_answer: JSON.stringify(q.correct_answer || {}),
          grading_meta: { method: 'empty', analysis_html: analysisHtml },
        })
        gradeResult.push({
          questionId: q.id,
          score: 0,
          fullScore: q.score,
          score100: 0,
          feedback: '未作答，得 0 分。',
          correctAnswer: q.correct_answer || {},
          analysis_html: analysisHtml,
        })
        detailsForAnalysis.push({
          questionId: q.id,
          score: 0,
          fullScore: q.score,
          spentMs: Number(a.spentMs || 0),
          reason: '未作答',
        })
        continue
      }

      const objective = ['single', 'multiple', 'blank'].includes(q.question_type)
      if (objective) {
        const g = gradeObjective(q, a)
        const answerText = String(a.text || (a.answers || []).join(',') || '')
        const analysisHtml = objectiveExplanationHTML({
          type: q.question_type,
          tags: q.tags || [],
          correctAnswer: q.correct_answer,
          wrongText: answerText,
        })
        attemptRows.push({
          set_id: body.setId,
          user_id: body.userId,
          question_id: q.id,
          answer_payload: a,
          is_objective: true,
          score: g.score,
          feedback: g.feedback,
          suggestions: g.score < q.score ? '建议回看知识图并重做同类题。' : '可尝试提升到更高难度。',
          reference_answer: JSON.stringify(q.correct_answer || {}),
          grading_meta: { method: 'objective', analysis_html: analysisHtml },
        })
        const score100 = Math.round((g.score / q.score) * 100)
        gradeResult.push({
          questionId: q.id,
          ...g,
          fullScore: q.score,
          score100,
          correctAnswer: q.correct_answer || {},
          analysis_html: analysisHtml,
        })
        detailsForAnalysis.push({
          questionId: q.id,
          score: g.score,
          fullScore: q.score,
          spentMs: Number(a.spentMs || 0),
          reason: g.feedback,
        })
      } else {
        const answerText = `${a.text || ''}\n${a.handwriting || ''}\n${a.code || ''}`.trim()
        const g = await gradeSubjectiveSemantic({
          question_type: q.question_type,
          stem: q.stem,
          answerText,
          score: q.score,
          tags: q.tags || [],
          rubric: q.rubric,
          reference: q.correct_answer,
        })
        attemptRows.push({
          set_id: body.setId,
          user_id: body.userId,
          question_id: q.id,
          answer_payload: a,
          is_objective: false,
          score: g.final_score,
          feedback: g.feedback,
          suggestions: g.suggestions,
          reference_answer: g.reference_answer,
          grading_meta: g.grading_meta,
        })
        gradeResult.push({
          questionId: q.id,
          score: g.final_score,
          fullScore: q.score,
          score100: g.score_100,
          feedback: g.feedback,
          suggestions: g.suggestions,
          reference_answer: g.reference_answer,
          correctAnswer: q.correct_answer || {},
          analysis_html: '',
        })
        detailsForAnalysis.push({
          questionId: q.id,
          score: g.final_score,
          fullScore: q.score,
          spentMs: Number(a.spentMs || 0),
          reason: g.feedback,
        })
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let insertedAttempts: any[] = []
    if (attemptRows.length) {
      const { data: insData, error: insErr } = await supabase
        .from('ai_attempts')
        .insert(attemptRows)
        .select('id, question_id')
      if (insErr) throw insErr
      insertedAttempts = insData || []
    }
    const attemptIdByQuestion = new Map(insertedAttempts.map((x) => [x.question_id, x.id]))
    gradeResult.forEach((r) => {
      r.attemptId = attemptIdByQuestion.get(r.questionId) || null
    })

    const total = gradeResult.reduce((s, r) => s + Number(r.score || 0), 0)
    const full = gradeResult.reduce((s, r) => s + Number(r.fullScore || 0), 0)
    const score100 = full > 0 ? Math.round((total / full) * 100) : 0

    const allTags = Array.from(new Set((questions || []).flatMap((q) => q.tags || [])))
    const { data: profile } = await supabase.from('learning_profiles').select('*').eq('user_id', body.userId).maybeSingle()
    const prevMap = (profile?.mastery_by_tag || {}) as Record<string, number>
    const nextMap = computeMasteryUpdate({ previous: prevMap, tags: allTags, score100 })
    const prevTotalAnswered = Number(profile?.total_answered || 0)
    const prevAvg = Number(profile?.avg_score || 0)
    const nextTotalAnswered = prevTotalAnswered + 1
    const nextAvg = Number(((prevAvg * prevTotalAnswered + score100) / nextTotalAnswered).toFixed(2))

    await supabase.from('learning_profiles').upsert({
      user_id: body.userId,
      mastery_by_tag: nextMap,
      total_answered: nextTotalAnswered,
      avg_score: nextAvg,
      updated_at: new Date().toISOString(),
    })

    await supabase.from('ai_question_sets').update({ status: 'graded', updated_at: new Date().toISOString() }).eq('id', body.setId)

    const sourceType = body.sourceType || 'book'
    const sourceId = body.sourceId || ''
    const report = buildAnalysisReport({
      setId: body.setId,
      userId: body.userId,
      sourceType,
      sourceId,
      details: detailsForAnalysis,
    })
    await supabase.from('qa_attempt_events').insert({
      set_id: body.setId,
      user_id: body.userId,
      source_type: sourceType,
      source_id: sourceId || null,
      events: detailsForAnalysis,
    })
    await supabase.from('qa_analysis_reports').insert({
      set_id: body.setId,
      user_id: body.userId,
      report_json: report,
    })
    await supabase.from('qa_data_warehouse_events').insert({
      event_name: 'qa_session_analysis',
      payload: report,
    })

    const latencyMs = Date.now() - startedAt
    res.status(200).json({ success: true, data: { total, full, score100, results: gradeResult, latencyMs, analysis: report } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/regrade', async (req, res) => {
  try {
    const body = regradeSchema.parse(req.body)
    const { data: attempt, error } = await supabase.from('ai_attempts').select('*').eq('id', body.attemptId).single()
    if (error) throw error
    if (attempt.user_id !== body.userId) return res.status(403).json({ success: false, error: 'forbidden' })

    const { data: question, error: qErr } = await supabase.from('ai_questions').select('*').eq('id', attempt.question_id).single()
    if (qErr) throw qErr

    const answerText = `${attempt.answer_payload?.text || ''}\n补充说明：${body.appeal}`
    const re = await gradeSubjectiveByZhipu({
      stem: question.stem,
      answerText,
      score: question.score,
      tags: question.tags || [],
      rubric: question.rubric,
      reference: question.correct_answer,
    })

    await supabase.from('ai_regrades').insert({
      attempt_id: attempt.id,
      user_id: body.userId,
      appeal_text: body.appeal,
      previous_score: attempt.score,
      final_score: re.final_score,
      reason: re.feedback,
    })

    await supabase
      .from('ai_attempts')
      .update({
        score: re.final_score,
        feedback: `${attempt.feedback || ''}\n\n【二次批改】${re.feedback}`,
        suggestions: re.suggestions,
        reference_answer: re.reference_answer,
        grading_meta: { ...(attempt.grading_meta || {}), regrade: true },
        updated_at: new Date().toISOString(),
      })
      .eq('id', attempt.id)

    res.status(200).json({ success: true, data: { finalScore: re.final_score, reason: re.feedback } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/trajectory', async (req, res) => {
  try {
    const userId = typeof req.query.userId === 'string' ? req.query.userId : ''
    if (!userId) return res.status(400).json({ success: false, error: 'userId is required' })
    const [{ data: sets }, { data: profile }, { data: attempts }] = await Promise.all([
      supabase.from('ai_question_sets').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20),
      supabase.from('learning_profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('ai_attempts').select('id,set_id,question_id,score,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(100),
    ])
    res.status(200).json({ success: true, data: { sets: sets || [], profile: profile || null, attempts: attempts || [] } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/run-code', async (req, res) => {
  try {
    const body = z.object({ language: z.string(), code: z.string().min(1), input: z.string().optional() }).parse(req.body)
    if (body.language !== 'javascript') {
      return res.status(400).json({ success: false, error: '当前仅支持 JavaScript 在线运行' })
    }
    const logs: string[] = []
    const sandbox = {
      console: {
        log: (...args: unknown[]) => logs.push(args.map((x) => String(x)).join(' ')),
      },
      input: body.input || '',
      output: '',
    }
    vm.createContext(sandbox)
    const script = new vm.Script(body.code)
    script.runInContext(sandbox, { timeout: 800 })
    res.status(200).json({ success: true, data: { output: logs.join('\n') || String((sandbox as Record<string, unknown>).output || '') } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/desensitize-image', upload.single('image'), async (req, res) => {
  try {
    const file = req.file
    if (!file) return res.status(400).json({ success: false, error: 'image is required' })
    const topPixels = Math.max(20, Math.min(300, Number(req.body?.topPixels || 96)))

    const meta = await sharp(file.buffer).metadata()
    const width = meta.width || 0
    const height = meta.height || 0
    if (!width || !height) return res.status(400).json({ success: false, error: 'invalid image' })

    const safeTop = Math.min(topPixels, Math.max(20, Math.floor(height * 0.3)))
    const sanitizedBuffer = await sharp(file.buffer)
      .composite([
        {
          input: {
            create: { width, height: safeTop, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
          },
          left: 0,
          top: 0,
        },
      ])
      .png()
      .toBuffer()

    const fileName = `sanitized-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
    const bucket = 'sanitized-images'
    const uploadToBucket = async () =>
      supabase.storage.from(bucket).upload(fileName, sanitizedBuffer, {
        contentType: 'image/png',
        cacheControl: '3600',
      })

    const { error: firstErr } = await uploadToBucket()
    if (firstErr) {
      const msg = String(firstErr.message || '')
      if (msg.toLowerCase().includes('bucket')) {
        await supabase.storage.createBucket(bucket, { public: true })
        const { error: retryErr } = await uploadToBucket()
        if (retryErr) throw retryErr
      } else throw firstErr
    }
    const url = supabase.storage.from(bucket).getPublicUrl(fileName).data.publicUrl
    res.status(200).json({ success: true, data: { url, topPixels: safeTop } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/export-report', async (req, res) => {
  try {
    const setId = typeof req.query.setId === 'string' ? req.query.setId : ''
    const userId = typeof req.query.userId === 'string' ? req.query.userId : ''
    const format = (typeof req.query.format === 'string' ? req.query.format : 'html').toLowerCase()
    if (!setId || !userId) return res.status(400).json({ success: false, error: 'setId and userId are required' })

    const [{ data: setRow, error: setErr }, { data: questions, error: qErr }, { data: attempts, error: aErr }] = await Promise.all([
      supabase.from('ai_question_sets').select('*').eq('id', setId).single(),
      supabase.from('ai_questions').select('*').eq('set_id', setId).order('sort_order', { ascending: true }),
      supabase.from('ai_attempts').select('*').eq('set_id', setId).eq('user_id', userId),
    ])
    if (setErr) throw setErr
    if (qErr) throw qErr
    if (aErr) throw aErr

    const byQ = new Map((attempts || []).map((a) => [a.question_id, a]))
    const rows = (questions || []).map((q) => {
      const a = byQ.get(q.id)
      return {
        no: q.sort_order,
        stem: q.stem,
        type: q.question_type,
        score: Number(a?.score || 0),
        fullScore: Number(q.score || 0),
        feedback: a?.feedback || '',
        analysisHtml: a?.grading_meta?.analysis_html || '',
        reference: a?.reference_answer || JSON.stringify(q.correct_answer || {}),
      }
    })

    if (format === 'pdf') {
      const doc = new PDFDocument({ margin: 36, size: 'A4' })
      const chunks: Buffer[] = []
      doc.on('data', (c) => chunks.push(c))
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(chunks)
        res.setHeader('Content-Type', 'application/pdf')
        res.setHeader('Content-Disposition', `attachment; filename=qa-report-${setId}.pdf`)
        res.send(pdfBuffer)
      })
      doc.fontSize(16).text('AI问答与批改讲评报告')
      doc.moveDown().fontSize(11).text(`题集：${setRow?.title || ''}`)
      doc.text(`用户：${userId}`)
      doc.moveDown()
      rows.forEach((r) => {
        doc.fontSize(11).text(`Q${r.no} [${r.type}] ${r.stem}`)
        doc.fontSize(10).text(`得分：${r.score}/${r.fullScore}`)
        doc.text(`标准答案：${String(r.reference).slice(0, 300)}`)
        doc.text(`点评：${String(r.feedback).slice(0, 300)}`)
        doc.moveDown(0.6)
      })
      doc.end()
      return
    }

    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>讲评报告</title>
    <style>body{font-family:Arial,sans-serif;padding:24px;line-height:1.6;color:#111} .card{border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin:12px 0} code{background:#f3f4f6;padding:1px 4px;border-radius:4px}</style>
    </head><body>
    <h1>AI问答与批改讲评报告</h1>
    <p>题集：${setRow?.title || ''}</p>
    <p>用户：${userId}</p>
    ${rows
      .map(
        (r) => `<div class="card">
      <h3>Q${r.no} [${r.type}]</h3>
      <p>${r.stem}</p>
      <p><strong>得分：</strong>${r.score}/${r.fullScore}</p>
      <p><strong>标准答案：</strong>${r.reference}</p>
      <p><strong>点评：</strong>${r.feedback}</p>
      ${r.analysisHtml ? `<div>${r.analysisHtml}</div>` : ''}
      </div>`,
      )
      .join('')}
    </body></html>`
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename=qa-report-${setId}.html`)
    res.send(html)
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/expand', async (req, res) => {
  try {
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : ''
    if (!courseId) return res.status(400).json({ success: false, error: 'courseId is required' })

    const { data: learningCourse } = await supabase
      .from('learning_courses')
      .select('*')
      .or(`source_id.eq.${courseId},id.eq.${courseId}`)
      .limit(1)
      .maybeSingle()

    const title = learningCourse?.normalized_title || '课程主题'
    const tags = learningCourse?.knowledge_tags || []
    const r = await fetchExpandLinks({ courseId, courseTitle: title, tags })
    res.status(200).json({ success: true, data: r.items, meta: { cached: r.cached, degraded: r.degraded } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

export default router
