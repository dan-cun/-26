import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Loader2, MessageSquareText, Upload, X } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate, Navigate } from 'react-router-dom'
import type { AppDispatch, RootState } from '@/store'
import { activatePoint, analyzeMapImage, fetchHistory, fetchProgress, poetryActions, streamChat } from '@/store/poetrySlice'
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

function getPeriodPath(points: Array<{ lon: number; lat: number }>, bounds: MapBounds) {
  return points.map((p) => lonLatToPercent(p.lon, p.lat, bounds))
}

class PoetMapErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (this.state.error) {
      return (
        <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="text-red-600 font-bold text-lg">页面渲染出错</div>
          <div className="text-sm text-red-500 bg-red-50 rounded-xl p-4 text-left whitespace-pre-wrap">{this.state.error.message}</div>
          <button onClick={() => { this.setState({ error: null }); window.location.href = '/poetry/poet-life/select' }}
            className="px-5 py-2.5 rounded-xl bg-gray-900 text-white font-bold">返回诗人选择</button>
        </div>
      )
    }
    return this.props.children
  }
}

function PoetMapInner() {
  const navigate = useNavigate()
  const dispatch = useDispatch<AppDispatch>()

  const {
    poetId,
    selectedPeriodId,
    activatedPointIds,
    activePointId,
    chatsByPointId,
    sending,
    sendError,
    mapImageUrl,
    mapBounds,
    analyzingMap,
    analyzeMapError,
    dynamicProfile,
  } = useSelector((s: RootState) => s.poetry)

  const [input, setInput] = useState('')
  const [introPointId, setIntroPointId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const profile = dynamicProfile
  const poetName = profile?.poetName || '诗人'
  const dynasty = profile?.dynasty || ''
  const birthYear = profile?.birthYear || 0
  const periods = profile?.periods || []
  const allPoints = profile?.points || []

  const ageFromAdYear = useCallback(
    (adYear: number) => Math.max(0, adYear - birthYear),
    [birthYear],
  )

  const activePoint = useMemo(() => allPoints.find((p) => p.id === activePointId) || null, [allPoints, activePointId])
  const introPoint = useMemo(() => allPoints.find((p) => p.id === introPointId) || null, [allPoints, introPointId])
  const filteredPoints = useMemo(
    () => allPoints.filter((p) => p.periodId === selectedPeriodId),
    [allPoints, selectedPeriodId],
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

  const allUniquePointIds = useMemo(() => Array.from(new Set(allPoints.map((p) => p.id))), [allPoints])
  const progressPct = allUniquePointIds.length > 0 ? Math.round((activatedPointIds.length / allUniquePointIds.length) * 100) : 0

  useEffect(() => {
    if (poetId) dispatch(fetchProgress(poetId))
  }, [dispatch, poetId])

  useEffect(() => {
    if (!activatedPointIds.length || !poetId) return
    for (const pointId of activatedPointIds) {
      dispatch(fetchHistory({ poetId, pointId }))
    }
  }, [activatedPointIds, dispatch, poetId])

  useEffect(() => {
    if (!activePointId || !poetId) return
    dispatch(fetchHistory({ poetId, pointId: activePointId }))
  }, [activePointId, dispatch, poetId])

  // Redirect if no profile — handled by early return below

  const mapRef = useRef<HTMLDivElement | null>(null)
  const [imgAspect, setImgAspect] = useState(16 / 9)

  const openPoint = async (pointId: string) => {
    console.log(`Opening point: ${pointId}`);
    if (poetId) {
      console.log(`Dispatching activatePoint for poetId: ${poetId}, pointId: ${pointId}`);
      dispatch(activatePoint({ poetId, pointId }));
    }
    setIntroPointId(pointId);
  };

  const enterChat = async (pointId: string) => {
    console.log(`Entering chat for point: ${pointId}`);
    setIntroPointId(null);
    console.log(`Setting active point to: ${pointId}`);
    dispatch(poetryActions.setActivePoint(pointId));
    if (poetId) {
      console.log(`Fetching history for poetId: ${poetId}, pointId: ${pointId}`);
      dispatch(fetchHistory({ poetId, pointId }));
    }
  };

  const send = async () => {
    if (!activePoint || !poetId) return
    const text = input.trim()
    if (!text) return
    setInput('')

    await dispatch(
      streamChat({
        poetId,
        poetName,
        dynasty,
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

  if (!profile) return <Navigate to="/poetry/poet-life/select" replace />

  return (
    <div className="fixed inset-0 overflow-y-auto">
      <img src="/backgrounds/book-bg.jpg" alt="" className="fixed inset-0 w-full h-full object-cover -z-10" draggable={false} />
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={() => navigate('/poetry/poet-life/select')}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <span className="inline-flex items-center gap-2"><ArrowLeft size={18} /><span>返回诗人选择</span></span>
        </button>
        <div className="text-sm text-gray-600">
          <span className="font-semibold text-gray-900">点亮进度</span>：{progressPct}%
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-2xl font-extrabold text-gray-900">{poetName}生平地图</div>
            <div className="text-sm text-gray-500 mt-1">
              {mapImageUrl
                ? analyzingMap
                  ? '正在识别地图地理范围…'
                  : mapBounds.description
                    ? `${dynasty} · ${mapBounds.description}　｜　点击气泡进入对话`
                    : '点击气泡进入对话'
                : '请先上传地图背景图片'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!mapImageUrl && (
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
                  className="px-3.5 py-2 rounded-xl text-sm font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5"
                >
                  <span className="inline-flex items-center gap-1.5"><Upload size={14} /><span>上传地图</span></span>
                </button>
              </>
            )}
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
                  {analyzingMap ? (
                    <span key="analyzing" className="inline-flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" /><span>识别中…</span></span>
                  ) : (
                    <span key="idle" className="inline-flex items-center gap-1.5"><Upload size={14} /><span>更换地图</span></span>
                  )}
                </button>
                {analyzeMapError && <span className="text-xs text-red-500">{analyzeMapError}</span>}
              </>
            )}
            {periods.map((p) => (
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
          className="relative w-full bg-gray-50 overflow-hidden"
          style={{ aspectRatio: imgAspect }}
        >
          {/* Image layer — fills container exactly */}
          <div className="absolute inset-0">
            {mapImageUrl ? (
              <img
                src={mapImageUrl}
                alt={`${poetName}生平地图`}
                className="w-full h-full select-none pointer-events-none"
                draggable={false}
                onLoad={(e) => {
                  const img = e.currentTarget
                  if (img.naturalWidth && img.naturalHeight) {
                    setImgAspect(img.naturalWidth / img.naturalHeight)
                  }
                }}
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
          </div>

          {/* Loading overlay while AI analyzes map bounds */}
          {mapImageUrl && analyzingMap && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-10">
              <div className="bg-white rounded-2xl px-6 py-4 shadow-lg flex items-center gap-3">
                <Loader2 size={20} className="animate-spin text-emerald-600" />
                <span className="text-sm font-semibold text-gray-700">AI 正在识别地图地理范围…</span>
              </div>
            </div>
          )}

          {/* Bubbles & path overlay — only after AI analysis */}
          {mapImageUrl && !analyzingMap && (
            <div className="absolute inset-0">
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

              {filteredPoints.map((p) => {
                const pos = lonLatToPercent(p.lon, p.lat, mapBounds)
                const activated = activatedPointIds.includes(p.id)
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
                  <div className="absolute left-1/2 -translate-x-1/2 top-[52px] px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-white/85 text-gray-800 border border-gray-200">
                    {p.place}
                  </div>
                </button>
              )
            })}
            
            {/* 小人跟随当前选中的气泡，默认在第一个气泡处 */}
            {!analyzingMap && (activePoint || allPoints[0]) && (
              <div
                className="absolute -translate-x-1/2 z-30 pointer-events-none will-change-[left,top]"
                style={{
                  left: `${lonLatToPercent((activePoint || allPoints[0]).lon, (activePoint || allPoints[0]).lat, mapBounds).x * 100}%`,
                  top: `calc(${lonLatToPercent((activePoint || allPoints[0]).lon, (activePoint || allPoints[0]).lat, mapBounds).y * 100}% - 44px)`,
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
          )}
        </div>
      </div>

      <Modal
        open={Boolean(introPoint)}
        title={introPoint ? `${introPoint.title} · ${introPoint.place}` : ''}
        subtitle={introPoint ? `${poetName} · ${ageFromAdYear(introPoint.adYear)}岁` : ''}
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
              和{poetName}对话
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(activePoint)}
        title={activePoint ? `${activePoint.title} · ${activePoint.place}` : ''}
        subtitle={activePoint ? `${poetName} · ${ageFromAdYear(activePoint.adYear)}岁` : ''}
        onClose={() => dispatch(poetryActions.setActivePoint(null))}
      >
        <div className="grid grid-rows-[1fr_auto] h-[520px]">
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
                  placeholder={`写给${poetName}（≤200字）`}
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
                <span className="inline-flex items-center gap-2"><MessageSquareText size={18} /><span>发送</span></span>
              </button>
            </div>
            {sendError && <div className="text-sm text-red-600 mt-2">{sendError}</div>}
          </div>
        </div>
      </Modal>
    </div>
    </div>
  )
}

export default function PoetMap() {
  return (
    <PoetMapErrorBoundary>
      <PoetMapInner />
    </PoetMapErrorBoundary>
  )
}
