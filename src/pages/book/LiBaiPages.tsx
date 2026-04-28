import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Loader2, MessageSquareText, X } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { LI_BAI_PERIODS, LI_BAI_POINTS } from '@/poetry/libai'
import { findPoemByPointId } from '@/poetry/libaiPoems'
import type { AppDispatch, RootState } from '@/store'
import { activatePoint, fetchHistory, fetchProgress, poetryActions, streamChat } from '@/store/poetrySlice'
import type { MapBounds } from '@/store/poetrySlice'
import { useBook } from '@/components/BookShell'
import { cn } from '@/lib/utils'

function lonLatToPercent(lon: number, lat: number, bounds: MapBounds) {
  const x = (lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)
  const y = (bounds.latMax - lat) / (bounds.latMax - bounds.latMin)
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) }
}

function escapeHtml(input: string) {
  return input.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function renderMarkdownLite(md: string) {
  let s = escapeHtml(md)
  s = s.replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 text-slate-800">$1</code>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  return s.replace(/\n/g, '<br/>')
}

function ageFromAdYear(adYear: number) { return Math.max(0, adYear - 701) }

function getPeriodPath(points: Array<{ lon: number; lat: number }>, bounds: MapBounds) {
  return points.map((p) => lonLatToPercent(p.lon, p.lat, bounds))
}

// ===== 智能运镜系统 =====
const BASE_ZOOM = 2.5   // 理想缩放倍率
const MIN_ZOOM = 1.8    // 边缘点最小缩放
const MAX_ROTATE = 3.5  // 最大旋转角度（度）

/**
 * 智能运镜参数计算
 * 1. 根据点在地图上的位置，自适应缩放（边缘点降低倍率）
 * 2. 钳制平移，保证放大后视口不超出地图边界
 * 3. 根据到下一站的方向，加入微旋转（电影运镜感）
 */
function calcSmartCamera(
  px: number, py: number,
  nextPx?: number, nextPy?: number,
): { tx: number; ty: number; scale: number; rotate: number } {
  // 1) 边缘感知缩放：离边缘越近，倍率越低
  const edgeDist = Math.min(px, 1 - px, py, 1 - py) // 到最近边缘的距离 (0~0.5)
  const edgeFactor = Math.min(1, edgeDist / 0.2)     // 0~1, 在 20% 边缘内开始衰减
  const scale = MIN_ZOOM + (BASE_ZOOM - MIN_ZOOM) * edgeFactor

  // 2) 计算居中平移
  let tx = 50 - px * scale * 100
  let ty = 50 - py * scale * 100

  // 3) 钳制：确保放大后地图覆盖整个容器
  //    放大后地图宽度 = scale * 100%, 容器 = 100%
  //    tx 的范围: [100 - scale*100, 0]  (左边不露, 右边不露)
  const minTx = 100 - scale * 100
  const minTy = 100 - scale * 100
  tx = Math.max(minTx, Math.min(0, tx))
  ty = Math.max(minTy, Math.min(0, ty))

  // 4) 方向微旋转：朝下一站方向倾斜，给"行进感"
  let rotate = 0
  if (nextPx !== undefined && nextPy !== undefined) {
    const dx = nextPx - px
    const dy = nextPy - py
    const angle = Math.atan2(dy, dx) * (180 / Math.PI) // -180 ~ 180
    // 将角度映射到 ±MAX_ROTATE 范围，仅取水平分量
    rotate = Math.max(-MAX_ROTATE, Math.min(MAX_ROTATE, dx * 15))
  }

  return { tx, ty, scale, rotate }
}

/**
 * 李白 — 左页（地图 · 自动运镜）
 * - 不再手动缩放/拖拽
 * - 根据当前 activePointId 自动聚焦放大到局部
 * - 切换地点时平滑运镜（CSS transition 2s）
 */
export function LiBaiLeft() {
  const dispatch = useDispatch<AppDispatch>()
  const { flipTo } = useBook()
  const { activePointId, activatedPointIds, mapImageUrl, mapBounds } = useSelector((s: RootState) => s.poetry)

  const progressPct = Math.round((activatedPointIds.length / LI_BAI_POINTS.length) * 100)

  // 初始化地图和第一个地点
  useEffect(() => {
    if (!mapImageUrl) {
      dispatch(poetryActions.setMapImage('/maps/tang.jpg'))
      dispatch(poetryActions.setMapBounds({ lonMin: 72, lonMax: 133.5, latMin: 17, latMax: 51, description: '唐朝疆域图' }))
    }
  }, [dispatch, mapImageUrl])

  useEffect(() => {
    if (!activePointId) {
      dispatch(poetryActions.setActivePoint(LI_BAI_POINTS[0].id))
    }
  }, [dispatch, activePointId])

  useEffect(() => { dispatch(fetchProgress('libai')) }, [dispatch])

  // 当前地点和索引
  const currentIdx = useMemo(() => {
    const idx = LI_BAI_POINTS.findIndex((p) => p.id === activePointId)
    return idx >= 0 ? idx : 0
  }, [activePointId])
  const currentPoint = LI_BAI_POINTS[currentIdx]

  // 下一站（用于计算运镜旋转方向）
  const nextPoint = currentIdx < LI_BAI_POINTS.length - 1 ? LI_BAI_POINTS[currentIdx + 1] : null

  // 计算智能运镜目标
  const cameraStyle = useMemo(() => {
    if (!currentPoint) return {}
    const pos = lonLatToPercent(currentPoint.lon, currentPoint.lat, mapBounds)
    const nextPos = nextPoint ? lonLatToPercent(nextPoint.lon, nextPoint.lat, mapBounds) : undefined
    const { tx, ty, scale, rotate } = calcSmartCamera(pos.x, pos.y, nextPos?.x, nextPos?.y)
    return {
      transform: `translate(${tx}%, ${ty}%) scale(${scale}) rotate(${rotate}deg)`,
      transformOrigin: '0 0',
      transition: 'transform 2s cubic-bezier(0.4, 0, 0.2, 1)',
    }
  }, [currentPoint, nextPoint, mapBounds])

  // 已经过的路径（从第 0 个到当前）
  const pathPoints = useMemo(() => {
    return LI_BAI_POINTS.slice(0, currentIdx + 1).map((p) => lonLatToPercent(p.lon, p.lat, mapBounds))
  }, [currentIdx, mapBounds])

  return (
    <div className="h-full flex flex-col">
      {/* 顶部栏 */}
      <div className="flex items-center justify-between mb-2">
        <button onClick={() => flipTo('hub')} className="text-[11px] text-amber-700/60 hover:text-amber-900 flex items-center gap-1 transition-colors">
          <ArrowLeft size={13} /> 返回
        </button>
        <span className="text-base text-amber-600/50">进度 {progressPct}%</span>
      </div>

      {/* 当前站点信息 */}
      <div className="mb-2">
        <div className="text-lg font-extrabold text-amber-900">
          {currentPoint?.periodLabel} · {currentPoint?.place}
        </div>
        <div className="text-base text-amber-600/50">
          第 {currentIdx + 1} / {LI_BAI_POINTS.length} 站
          {currentPoint?.modernName && ` · ${currentPoint.modernName}`}
        </div>
      </div>

      {/* 地图（自动运镜） */}
      <div className="flex-1 relative rounded-xl overflow-hidden border border-amber-200/30 bg-amber-50/20">
        <div className="absolute inset-0" style={cameraStyle}>
          {mapImageUrl && (
            <img src={mapImageUrl} alt="地图" className="w-full h-full select-none pointer-events-none" style={{ display: 'block', objectFit: 'fill' }} draggable={false} />
          )}

          {/* 已行走路径线 */}
          <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
            {pathPoints.length >= 2 && (
              <polyline
                points={pathPoints.map((p) => `${p.x * 100}%,${p.y * 100}%`).join(' ')}
                fill="none" stroke="#EF4444" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"
                strokeDasharray="6 3" vectorEffect="non-scaling-stroke" />
            )}
          </svg>

          {/* 所有已经过 / 当前地点气泡 */}
          {LI_BAI_POINTS.slice(0, currentIdx + 1).map((p, i) => {
            const pos = lonLatToPercent(p.lon, p.lat, mapBounds)
            const isCurrent = i === currentIdx
            const isActivated = activatedPointIds.includes(p.id)
            return (
              <div key={p.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, transition: 'opacity 0.6s' }}>
                <div className="relative w-8 h-10">
                  <div className={cn(
                    'absolute top-0 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full border flex items-center justify-center',
                    isCurrent
                      ? 'border-amber-400 bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 shadow-lg shadow-amber-400/50 animate-pulse'
                      : isActivated
                        ? 'border-white/70 bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-700'
                        : 'border-gray-300 bg-gray-400/60',
                  )}>
                    <div className="w-4 h-4 rounded-full bg-white/20 border border-white/30" />
                  </div>
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
                    <div className={cn('w-0 h-0 border-l-[5px] border-r-[5px] border-t-[8px] border-l-transparent border-r-transparent',
                      isCurrent ? 'border-t-amber-500' : 'border-t-white/95')} />
                  </div>
                </div>
                <div className={cn(
                  'absolute left-1/2 -translate-x-1/2 top-[38px] px-1.5 py-0.5 rounded-full text-[9px] font-semibold whitespace-nowrap border',
                  isCurrent ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white/85 text-gray-800 border-gray-200',
                )}>
                  {p.place}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/**
 * 李白 — 右页（对话 + 诗歌挑战）
 */
export function LiBaiRight() {
  const dispatch = useDispatch<AppDispatch>()
  const { activePointId, activatedPointIds, chatsByPointId, sending, sendError } = useSelector((s: RootState) => s.poetry)
  const [input, setInput] = useState('')

  // 诗歌挑战 state
  type Tab = 'chat' | 'challenge'
  type Phase = 'idle' | 'loading_poem' | 'poem_ready' | 'loading_quiz' | 'quiz_ready' | 'submitted'
  const [tab, setTab] = useState<Tab>('chat')
  const [phase, setPhase] = useState<Phase>('idle')
  const [poem, setPoem] = useState<{ poemTitle: string; poemText: string; analysis: string } | null>(null)
  const [quizQuestions, setQuizQuestions] = useState<Array<{ question_type: string; stem: string; options?: string[]; score: number }>>([])
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({})
  const [quizScore, setQuizScore] = useState<number | null>(null)
  const [challengeError, setChallengeError] = useState<string | null>(null)

  const activePoint = useMemo(() => LI_BAI_POINTS.find((p) => p.id === activePointId) || null, [activePointId])
  const chatList = activePoint ? chatsByPointId[activePoint.id] || [] : []
  const chatEndRef = useRef<HTMLDivElement>(null)

  // 切换地点时重置挑战状态
  useEffect(() => {
    setTab('chat'); setPhase('idle'); setPoem(null); setQuizQuestions([]); setQuizAnswers({}); setQuizScore(null); setChallengeError(null)
  }, [activePointId])

  useEffect(() => {
    if (!activatedPointIds.length) return
    for (const pointId of activatedPointIds) dispatch(fetchHistory({ poetId: 'libai', pointId }))
  }, [activatedPointIds, dispatch])

  useEffect(() => {
    if (!activePointId) return
    dispatch(fetchHistory({ poetId: 'libai', pointId: activePointId }))
  }, [activePointId, dispatch])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatList.length])

  const send = async () => {
    if (!activePoint) return
    const text = input.trim()
    if (!text) return
    setInput('')
    await dispatch(streamChat({
      poetId: 'libai',
      point: { id: activePoint.id, period: activePoint.periodLabel, place: activePoint.place, title: activePoint.title, adYear: activePoint.adYear, age: ageFromAdYear(activePoint.adYear), intro: activePoint.intro, hintKeywords: activePoint.hintKeywords },
      userText: text, temperature: 0.8, maxTokens: 300,
    }))
  }

  // 诗歌挑战：先查本地诗词库，再调 API 做赏析
  const handlePoemChallenge = async () => {
    setTab('challenge')
    if (poem) return
    if (!activePoint) return
    setPhase('loading_poem')
    setChallengeError(null)
    try {
      // 1) 查本地李白诗词库
      const localPoem = findPoemByPointId(activePoint.id)
      const payload: Record<string, unknown> = {
        poetName: '李白', dynasty: '唐',
        place: activePoint.place, adYear: activePoint.adYear, title: activePoint.title,
      }
      if (localPoem) {
        // 本地库命中 → 传给 API，AI 只做赏析
        payload.poemTitle = localPoem.poemTitle
        payload.poemText = localPoem.poemText
        payload.creationNote = localPoem.creationNote
      }
      // 2) 调用 API（有本地诗 → AI 赏析；无本地诗 → AI 搜索+赏析）
      const res = await fetch('/api/poet/poem-challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json())
      if (!res?.success) throw new Error(res?.error || '获取诗歌失败')
      setPoem(res.data)
      setPhase('poem_ready')
    } catch (e) {
      setChallengeError(e instanceof Error ? e.message : String(e))
      setPhase('idle')
    }
  }

  // 生成题目
  const handleStartQuiz = async () => {
    if (!poem) return
    setPhase('loading_quiz')
    setChallengeError(null)
    try {
      const res = await fetch('/api/poet/poem-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(poem),
      }).then((r) => r.json())
      if (!res?.success) throw new Error(res?.error || '生成题目失败')
      setQuizQuestions(res.data.questions || [])
      setPhase('quiz_ready')
    } catch (e) {
      setChallengeError(e instanceof Error ? e.message : String(e))
      setPhase('poem_ready')
    }
  }

  // 提交答案（设计阶段默认 61 分）
  const handleSubmitQuiz = () => {
    setQuizScore(61)
    setPhase('submitted')
    if (activePoint) {
      dispatch(activatePoint({ poetId: 'libai', pointId: activePoint.id }))
    }
  }

  // 前往下一站（平滑运镜由左页根据 activePointId 自动完成）
  const currentIdx = LI_BAI_POINTS.findIndex((p) => p.id === activePointId)
  const hasNext = currentIdx >= 0 && currentIdx < LI_BAI_POINTS.length - 1
  const goNext = () => {
    if (!hasNext) return
    const next = LI_BAI_POINTS[currentIdx + 1]
    dispatch(poetryActions.setActivePoint(next.id))
    dispatch(poetryActions.setSelectedPeriod(next.periodId))
  }

  // 如果没有选中地点，显示引导
  if (!activePoint) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-4">
        <MessageSquareText size={36} className="text-amber-300/60 mb-3" />
        <h3 className="text-base font-bold text-amber-900 mb-1" style={{ fontFamily: 'serif' }}>入境同行</h3>
        <p className="text-xs text-amber-700/50 leading-relaxed max-w-xs">
          地图正在聚焦到李白的第一个人生站点，请稍候…
        </p>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col relative overflow-hidden -m-6"> {/* 用负边距抵消外部padding */}
      {/* 背景视频 */}
      <video
        src="/videos/transition/desert.mp4"
        autoPlay
        loop
        muted
        className="absolute inset-0 w-full h-full object-cover z-0 opacity-40 sepia-[.5] brightness-110 contrast-100"
      />
      {/* 内容容器 */}
      <div className="relative z-20 h-full flex flex-col p-6"> {/* 将padding移到内部 */}
        {/* 标题 + 关闭 */}
        <div className="flex items-start justify-between gap-2 mb-2 pb-2 border-b border-amber-200/30">
        <div>
          <div className="text-sm font-extrabold text-amber-900">{activePoint.title}·{activePoint.place}</div>
          <div className="text-[10px] text-amber-600/60">李白·{ageFromAdYear(activePoint.adYear)}岁</div>
        </div>
        <button onClick={() => dispatch(poetryActions.setActivePoint(null))}
          className="p-1.5 rounded-lg hover:bg-amber-100/50 text-amber-400 hover:text-amber-700 transition-colors">
          <X size={14} />
        </button>
      </div>

      {/* Tab 切换：对话 / 诗歌挑战 */}
      <div className="flex gap-1 mb-2">
        <button onClick={() => setTab('chat')}
          className={cn('px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors',
            tab === 'chat' ? 'bg-amber-800 text-white' : 'bg-amber-100/50 text-amber-700 hover:bg-amber-100')}>
          同行
        </button>
        <button onClick={handlePoemChallenge}
          className={cn('px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors',
            tab === 'challenge' ? 'bg-amber-800 text-white' : 'bg-amber-100/50 text-amber-700 hover:bg-amber-100')}>
          诗歌挑战
        </button>
      </div>

      {/* ======== 对话 Tab ======== */}
      {tab === 'chat' && (
        <>
          <div className="text-[11px] text-amber-800/70 leading-relaxed mb-2 bg-amber-50/30 rounded-lg p-2">
            {activePoint.intro}
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 mb-2">
            {chatList.length === 0 && (
              <div className="text-[10px] text-amber-500/60 text-center py-4">风沙渐静，李白正望向远处。写下一句话，与他同行。</div>
            )}
            {chatList.map((m) => (
              <div key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={cn('max-w-[85%] rounded-xl px-3 py-2 text-[11px] leading-relaxed',
                  m.role === 'user' ? 'bg-amber-800 text-white' : 'bg-white/70 text-amber-900 border border-amber-200/40')}>
                  <div dangerouslySetInnerHTML={{ __html: renderMarkdownLite(m.content) }} />
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <div className="border-t border-amber-200/30 pt-2">
            <div className="flex items-end gap-2">
              <textarea value={input} onChange={(e) => setInput(e.target.value.slice(0, 200))}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                rows={2} className="flex-1 resize-none rounded-xl border border-amber-200/50 bg-white/50 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-400/40" placeholder="写下给李白的一句话（≤200字）" />
              <button onClick={send} disabled={!activePoint || sending || !input.trim()}
                className={cn('w-[38px] h-[38px] rounded-xl font-bold text-[11px] flex items-center justify-center',
                  !activePoint || sending || !input.trim() ? 'bg-amber-100 text-amber-400 cursor-not-allowed' : 'bg-amber-800 text-white hover:bg-amber-700')}>
                <MessageSquareText size={15} />
              </button>
            </div>
            {sendError && <div className="text-[10px] text-red-500 mt-1">{sendError}</div>}
          </div>
        </>
      )}

      {/* ======== 诗歌挑战 Tab ======== */}
      {tab === 'challenge' && (
        <div className="flex-1 overflow-y-auto">
          {/* 加载诗歌中 */}
          {phase === 'loading_poem' && (
            <div className="flex items-center justify-center h-full">
              <div className="flex flex-col items-center gap-2">
                <Loader2 size={20} className="animate-spin text-amber-600" />
                <span className="text-xs text-amber-700">AI 正在搜索诗歌…</span>
              </div>
            </div>
          )}

          {/* 诗歌 + 分析 */}
          {(phase === 'poem_ready' || phase === 'loading_quiz' || phase === 'quiz_ready' || phase === 'submitted') && poem && (
            <div className="space-y-3">
              {/* 诗歌 */}
              <div className="bg-white/60 rounded-xl border border-amber-200/40 px-4 py-4 text-center">
                <div className="text-sm font-extrabold text-amber-900 mb-0.5" style={{ fontFamily: 'serif' }}>{poem.poemTitle}</div>
                <div className="text-[10px] text-amber-600/60 mb-3">［唐］李白</div>
                <div className="space-y-1">
                  {poem.poemText.split('\n').map((line: string, i: number) => (
                    <p key={i} className="text-[12px] text-amber-900 leading-relaxed tracking-wide" style={{ fontFamily: 'serif' }}>{line}</p>
                  ))}
                </div>
              </div>

              {/* 分析 */}
              <div className="bg-amber-50/40 rounded-xl border border-amber-200/30 p-3">
                <div className="text-[10px] font-bold text-amber-700 mb-1">诗歌赏析</div>
                <div className="text-[11px] text-amber-800/80 leading-relaxed whitespace-pre-line">{poem.analysis}</div>
              </div>

              {/* 进入解题按钮 */}
              {phase === 'poem_ready' && (
                <button onClick={handleStartQuiz}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-700 to-amber-900 text-white font-bold text-xs hover:from-amber-600 hover:to-amber-800 transition-all shadow-md">
                  进行解题
                </button>
              )}

              {/* 生成题目中 */}
              {phase === 'loading_quiz' && (
                <div className="flex items-center justify-center gap-2 py-3">
                  <Loader2 size={14} className="animate-spin text-amber-600" />
                  <span className="text-xs text-amber-700">AI 正在生成题目…</span>
                </div>
              )}

              {/* 题目列表 */}
              {(phase === 'quiz_ready' || phase === 'submitted') && quizQuestions.length > 0 && (
                <div className="space-y-3">
                  <div className="text-[10px] font-bold text-amber-700">答题挑战（共 {quizQuestions.length} 题）</div>
                  {quizQuestions.map((q, i) => (
                    <div key={i} className="bg-white/60 rounded-xl border border-amber-200/40 p-3">
                      <div className="text-[11px] font-bold text-amber-900 mb-2">{i + 1}. {q.stem}</div>
                      {q.options && q.options.map((opt, oi) => (
                        <label key={oi} className={cn(
                          'flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors mb-1',
                          quizAnswers[i] === opt ? 'bg-amber-200/50 text-amber-900' : 'hover:bg-amber-50/50 text-amber-800',
                          phase === 'submitted' && 'pointer-events-none',
                        )}>
                          <input type="radio" name={`q${i}`} value={opt} checked={quizAnswers[i] === opt}
                            onChange={() => setQuizAnswers((prev) => ({ ...prev, [i]: opt }))}
                            disabled={phase === 'submitted'}
                            className="accent-amber-700" />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ))}

                  {/* 提交按钮 */}
                  {phase === 'quiz_ready' && (
                    <button onClick={handleSubmitQuiz}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold text-xs hover:from-emerald-500 hover:to-teal-600 transition-all shadow-md">
                      提交答案
                    </button>
                  )}

                  {/* 得分结果 */}
                  {phase === 'submitted' && quizScore !== null && (
                    <div className={cn('rounded-xl p-3 text-center border',
                      quizScore >= 60 ? 'bg-emerald-50/60 border-emerald-200/50' : 'bg-red-50/60 border-red-200/50')}>
                      <div className={cn('text-2xl font-extrabold mb-1', quizScore >= 60 ? 'text-emerald-700' : 'text-red-600')}>
                        {quizScore} 分
                      </div>
                      <div className={cn('text-[11px] font-bold', quizScore >= 60 ? 'text-emerald-600' : 'text-red-500')}>
                        {quizScore >= 60 ? '🎉 挑战成功！气泡已点亮' : '再接再厉，未能点亮气泡'}
                      </div>
                      {quizScore >= 60 && hasNext && (
                        <button onClick={goNext}
                          className="mt-3 inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-700 to-amber-900 text-white font-bold text-xs hover:from-amber-600 hover:to-amber-800 transition-all shadow-md">
                          下一站 <ArrowRight size={14} />
                        </button>
                      )}
                      {quizScore >= 60 && !hasNext && (
                        <div className="mt-2 text-[11px] text-amber-600">🎊 恭喜！已完成李白全部人生旅程</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 错误 */}
          {challengeError && (
            <div className="text-xs text-red-600 bg-red-50/60 px-3 py-2 rounded-lg mt-2">
              {challengeError}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  )
}
