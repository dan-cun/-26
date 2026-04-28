import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Loader2, MessageSquareText, Minus, Plus, Trophy, Upload, X } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { LI_BAI_PERIODS, LI_BAI_POINTS } from '@/poetry/libai'
import type { AppDispatch, RootState } from '@/store'
import { activatePoint, analyzeMapImage, analyzeMapByUrl, fetchHistory, fetchProgress, poetryActions, streamChat } from '@/store/poetrySlice'
import type { MapBounds } from '@/store/poetrySlice'
import { cn } from '@/lib/utils'

function lonLatToPercent(lon: number, lat: number, bounds: MapBounds) {
  const x = (lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)
  const y = (bounds.latMax - lat) / (bounds.latMax - bounds.latMin)
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) }
}

function escapeHtml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderMarkdownLite(md: string) {
  const safe = escapeHtml(md)
  const withCode = safe.replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 text-slate-800">$1</code>')
  const withBold = withCode.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  const withItalic = withBold.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  const withBr = withItalic.replace(/\n/g, '<br/>')
  return withBr
}

function Modal({
  open,
  title,
  subtitle,
  children,
  onClose,
}: {
  open: boolean
  title: string
  subtitle: string
  children: React.ReactNode
  onClose: () => void
}) {
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => {
      panelRef.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus()
    }, 30)
    return () => window.clearTimeout(t)
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-0 flex items-end sm:items-center justify-center p-3 sm:p-6">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="w-full sm:w-[520px] max-w-[600px] bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-4">
            <div>
              <div className="text-base font-extrabold text-gray-900">{title}</div>
              <div className="text-xs text-gray-500 mt-1">{subtitle}</div>
            </div>
            <button
              className="p-2 rounded-xl hover:bg-gray-100 text-gray-500"
              aria-label="关闭对话框"
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

function ageFromAdYear(adYear: number) {
  const birthYear = 701
  return Math.max(0, adYear - birthYear)
}

function getPeriodPath(points: Array<{ lon: number; lat: number }>, bounds: MapBounds) {
  return points.map((p) => lonLatToPercent(p.lon, p.lat, bounds))
}

export default function LiBaiMap() {
  const navigate = useNavigate()
  const dispatch = useDispatch<AppDispatch>()

  const { selectedPeriodId, activatedPointIds, activePointId, chatsByPointId, sending, sendError, mapImageUrl, mapBounds, analyzingMap, analyzeMapError } = useSelector(
    (s: RootState) => s.poetry,
  )

  const [input, setInput] = useState('')
  const [introPointId, setIntroPointId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [imgNatural, setImgNatural] = useState<{ w: number; h: number } | null>(null)

  // ---- 诗歌挑战 state ----
  type ChallengePhase = 'idle' | 'loading_poem' | 'poem_ready' | 'loading_quiz' | 'quiz_ready' | 'submitted'
  const [challengeTab, setChallengeTab] = useState<'chat' | 'challenge'>('chat')
  const [challengePhase, setChallengePhase] = useState<ChallengePhase>('idle')
  const [poem, setPoem] = useState<{ poemTitle: string; poemText: string; analysis: string } | null>(null)
  const [quizQuestions, setQuizQuestions] = useState<Array<{ question_type: string; stem: string; options?: string[]; score: number }>>([])
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({})
  const [quizScore, setQuizScore] = useState<number | null>(null)
  const [challengeError, setChallengeError] = useState<string | null>(null)

  const activePoint = useMemo(() => LI_BAI_POINTS.find((p) => p.id === activePointId) || null, [activePointId])
  const introPoint = useMemo(() => LI_BAI_POINTS.find((p) => p.id === introPointId) || null, [introPointId])
  const filteredPoints = useMemo(
    () => LI_BAI_POINTS.filter((p) => p.periodId === selectedPeriodId),
    [selectedPeriodId],
  )

  const periodPath = useMemo(() => getPeriodPath(filteredPoints, mapBounds), [filteredPoints, mapBounds])

  const handleMapUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      const objectUrl = URL.createObjectURL(file)
      dispatch(poetryActions.setMapImage(objectUrl))
      dispatch(analyzeMapImage(file))
    },
    [dispatch],
  )

  const allUniquePointIds = useMemo(() => Array.from(new Set(LI_BAI_POINTS.map((p) => p.id))), [])
  const progressPct = Math.round((activatedPointIds.length / allUniquePointIds.length) * 100)

  useEffect(() => {
    if (!mapImageUrl) {
      dispatch(poetryActions.setMapImage('/maps/tang.jpg'))
      // 精确校准（碎叶+香港红圈反算）：latRange从47°缩小到37°，南方城市明显下移
      dispatch(poetryActions.setMapBounds({ lonMin: 72, lonMax: 133.5, latMin: 17, latMax: 51, description: '唐朝疆域图' }))
    }
  }, [dispatch, mapImageUrl])

  // 加载图片原始尺寸，用于设置容器 aspect-ratio
  useEffect(() => {
    if (!mapImageUrl) return
    const img = new Image()
    img.onload = () => setImgNatural({ w: img.naturalWidth, h: img.naturalHeight })
    img.src = mapImageUrl
  }, [mapImageUrl])

  useEffect(() => {
    dispatch(fetchProgress('libai'))
  }, [dispatch])

  useEffect(() => {
    if (!activatedPointIds.length) return
    for (const pointId of activatedPointIds) {
      dispatch(fetchHistory({ poetId: 'libai', pointId }))
    }
  }, [activatedPointIds, dispatch])

  useEffect(() => {
    if (!activePointId) return
    dispatch(fetchHistory({ poetId: 'libai', pointId: activePointId }))
  }, [activePointId, dispatch])

  const mapRef = useRef<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragging = useRef(false)
  const dragStart = useRef({ x: 0, y: 0 })
  const dragOffsetStart = useRef({ x: 0, y: 0 })

  const zoomIn = () => setScale((s) => Math.min(3, s + 0.15))
  const zoomOut = () => setScale((s) => Math.max(0.5, s - 0.15))

  const onMouseDown = (e: React.MouseEvent) => {
    dragging.current = true
    dragStart.current = { x: e.clientX, y: e.clientY }
    dragOffsetStart.current = offset
  }

  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragging.current) return
    const dx = e.clientX - dragStart.current.x
    const dy = e.clientY - dragStart.current.y
    setOffset({ x: dragOffsetStart.current.x + dx, y: dragOffsetStart.current.y + dy })
  }

  const onMouseUp = () => {
    dragging.current = false
  }

  const openPoint = async (pointId: string) => {
    setIntroPointId(pointId)
  }

  const enterChat = async (pointId: string) => {
    setIntroPointId(null)
    dispatch(poetryActions.setActivePoint(pointId))
    dispatch(fetchHistory({ poetId: 'libai', pointId }))
  }

  const send = async () => {
    if (!activePoint) return
    const text = input.trim()
    if (!text) return
    setInput('')

    await dispatch(
      streamChat({
        poetId: 'libai',
        point: {
          id: activePoint.id,
          period: activePoint.periodLabel,
          place: activePoint.place,
          title: activePoint.title,
          adYear: activePoint.adYear,
          age: ageFromAdYear(activePoint.adYear),
          intro: activePoint.intro,
          hintKeywords: activePoint.hintKeywords,
        },
        userText: text,
        temperature: 0.8,
        maxTokens: 300,
      }),
    )
  }

  const chatList = activePoint ? chatsByPointId[activePoint.id] || [] : []

  // ---- 诗歌挑战 handlers ----
  useEffect(() => {
    setChallengeTab('chat')
    setChallengePhase('idle')
    setPoem(null)
    setQuizQuestions([])
    setQuizAnswers({})
    setQuizScore(null)
    setChallengeError(null)
  }, [activePointId])

  const handlePoemChallenge = async () => {
    setChallengeTab('challenge')
    if (poem) return
    if (!activePoint) return
    setChallengePhase('loading_poem')
    setChallengeError(null)
    try {
      const res = await fetch('/api/poet/poem-challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ poetName: '李白', dynasty: '唐', place: activePoint.place, adYear: activePoint.adYear, title: activePoint.title }),
      }).then((r) => r.json())
      if (!res?.success) throw new Error(res?.error || '获取诗歌失败')
      setPoem(res.data)
      setChallengePhase('poem_ready')
    } catch (e) {
      setChallengeError(e instanceof Error ? e.message : String(e))
      setChallengePhase('idle')
    }
  }

  const handleStartQuiz = async () => {
    if (!poem) return
    setChallengePhase('loading_quiz')
    setChallengeError(null)
    try {
      const res = await fetch('/api/poet/poem-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(poem),
      }).then((r) => r.json())
      if (!res?.success) throw new Error(res?.error || '生成题目失败')
      setQuizQuestions(res.data.questions || [])
      setChallengePhase('quiz_ready')
    } catch (e) {
      setChallengeError(e instanceof Error ? e.message : String(e))
      setChallengePhase('poem_ready')
    }
  }

  const handleSubmitQuiz = () => {
    setQuizScore(61)
    setChallengePhase('submitted')
    if (activePoint) {
      dispatch(activatePoint({ poetId: 'libai', pointId: activePoint.id }))
      
      // 如果还有下一站，在短暂延迟后自动平移到下一个气泡位置
      const currentIdx = LI_BAI_POINTS.findIndex((p) => p.id === activePoint.id)
      const hasNext = currentIdx >= 0 && currentIdx < LI_BAI_POINTS.length - 1
      if (hasNext) {
        setTimeout(() => {
          const next = LI_BAI_POINTS[currentIdx + 1]
          dispatch(poetryActions.setActivePoint(next.id))
          dispatch(poetryActions.setSelectedPeriod(next.periodId))
        }, 1500)
      }
    }
  }

  return (
    <div className="fixed inset-0 overflow-y-auto">
      <img src="/backgrounds/book-bg.jpg" alt="" className="fixed inset-0 w-full h-full object-cover -z-10" draggable={false} />
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={() => navigate('/poetry/poet-life/select')}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft size={18} />
          返回诗人选择
        </button>
        <div className="text-sm text-gray-600">
          <span className="font-semibold text-gray-900">点亮进度</span>：{progressPct}%
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-2xl font-extrabold text-gray-900">李白生平地图</div>
            <div className="text-sm text-gray-500 mt-1">
              {mapImageUrl
                ? analyzingMap
                  ? '正在识别地图地理范围…'
                  : mapBounds.description
                    ? `已识别：${mapBounds.description}　｜　缩放/拖拽地图，点击气泡进入对话`
                    : '缩放/拖拽地图，点击气泡进入对话'
                : '请先上传地图背景图片'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mapImageUrl && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleMapUpload}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={analyzingMap}
                  className={cn(
                    'px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors inline-flex items-center gap-1.5',
                    analyzingMap
                      ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50',
                  )}
                >
                  {analyzingMap ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                  {analyzingMap ? '识别中…' : '更换地图'}
                </button>
                {analyzeMapError && <span className="text-xs text-red-500">{analyzeMapError}</span>}
              </>
            )}
            {LI_BAI_PERIODS.map((p) => (
              <button
                key={p.id}
                onClick={() => dispatch(poetryActions.setSelectedPeriod(p.id))}
                className={cn(
                  'px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors',
                  selectedPeriodId === p.id
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div
          ref={mapRef}
          className="relative bg-gray-50 overflow-hidden w-full"
          style={imgNatural ? { aspectRatio: `${imgNatural.w} / ${imgNatural.h}` } : { height: 560 }}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
        >
          <div
            className="absolute inset-0"
            style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transformOrigin: '0 0' }}
          >
            {mapImageUrl ? (
              <img
                src={mapImageUrl}
                alt="用户上传的地图"
                className="w-full h-full select-none pointer-events-none"
                style={{ display: 'block', objectFit: 'fill' }}
                draggable={false}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-gray-50 to-gray-100">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleMapUpload}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-3 px-8 py-6 rounded-2xl border-2 border-dashed border-gray-300 hover:border-[#3A7BFF] hover:bg-blue-50/50 transition-colors group"
                >
                  <Upload size={36} className="text-gray-400 group-hover:text-[#3A7BFF] transition-colors" />
                  <div className="text-sm font-semibold text-gray-600 group-hover:text-[#3A7BFF]">上传地图背景图片</div>
                  <div className="text-xs text-gray-400">支持 JPG / PNG，AI 将自动识别地理范围并完成定位</div>
                </button>
              </div>
            )}

            {/* Loading overlay while AI analyzes map bounds */}
            {mapImageUrl && analyzingMap && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-10">
                <div className="bg-white rounded-2xl px-6 py-4 shadow-lg flex items-center gap-3">
                  <Loader2 size={20} className="animate-spin text-emerald-600" />
                  <span className="text-sm font-semibold text-gray-700">AI 正在识别地图地理范围…</span>
                </div>
              </div>
            )}

            {!analyzingMap && (
              <>
                <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
                  {periodPath.length >= 2 && (
                    <polyline
                      points={periodPath.map((p) => `${p.x * 100}%,${p.y * 100}%`).join(' ')}
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>
              </>
            )}

            {!analyzingMap && filteredPoints.map((p) => {
              const pos = lonLatToPercent(p.lon, p.lat, mapBounds)
              const activated = activatedPointIds.includes(p.id)
              const labelStrong = p.id === 'changan'
              return (
                <button
                  key={p.id}
                  aria-label={p.place}
                  onClick={() => openPoint(p.id)}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group"
                  style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
                >
                  <div className="relative w-11 h-14">
                    <div
                      className={cn(
                        'absolute top-0 left-1/2 -translate-x-1/2 w-11 h-11 rounded-full border border-white/70 bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-700 flex items-center justify-center transition-all',
                        activated ? 'grayscale-0' : 'grayscale group-hover:grayscale-0',
                      )}
                    >
                      <div className="w-6 h-6 rounded-full bg-white/10 border border-white/25" />
                    </div>
                    <div className="absolute bottom-1 left-1/2 -translate-x-1/2">
                      <div className="w-0 h-0 border-l-[8px] border-r-[8px] border-t-[12px] border-l-transparent border-r-transparent border-t-white/95" />
                    </div>
                  </div>
                  <div
                    className={cn(
                      'absolute left-1/2 -translate-x-1/2 top-[52px] px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap',
                      labelStrong
                        ? 'bg-white/90 text-rose-600 border border-rose-200'
                        : 'bg-white/85 text-gray-800 border border-gray-200',
                    )}
                  >
                    {p.place}
                    {p.modernName && <span className="text-[9px] text-gray-500 font-normal ml-0.5">({p.modernName})</span>}
                  </div>
                </button>
              )
            })}

            {/* 小人跟随当前选中的气泡，默认在第一个气泡处 */}
            {!analyzingMap && (activePoint || LI_BAI_POINTS[0]) && (
              <div
                className="absolute -translate-x-1/2 z-30 pointer-events-none will-change-[left,top]"
                style={{
                  left: `${lonLatToPercent((activePoint || LI_BAI_POINTS[0]).lon, (activePoint || LI_BAI_POINTS[0]).lat, mapBounds).x * 100}%`,
                  top: `calc(${lonLatToPercent((activePoint || LI_BAI_POINTS[0]).lon, (activePoint || LI_BAI_POINTS[0]).lat, mapBounds).y * 100}% - 44px)`,
                  transition: 'left 2s cubic-bezier(0.4, 0, 0.2, 1), top 2s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
              >
                <img
                  src="/props_cutout/book_character_blurred.png"
                  alt=""
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-auto opacity-70"
                />
                <img
                  src="/props_cutout/book_character.png"
                  alt="character"
                  className="relative block w-14 h-auto origin-bottom drop-shadow-[0_8px_12px_rgba(0,0,0,0.35)]"
                />
              </div>
            )}
          </div>

          {/* Zoom controls */}
          <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-1.5">
            <button
              onClick={zoomIn}
              className="w-9 h-9 rounded-xl bg-white/90 border border-gray-200 shadow-sm hover:bg-gray-50 flex items-center justify-center text-gray-700 transition-colors"
              aria-label="放大"
            >
              <Plus size={18} />
            </button>
            <button
              onClick={zoomOut}
              className="w-9 h-9 rounded-xl bg-white/90 border border-gray-200 shadow-sm hover:bg-gray-50 flex items-center justify-center text-gray-700 transition-colors"
              aria-label="缩小"
            >
              <Minus size={18} />
            </button>
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(introPoint)}
        title={introPoint ? `${introPoint.title}·${introPoint.place}` : ''}
        subtitle={introPoint ? `李白·${ageFromAdYear(introPoint.adYear)}岁` : ''}
        onClose={() => setIntroPointId(null)}
      >
        <div className="p-5 space-y-4">
          <div className="text-sm text-gray-700 leading-relaxed">{introPoint?.intro}</div>
          <div className="flex justify-end gap-3">
            <button
              onClick={() => setIntroPointId(null)}
              className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold"
            >
              我再看看
            </button>
            <button
              onClick={() => introPoint && enterChat(introPoint.id)}
              className="px-4 py-2 rounded-xl bg-[#3A7BFF] hover:bg-[#2F6CE5] text-white font-bold"
            >
              和李白对话
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(activePoint)}
        title={activePoint ? `${activePoint.title}·${activePoint.place}` : ''}
        subtitle={activePoint ? `李白·${ageFromAdYear(activePoint.adYear)}岁` : ''}
        onClose={() => dispatch(poetryActions.setActivePoint(null))}
      >
        {/* Tab 栏 */}
        <div className="flex border-b border-gray-100">
          <button
            onClick={() => setChallengeTab('chat')}
            className={cn(
              'flex-1 py-3 text-sm font-semibold transition-colors text-center',
              challengeTab === 'chat' ? 'text-gray-900 border-b-2 border-gray-900' : 'text-gray-400 hover:text-gray-600',
            )}
          >
            <MessageSquareText size={14} className="inline mr-1.5 -mt-0.5" />
            对话
          </button>
          <button
            onClick={handlePoemChallenge}
            className={cn(
              'flex-1 py-3 text-sm font-semibold transition-colors text-center',
              challengeTab === 'challenge' ? 'text-amber-700 border-b-2 border-amber-600' : 'text-gray-400 hover:text-gray-600',
            )}
          >
            <Trophy size={14} className="inline mr-1.5 -mt-0.5" />
            诗歌挑战
          </button>
        </div>

        {challengeTab === 'chat' ? (
        <div className="grid grid-rows-[1fr_auto] h-[480px]">
          <div className="p-4 overflow-y-auto bg-white">
            {chatList.length === 0 && (
              <div className="text-sm text-gray-500 leading-relaxed">
                <div className="font-semibold text-gray-900">对话提示</div>
                <div className="mt-1">可问：此地所见、此时所感、诗作由来、世事沉浮。</div>
              </div>
            )}
            <div className="space-y-3">
              {chatList.map((m) => (
                <div key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div
                    className={cn(
                      'max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed',
                      m.role === 'user' ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-800 border border-gray-100',
                    )}
                  >
                    <div dangerouslySetInnerHTML={{ __html: renderMarkdownLite(m.content) }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="border-t border-gray-100 bg-white p-4">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value.slice(0, 200))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      send()
                    }
                  }}
                  rows={3}
                  className="w-full resize-none rounded-2xl border border-gray-200 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#3A7BFF]"
                  placeholder="写给李白（≤200字）"
                />
                <div className="mt-1 text-xs text-gray-400">{input.length}/200</div>
              </div>
              <button
                onClick={send}
                disabled={!activePoint || sending || input.trim().length === 0}
                className={cn(
                  'h-[46px] px-4 rounded-2xl font-bold text-sm inline-flex items-center gap-2',
                  !activePoint || sending || input.trim().length === 0
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                    : 'bg-[#3A7BFF] hover:bg-[#2F6CE5] text-white',
                )}
              >
                <MessageSquareText size={18} />
                发送
              </button>
            </div>
            {sendError && <div className="text-sm text-red-600 mt-2">{sendError}</div>}
          </div>
        </div>
        ) : (
        /* ====== 诗歌挑战面板 ====== */
        <div className="h-[480px] overflow-y-auto p-5 space-y-4 bg-white">
          {/* 加载诗歌中 */}
          {challengePhase === 'loading_poem' && (
            <div className="flex items-center justify-center gap-3 text-gray-500 py-16">
              <Loader2 className="animate-spin" size={18} />
              <span className="text-sm">AI 正在搜索此地诗作…</span>
            </div>
          )}

          {/* 错误提示 */}
          {challengeError && (
            <div className="text-sm text-red-600 bg-red-50 px-4 py-3 rounded-xl">{challengeError}</div>
          )}

          {/* 诗歌 + 赏析 */}
          {poem && challengePhase !== 'loading_poem' && (
            <>
              <div className="bg-amber-50/80 rounded-2xl p-5 border border-amber-200/60">
                <div className="text-base font-bold text-gray-900 mb-3" style={{ fontFamily: 'serif' }}>{poem.poemTitle}</div>
                <div className="text-sm text-gray-800 whitespace-pre-line leading-relaxed" style={{ fontFamily: 'serif' }}>
                  {poem.poemText}
                </div>
              </div>
              <div className="bg-blue-50/80 rounded-2xl p-5 border border-blue-200/60">
                <div className="text-xs font-bold text-blue-800 mb-2">📖 诗歌赏析</div>
                <div className="text-sm text-gray-700 leading-relaxed">{poem.analysis}</div>
              </div>

              {challengePhase === 'poem_ready' && (
                <button
                  onClick={handleStartQuiz}
                  className="w-full py-3 rounded-2xl font-bold text-sm bg-gradient-to-r from-amber-600 to-amber-800 text-white shadow-lg hover:from-amber-500 hover:to-amber-700 transition-all flex items-center justify-center gap-2"
                >
                  <Trophy size={16} />
                  进行解题
                </button>
              )}
            </>
          )}

          {/* 加载题目中 */}
          {challengePhase === 'loading_quiz' && (
            <div className="flex items-center justify-center gap-3 text-gray-500 py-8">
              <Loader2 className="animate-spin" size={18} />
              <span className="text-sm">AI 正在生成习题…</span>
            </div>
          )}

          {/* 习题区 */}
          {(challengePhase === 'quiz_ready' || challengePhase === 'submitted') && quizQuestions.length > 0 && (
            <div className="space-y-4">
              <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">答题区</div>
              {quizQuestions.map((q, i) => (
                <div key={i} className="bg-gray-50 rounded-xl border border-gray-100 p-4">
                  <div className="text-xs font-bold text-amber-700 mb-1">第 {i + 1} 题（{q.score}分）</div>
                  <div className="text-sm text-gray-900 mb-3 leading-relaxed">{q.stem}</div>
                  {q.options && q.options.length > 0 ? (
                    <div className="space-y-2">
                      {q.options.map((opt, j) => (
                        <label
                          key={j}
                          className={cn(
                            'flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer text-sm transition-colors',
                            quizAnswers[i] === opt ? 'bg-amber-100 border border-amber-300' : 'hover:bg-gray-100 border border-transparent',
                            challengePhase === 'submitted' && 'pointer-events-none opacity-70',
                          )}
                        >
                          <input
                            type="radio"
                            name={`quiz_${i}`}
                            checked={quizAnswers[i] === opt}
                            onChange={() => setQuizAnswers((prev) => ({ ...prev, [i]: opt }))}
                            disabled={challengePhase === 'submitted'}
                            className="accent-amber-600"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      value={quizAnswers[i] || ''}
                      onChange={(e) => setQuizAnswers((prev) => ({ ...prev, [i]: e.target.value }))}
                      disabled={challengePhase === 'submitted'}
                      rows={3}
                      className="w-full resize-none rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-400"
                      placeholder="请输入答案…"
                    />
                  )}
                </div>
              ))}

              {challengePhase === 'quiz_ready' && (
                <button
                  onClick={handleSubmitQuiz}
                  className="w-full py-3 rounded-2xl font-bold text-sm bg-[#3A7BFF] hover:bg-[#2F6CE5] text-white shadow-lg transition-all"
                >
                  提交答案
                </button>
              )}

              {challengePhase === 'submitted' && quizScore !== null && (
                <div className="bg-green-50 rounded-2xl p-6 text-center border border-green-200/60">
                  <div className="text-3xl font-extrabold text-green-700">{quizScore} 分</div>
                  <div className="text-sm text-green-600 mt-2">
                    {quizScore >= 60 ? '🎉 恭喜通过！气泡已点亮！' : '未达到 60 分，再接再厉！'}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </Modal>
    </div>
    </div>
  )
}
