import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, FileVideo2, Loader2, Upload, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useUploadTasks } from '@/hooks/useUploadTasks'
import ErrorBoundary from '@/components/ErrorBoundary'

type JobStatus =
  | 'queued'
  | 'uploading'
  | 'extracting_audio'
  | 'transcribing'
  | 'analyzing'
  | 'generating_graph'
  | 'succeeded'
  | 'failed'

export type GraphNode = { id: string; label: string; level: number }
export type GraphEdge = { from: string; to: string; rel?: string }
export type GraphJson = { nodes: GraphNode[]; edges: GraphEdge[]; summary?: string }

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

function layoutTree(nodes: GraphNode[], edges: GraphEdge[]) {
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const childrenBy = new Map<string, string[]>()
  const indeg = new Map<string, number>()
  for (const n of nodes) indeg.set(n.id, 0)
  for (const e of edges) {
    if (!nodeById.has(e.from) || !nodeById.has(e.to)) continue
    childrenBy.set(e.from, [...(childrenBy.get(e.from) || []), e.to])
    indeg.set(e.to, (indeg.get(e.to) || 0) + 1)
  }

  const roots = nodes.filter((n) => (indeg.get(n.id) || 0) === 0).sort((a, b) => a.level - b.level)
  const layers = new Map<number, GraphNode[]>()
  for (const n of nodes) layers.set(n.level, [...(layers.get(n.level) || []), n])
  const maxLevel = Math.max(...nodes.map((n) => n.level), 0)

  const positions = new Map<string, { x: number; y: number }>()
  const xGap = 260
  const yGap = 110

  for (let level = 0; level <= maxLevel; level++) {
    const layerNodes = (layers.get(level) || []).slice().sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
    const totalHeight = (layerNodes.length - 1) * yGap
    layerNodes.forEach((n, i) => {
      positions.set(n.id, { x: 80 + level * xGap, y: 80 + i * yGap - totalHeight / 2 + 160 })
    })
  }

  if (roots.length === 1) {
    const rootPos = positions.get(roots[0].id)
    if (rootPos) positions.set(roots[0].id, { ...rootPos, y: 180 })
  }

  return positions
}

export function LogicGraph({ graph }: { graph: GraphJson }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragging = useRef(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const dragOffsetStart = useRef({ x: 0, y: 0 })

  const positions = useMemo(() => layoutTree(graph.nodes || [], graph.edges || []), [graph])

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault()
    const next = clamp(scale + (e.deltaY > 0 ? -0.08 : 0.08), 0.6, 1.6)
    setScale(next)
  }, [scale])

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    dragging.current = true
    dragStart.current = { x: e.clientX, y: e.clientY }
    dragOffsetStart.current = offset
  }, [offset])

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging.current) return
    const dx = e.clientX - dragStart.current.x
    const dy = e.clientY - dragStart.current.y
    setOffset({ x: dragOffsetStart.current.x + dx, y: dragOffsetStart.current.y + dy })
  }, [])

  const onMouseUp = useCallback(() => {
    dragging.current = false
  }, [])

  const nodeList = graph.nodes || []
  const edgeList = graph.edges || []

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="text-sm font-semibold text-gray-900">知识逻辑图</div>
          <div className="text-xs text-gray-500">滚轮缩放，拖拽平移</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="px-3 py-1.5 text-sm rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-700"
            onClick={() => {
              setScale(1)
              setOffset({ x: 0, y: 0 })
            }}
          >
            重置视图
          </button>
        </div>
      </div>
      {graph.summary && (
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50/50 text-sm text-gray-700">
          {graph.summary}
        </div>
      )}
      <div
        ref={containerRef}
        className="relative h-[520px] bg-[radial-gradient(circle_at_1px_1px,rgba(15,23,42,0.08)_1px,transparent_0)] [background-size:18px_18px]"
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
      >
        <div
          className="absolute inset-0"
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transformOrigin: '0 0' }}
        >
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1400 800" preserveAspectRatio="xMinYMin meet">
            <defs>
              <marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth">
                <path d="M0,0 L0,6 L9,3 z" fill="rgba(58,123,255,0.9)" />
              </marker>
            </defs>
            {edgeList.map((e, idx) => {
              const from = positions.get(e.from)
              const to = positions.get(e.to)
              if (!from || !to) return null
              const x1 = from.x + 210
              const y1 = from.y + 24
              const x2 = to.x
              const y2 = to.y + 24
              const mx = (x1 + x2) / 2
              return (
                <g key={`${e.from}-${e.to}-${idx}`}>
                  <path
                    d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke="rgba(58,123,255,0.55)"
                    strokeWidth={2}
                    markerEnd="url(#arrow)"
                  />
                  {e.rel && (
                    <text x={mx} y={(y1 + y2) / 2 - 6} fontSize="11" fill="rgba(15,23,42,0.7)" textAnchor="middle">
                      {e.rel}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          {nodeList.map((n) => {
            const p = positions.get(n.id)
            if (!p) return null
            return (
              <div
                key={n.id}
                className="absolute"
                style={{ left: p.x, top: p.y }}
              >
                <div className="w-[210px] rounded-xl border border-blue-100 bg-white/90 backdrop-blur shadow-sm">
                  <div className="px-3 py-2.5">
                    <div className="text-[11px] font-bold tracking-wide text-[#3A7BFF]">L{n.level}</div>
                    <div className="text-sm font-semibold text-gray-900 leading-snug mt-0.5">
                      {n.label}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default function Microcourse() {
  const navigate = useNavigate()
  const [isDragging, setIsDragging] = useState(false)
  const [jobId, setJobId] = useState<string | null>(null)
  const [status, setStatus] = useState<JobStatus | null>(null)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ transcript?: string; transcriptMeta?: { degraded?: boolean; reason?: string }; graph?: GraphJson } | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [uploadTaskId, setUploadTaskId] = useState<string | null>(null)
  const { tasks: uploadTasks, manager: uploadManager } = useUploadTasks('microcourse')

  const step = useMemo(() => {
    if (!status) return 0
    const map: Record<JobStatus, number> = {
      queued: 1,
      uploading: 1,
      extracting_audio: 2,
      transcribing: 3,
      analyzing: 4,
      generating_graph: 5,
      succeeded: 6,
      failed: 6,
    }
    return map[status]
  }, [status])

  const activeUploadTask = useMemo(() => {
    if (!uploadTaskId) return null
    return uploadTasks.find((t) => t.taskId === uploadTaskId) || null
  }, [uploadTaskId, uploadTasks])

  const pollJob = useCallback(async (id: string) => {
    const r = await fetch(`/api/microcourse/jobs/${id}`).then((x) => x.json())
    if (!r?.success) throw new Error(r?.error || '查询任务失败')
    setStatus(r.data.status)
    setProgress(r.data.progress)
    setError(r.data.error_message || null)
    if (r.data.status === 'succeeded') {
      const rr = await fetch(`/api/microcourse/jobs/${id}/result`).then((x) => x.json())
      if (rr?.success) {
        setResult({ transcript: rr.data.transcript, transcriptMeta: rr.data.transcript_meta || {}, graph: rr.data.graph_json })
      }
    }
  }, [])

  const transcriptDisplay = useMemo(() => {
    const raw = String(result?.transcript || '')
    const meta = result?.transcriptMeta || {}
    const degradedByMeta = Boolean(meta?.degraded)
    const reasonByMeta = typeof meta?.reason === 'string' ? meta.reason : ''
    const firstLine = raw.split('\n')[0] || ''
    const legacyDegraded = /^（.*(演示转写文本|接口不可用|未配置智谱).*）$/.test(firstLine)
    const text = legacyDegraded ? raw.split('\n').slice(1).join('\n').trim() : raw
    const degraded = degradedByMeta || legacyDegraded
    const reason = reasonByMeta || (legacyDegraded ? firstLine.replace(/^（|）$/g, '') : '')
    return { text, degraded, reason }
  }, [result?.transcript, result?.transcriptMeta])

  useEffect(() => {
    if (!jobId) return
    let cancelled = false
    const timer = setInterval(() => {
      if (cancelled) return
      pollJob(jobId).catch((e) => setError(e?.message || String(e)))
    }, 1000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [jobId, pollJob])

  const handleUpload = useCallback(async (file: File) => {
    setError(null)
    setResult(null)
    setFileName(file.name)
    setProgress(1)
    setStatus('uploading')

    const taskId = uploadManager.createFromFile(file, 'microcourse', { uploaderId: 'anonymous' })
    setUploadTaskId(taskId)
    uploadManager.start(taskId)
  }, [uploadManager])

  useEffect(() => {
    if (!activeUploadTask) return
    if (activeUploadTask.status === 'uploading' || activeUploadTask.status === 'checking' || activeUploadTask.status === 'hashing') {
      setStatus('uploading')
      const mapped = Math.min(30, Math.max(1, Math.round(activeUploadTask.progress * 0.3)))
      setProgress(mapped)
    }
    if (activeUploadTask.status === 'error') {
      setStatus('failed')
      setError(activeUploadTask.message || '上传失败')
    }
    if (activeUploadTask.status === 'paused') {
      setStatus('uploading')
      setError(activeUploadTask.message || '已暂停，选择文件继续')
    }
    if (activeUploadTask.status === 'completed' && activeUploadTask.resultId) {
      setJobId(activeUploadTask.resultId)
    }
  }, [activeUploadTask])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleUpload(file)
  }, [handleUpload])

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft size={18} />
          返回首页
        </button>
        <div className="text-sm text-gray-500">微课助手</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#3A7BFF] flex items-center justify-center">
                <FileVideo2 size={22} />
              </div>
              <div>
                <div className="text-lg font-bold text-gray-900">上传微课视频</div>
                <div className="text-sm text-gray-500">支持 MP4/MOV/WebM，单文件建议 ≤ 300MB</div>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={(e) => {
                e.preventDefault()
                setIsDragging(false)
              }}
              onDrop={onDrop}
              onClick={() => document.getElementById('microcourseVideoInput')?.click()}
              className={cn(
                'relative border-2 border-dashed rounded-2xl p-10 transition-all flex flex-col items-center justify-center gap-3 cursor-pointer',
                isDragging ? 'border-[#3A7BFF] bg-blue-50/50' : 'border-gray-200 bg-gray-50/40 hover:bg-gray-50',
              )}
            >
              <input
                id="microcourseVideoInput"
                type="file"
                className="hidden"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handleUpload(f)
                }}
              />
              <div className="w-14 h-14 rounded-2xl bg-white border border-gray-200 shadow-sm flex items-center justify-center">
                <Upload className="text-[#3A7BFF]" size={26} />
              </div>
              <div className="text-center">
                <div className="font-semibold text-gray-900">拖拽或点击上传</div>
                <div className="text-xs text-gray-500 mt-1">系统将自动：提取语音 → 转写文本 → 生成知识逻辑图</div>
              </div>
            </div>

            {(status || error) && (
              <div className="rounded-2xl border border-gray-100 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-gray-900">处理进度</div>
                    <div className="text-xs text-gray-500">{fileName || '未选择文件'}</div>
                  </div>
                  <button
                    className="p-1 rounded-lg hover:bg-gray-100 text-gray-500"
                    onClick={() => {
                      if (uploadTaskId) uploadManager.cancel(uploadTaskId)
                      setUploadTaskId(null)
                      setJobId(null)
                      setStatus(null)
                      setProgress(0)
                      setError(null)
                      setResult(null)
                      setFileName(null)
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="mt-4 h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[#3A7BFF] transition-all" style={{ width: `${clamp(progress, 0, 100)}%` }} />
                </div>

                <div className="mt-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-gray-600">
                    {status === 'succeeded' ? (
                      <CheckCircle2 size={14} className="text-green-500" />
                    ) : status === 'failed' ? (
                      <span className="text-red-500 font-semibold">失败</span>
                    ) : (
                      <Loader2 size={14} className="animate-spin text-[#3A7BFF]" />
                    )}
                    <span>
                      {status === 'uploading' && '上传中'}
                      {status === 'queued' && '排队中'}
                      {status === 'extracting_audio' && '提取音轨'}
                      {status === 'transcribing' && '语音转写'}
                      {status === 'analyzing' && '分析教学逻辑'}
                      {status === 'generating_graph' && '生成逻辑图'}
                      {status === 'succeeded' && '已完成'}
                      {status === 'failed' && '处理失败'}
                    </span>
                  </div>
                  <div className="text-gray-500">{clamp(progress, 0, 100)}%</div>
                </div>

                {error && <div className="mt-3 text-sm text-red-600">{error}</div>}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className={cn('rounded-xl border px-4 py-3', step >= 2 ? 'border-blue-100 bg-blue-50/40' : 'border-gray-100 bg-gray-50/40')}>
                1. 提取语音
              </div>
              <div className={cn('rounded-xl border px-4 py-3', step >= 3 ? 'border-blue-100 bg-blue-50/40' : 'border-gray-100 bg-gray-50/40')}>
                2. 语音转文本
              </div>
              <div className={cn('rounded-xl border px-4 py-3', step >= 4 ? 'border-blue-100 bg-blue-50/40' : 'border-gray-100 bg-gray-50/40')}>
                3. 逻辑结构分析
              </div>
              <div className={cn('rounded-xl border px-4 py-3', step >= 5 ? 'border-blue-100 bg-blue-50/40' : 'border-gray-100 bg-gray-50/40')}>
                4. 生成知识图
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {result?.graph ? (
            <ErrorBoundary
              name="LogicGraph"
              fallback={
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 h-[640px] flex items-center justify-center text-center">
                  <div className="max-w-sm">
                    <div className="text-lg font-bold text-gray-900">逻辑图渲染失败</div>
                    <div className="text-sm text-gray-500 mt-2">已记录错误日志，请稍后重试或重新上传生成。</div>
                  </div>
                </div>
              }
            >
              <LogicGraph graph={result.graph} />
            </ErrorBoundary>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 h-[640px] flex items-center justify-center text-center">
              <div className="max-w-sm">
                <div className="text-lg font-bold text-gray-900">等待生成知识逻辑图</div>
                <div className="text-sm text-gray-500 mt-2">
                  上传完成后，这里将展示 AI 自动生成的知识结构图。
                </div>
              </div>
            </div>
          )}

          {(result?.transcript || transcriptDisplay.degraded) && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <div className="text-sm font-semibold text-gray-900">语音转写文本</div>
              </div>
              {transcriptDisplay.degraded && (
                <div className="px-5 py-3 border-b border-amber-100 bg-amber-50 text-xs text-amber-800">
                  转写已降级：{transcriptDisplay.reason || '转写服务暂不可用。'}
                </div>
              )}
              {transcriptDisplay.text ? (
                <div className="p-5 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                  {transcriptDisplay.text}
                </div>
              ) : (
                <div className="p-5 text-sm text-gray-500">暂无可用转写结果。</div>
              )}
              {jobId && (
                <div className="px-5 pb-5">
                  <Link
                    to={`/qa/microcourse/${jobId}`}
                    className="inline-block mt-2 text-emerald-600 font-semibold hover:underline"
                  >
                    进入 AI智能问答与批改
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
