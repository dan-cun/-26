import React, { useMemo, useState } from 'react'
import { ArrowLeft, CheckCircle2, Loader2, Play, Upload } from 'lucide-react'
import AnswerDisplay, { formatAnswerText } from '../components/AnswerDisplay.tsx'
import { useNavigate, useParams } from 'react-router-dom'

type Question = {
  id: string
  sort_order: number
  question_type: 'single' | 'multiple' | 'blank'
  difficulty: number
  stem: string
  options?: string[]
  score: number
  expected_seconds: number
  tags: string[]
}

type AnswerEntry = {
  text?: string
  code?: string
  answers?: string[]
  image?: string
  files?: Array<{ name: string; type?: string; url?: string }>
  handwriting?: string
}

type ResultItem = {
  questionId: string
  attemptId?: string
  score: number
  fullScore: number
  score100: number
  feedback?: string
  correctAnswer?: unknown
  analysis_html?: string
  suggestions?: string
  reference_answer?: string
}

type SubmitResult = {
  results: ResultItem[]
  total: number
  full: number
  score100: number
}

function getUserId() {
  const key = 'qa_user_id'
  const old = localStorage.getItem(key)
  if (old) return old
  const id = `u_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  localStorage.setItem(key, id)
  return id
}

export default function AIQuiz() {
  const navigate = useNavigate()
  const { sourceType, sourceId } = useParams<{ sourceType: 'book' | 'microcourse'; sourceId: string }>()
  const userId = useMemo(() => getUserId(), [])

  const [loading, setLoading] = useState(false)
  const [generated, setGenerated] = useState(false)
  const [setId, setSetId] = useState<string>('')
  const [questions, setQuestions] = useState<Question[]>([])
  const [answers, setAnswers] = useState<Record<string, AnswerEntry>>({})
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [runOutput, setRunOutput] = useState<Record<string, string>>({})
  const [appeal, setAppeal] = useState<Record<string, string>>({})
  const [regradeResult, setRegradeResult] = useState<Record<string, string>>({})
  const [questionStartedAt, setQuestionStartedAt] = useState<Record<string, number>>({})
  const [imagePreview, setImagePreview] = useState<Record<string, string>>({})
  const [expandLoading, setExpandLoading] = useState(false)
  const [expandLinks, setExpandLinks] = useState<Array<{ title: string; url: string }>>([])

  const generate = async () => {
    if (!sourceType || !sourceId) return
    setLoading(true)
    setResult(null)
    try {
      const r = await fetch('/api/qa/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceType, sourceId, userId, count: 5 }),
      }).then((x) => x.json())
      if (!r?.success) throw new Error(r?.error || '生成失败')
      setSetId(r.data.setId)
      const rs = await fetch(`/api/qa/sets/${r.data.setId}`).then((x) => x.json())
      if (!rs?.success) throw new Error(rs?.error || '加载题目失败')
      setQuestions(rs.data.questions || [])
      setGenerated(true)
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  const setAnswer = (qid: string, patch: Partial<AnswerEntry>) => {
    setAnswers((prev) => ({ ...prev, [qid]: { ...(prev[qid] || {}), ...patch } }))
  }

  const submit = async () => {
    if (!setId) return
    setSubmitting(true)
    try {
      const payload = questions.map((q) => ({
        questionId: q.id,
        ...(answers[q.id] || {}),
        spentMs: Math.max(0, Date.now() - Number(questionStartedAt[q.id] || Date.now())),
      }))
      const r = await fetch('/api/qa/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setId, userId, sourceType, sourceId, answers: payload }),
      }).then((x) => x.json())
      if (!r?.success) throw new Error(r?.error || '提交失败')
      setResult(r.data)
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    } finally {
      setSubmitting(false)
    }
  }

  const runCode = async (q: Question) => {
    const code = String(answers[q.id]?.code || '')
    if (!code.trim()) return
    const r = await fetch('/api/qa/run-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'javascript', code }),
    }).then((x) => x.json())
    if (r?.success) setRunOutput((prev) => ({ ...prev, [q.id]: r.data.output || '' }))
    else setRunOutput((prev) => ({ ...prev, [q.id]: r?.error || '运行失败' }))
  }

  const uploadAndDesensitizeImage = async (q: Question, file: File) => {
    const form = new FormData()
    form.append('image', file)
    form.append('topPixels', '96')
    const r = await fetch('/api/qa/desensitize-image', {
      method: 'POST',
      body: form,
    }).then((x) => x.json())
    if (!r?.success) throw new Error(r?.error || '图片脱敏失败')
    setAnswer(q.id, { image: r.data.url, files: [{ name: file.name, type: file.type, url: r.data.url }] })
    setImagePreview((prev) => ({ ...prev, [q.id]: r.data.url }))
  }

  const openExpandLearning = async () => {
    if (!sourceId) return
    setExpandLoading(true)
    try {
      const r = await fetch(`/api/qa/expand?courseId=${encodeURIComponent(sourceId)}`).then((x) => x.json())
      if (!r?.success) throw new Error(r?.error || '获取失败')
      setExpandLinks((r.data || []).slice(0, 3))
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    } finally {
      setExpandLoading(false)
    }
  }

  const regrade = async (questionId: string) => {
    const item = (result?.results || []).find((x) => x.questionId === questionId)
    if (!item?.attemptId) return
    const text = appeal[questionId] || ''
    if (text.trim().length < 3) return
    const r = await fetch('/api/qa/regrade', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attemptId: item.attemptId, userId, appeal: text }),
    }).then((x) => x.json())
    if (r?.success) {
      setRegradeResult((prev) => ({ ...prev, [questionId]: `最终得分：${r.data.finalScore}；理由：${r.data.reason}` }))
    } else {
      setRegradeResult((prev) => ({ ...prev, [questionId]: r?.error || '复评失败' }))
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft size={18} />
          返回
        </button>
        <div className="text-sm text-gray-500">AI智能问答与批改</div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="font-bold text-gray-900 text-lg">智能出题</div>
        <div className="text-sm text-gray-500 mt-1">基于解析内容自动生成 3-5 道难度递进题目（智谱AI）</div>
        <button
          onClick={generate}
          disabled={loading}
          className="mt-4 px-4 py-2 rounded-xl bg-[#3A7BFF] hover:bg-[#2F6CE5] disabled:bg-gray-300 text-white text-sm font-semibold"
        >
          {loading ? '生成中…' : generated ? '重新生成题目' : '开始生成题目'}
        </button>
      </div>

      {generated && (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div key={q.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-gray-400">Q{idx + 1} · {q.question_type} · 难度 {q.difficulty}</div>
                  <div className="font-semibold text-gray-900 mt-1 whitespace-pre-wrap">{formatAnswerText(q.stem)}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    分值 {q.score} · 预计 {q.expected_seconds}s · 标签 {(q.tags || []).join(' / ')}
                  </div>
                </div>
              </div>

              {(q.question_type === 'single' || q.question_type === 'multiple') && (
                <div className="grid gap-2">
                  {(q.options || []).map((op, i) => (
                    <label key={i} className="flex items-center gap-2 text-sm text-gray-700">
                      {q.question_type === 'single' ? (
                        <input
                          type="radio"
                          name={`q_${q.id}`}
                          checked={answers[q.id]?.text === op}
                          onChange={() => {
                            setAnswer(q.id, { text: op })
                            setQuestionStartedAt((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }))
                          }}
                        />
                      ) : (
                        <input
                          type="checkbox"
                          checked={(answers[q.id]?.answers || []).includes(op)}
                          onChange={(e) => {
                            const prev = new Set(answers[q.id]?.answers || [])
                            if (e.target.checked) prev.add(op)
                            else prev.delete(op)
                            setAnswer(q.id, { answers: Array.from(prev) })
                            setQuestionStartedAt((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }))
                          }}
                        />
                      )}
                      <span>{op}</span>
                    </label>
                  ))}
                </div>
              )}

              {['blank', 'short', 'calculation'].includes(q.question_type) && (
                <textarea
                  value={answers[q.id]?.text || ''}
                  onChange={(e) => {
                    setAnswer(q.id, { text: e.target.value })
                    setQuestionStartedAt((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }))
                  }}
                  placeholder="输入文本答案"
                  className="w-full min-h-24 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#3A7BFF]"
                />
              )}

              {false && (
                <div className="space-y-2">
                  <textarea
                    value={answers[q.id]?.code || ''}
                    onChange={(e) => {
                      setAnswer(q.id, { code: e.target.value })
                      setQuestionStartedAt((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }))
                    }}
                    placeholder="在此编写 JavaScript 代码"
                    className="w-full min-h-32 rounded-xl border border-gray-200 px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-[#3A7BFF]"
                  />
                  <button
                    onClick={() => runCode(q)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs"
                  >
                    <Play size={12} />
                    运行代码
                  </button>
                  {runOutput[q.id] && <pre className="text-xs bg-gray-50 border border-gray-200 rounded-lg p-2 overflow-auto">{runOutput[q.id]}</pre>}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                <label className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-gray-600 cursor-pointer">
                  图片上传
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      try {
                        await uploadAndDesensitizeImage(q, file)
                        setQuestionStartedAt((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }))
                      } catch (err) {
                        alert(err instanceof Error ? err.message : String(err))
                      }
                    }}
                  />
                </label>
                <label className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-gray-600 cursor-pointer">
                  手写上传
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => setAnswer(q.id, { handwriting: e.target.files?.[0]?.name || '' })} />
                </label>
                <label className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-gray-600 cursor-pointer inline-flex items-center gap-1">
                  <Upload size={12} />
                  文件上传
                  <input type="file" className="hidden" onChange={(e) => setAnswer(q.id, { files: [{ name: e.target.files?.[0]?.name || '' }] })} />
                </label>
              </div>
              {imagePreview[q.id] && (
                <div className="relative rounded-lg border border-gray-200 overflow-hidden">
                  <img src={imagePreview[q.id]} alt="脱敏答案图" className="w-full max-h-48 object-contain bg-gray-50" />
                  <div className="absolute top-0 left-0 right-0 h-10 bg-white/95 pointer-events-none" />
                </div>
              )}

              {result && (
                <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 space-y-2">
                  {(() => {
                    const r = (result.results || []).find((x) => x.questionId === q.id)
                    if (!r) return <div className="text-xs text-gray-500">该题暂无评分。</div>
                    return (
                      <>
                        <div className="text-sm font-semibold text-gray-900">
                          得分 {r.score}/{r.fullScore}（{r.score100}）
                        </div>
                        <div className="text-xs text-gray-600 whitespace-pre-wrap">{r.feedback}</div>
                        {r.correctAnswer && <AnswerDisplay answer={r.correctAnswer} label="标准答案" />}
                        {r.analysis_html && (
                          <div className="text-xs text-gray-700 leading-relaxed" dangerouslySetInnerHTML={{ __html: r.analysis_html }} />
                        )}
                        <button
                          onClick={openExpandLearning}
                          className="text-xs text-[#3B82F6] hover:underline"
                        >
                          {expandLoading ? '拓展学习加载中…' : '拓展学习'}
                        </button>
                        {r.suggestions && <div className="text-xs text-gray-500">建议：{r.suggestions}</div>}
                        {r.reference_answer && <AnswerDisplay answer={r.reference_answer} label="参考答案" />}
                        {!['single', 'multiple', 'blank'].includes(q.question_type) && (
                          <div className="space-y-2 pt-2">
                            <textarea
                              value={appeal[q.id] || ''}
                              onChange={(e) => setAppeal((prev) => ({ ...prev, [q.id]: e.target.value }))}
                              placeholder="若对评分有异议，请补充说明（支持二次批改）"
                              className="w-full min-h-16 rounded-lg border border-gray-200 px-2 py-1 text-xs"
                            />
                            <button onClick={() => regrade(q.id)} className="px-2 py-1 text-xs rounded bg-[#3A7BFF] text-white">
                              发起二次批改
                            </button>
                            {regradeResult[q.id] && <div className="text-xs text-gray-700">{regradeResult[q.id]}</div>}
                          </div>
                        )}
                      </>
                    )
                  })()}
                </div>
              )}
            </div>
          ))}

          <div className="flex items-center gap-3">
            <button
              onClick={submit}
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 text-white font-semibold"
            >
              {submitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin" />
                  批改中…
                </span>
              ) : '提交并AI批改'}
            </button>
            {result && (
              <div className="space-y-2">
                <div className="text-sm text-gray-700 inline-flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-green-600" />
                  总分 {result.total}/{result.full}，综合 {result.score100}
                </div>
                <div className="flex gap-2">
                  <a
                    href={`/api/qa/export-report?setId=${encodeURIComponent(setId)}&userId=${encodeURIComponent(userId)}&format=html`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#3B82F6] text-white text-xs hover:opacity-90"
                  >
                    一键导出HTML
                  </a>
                  <a
                    href={`/api/qa/export-report?setId=${encodeURIComponent(setId)}&userId=${encodeURIComponent(userId)}&format=pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs hover:opacity-90"
                  >
                    一键导出PDF
                  </a>
                </div>
                {expandLinks.length > 0 && (
                  <div className="rounded-lg border border-blue-100 bg-blue-50 p-2 space-y-1">
                    <div className="text-xs font-semibold text-blue-700">拓展阅读（Top-3）</div>
                    {expandLinks.map((x, i) => (
                      <a key={i} href={x.url} target="_blank" rel="noreferrer" className="block text-xs text-blue-700 hover:underline truncate">
                        {i + 1}. {x.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
