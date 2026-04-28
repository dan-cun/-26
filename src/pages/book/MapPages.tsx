import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Loader2, MessageSquareText, X } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import type { AppDispatch, RootState } from '@/store'
import { activatePoint, fetchHistory, fetchProgress, poetryActions, streamChat } from '@/store/poetrySlice'
import type { MapBounds } from '@/store/poetrySlice'
import { useBook } from '@/components/BookShell'
import { cn } from '@/lib/utils'
import { unlockPoet } from './AchievePages'

function lonLatToPercent(lon: number, lat: number, bounds: MapBounds) {
  const x = (lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)
  const y = (bounds.latMax - lat) / (bounds.latMax - bounds.latMin)
  return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) }
}
function escapeHtml(s: string) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') }
function renderMd(md: string) { let s=escapeHtml(md); s=s.replace(/`([^`]+)`/g,'<code class="px-1 py-0.5 rounded bg-slate-100 text-slate-800">$1</code>'); s=s.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>'); s=s.replace(/\*([^*]+)\*/g,'<em>$1</em>'); return s.replace(/\n/g,'<br/>') }

const BASE_ZOOM = 2.5
const MIN_ZOOM = 1.8
const MAX_ROTATE = 3.5

function calcSmartCamera(px: number, py: number, nextPx?: number, nextPy?: number) {
  const edgeDist = Math.min(px, 1 - px, py, 1 - py)
  const edgeFactor = Math.min(1, edgeDist / 0.2)
  const scale = MIN_ZOOM + (BASE_ZOOM - MIN_ZOOM) * edgeFactor
  let tx = 50 - px * scale * 100
  let ty = 50 - py * scale * 100
  const minTx = 100 - scale * 100
  const minTy = 100 - scale * 100
  tx = Math.max(minTx, Math.min(0, tx))
  ty = Math.max(minTy, Math.min(0, ty))
  let rotate = 0
  if (nextPx !== undefined && nextPy !== undefined) rotate = Math.max(-MAX_ROTATE, Math.min(MAX_ROTATE, (nextPx - px) * 15))
  return { tx, ty, scale, rotate }
}

function getSceneVideo(place = '', title = '') {
  const text = `${place}${title}`
  if (/雪|寒|塞|北|边|沙|漠|凉州|敦煌|西域|边塞/.test(text)) return '/videos/transition/desert.mp4'
  if (/月|夜|江|湖|水|舟|浔阳|黄州|赤壁|杭州|苏州/.test(text)) return '/videos/transition/moonnight.mp4'
  if (/宫|京|长安|洛阳|汴京|朝|殿|仕|官/.test(text)) return '/videos/transition/palace.mp4'
  if (/竹|山|林|隐|庐|寺|溪/.test(text)) return '/videos/transition/bamboo.mp4'
  return '/videos/bg/1.mp4'
}

function resolvePoetAge(pointAge: number | undefined, adYear: number, birthYear: number) {
  if (Number.isFinite(pointAge) && (pointAge as number) >= 0 && (pointAge as number) <= 120) return Math.round(pointAge as number)
  if (!Number.isFinite(adYear) || !Number.isFinite(birthYear)) return null
  const age = adYear - birthYear
  if (Number.isFinite(age) && age >= 0 && age <= 120) return Math.round(age)
  return null
}

export function MapLeft() {
  const { flipTo } = useBook()
  const dispatch = useDispatch<AppDispatch>()
  const { activePointId, activatedPointIds, mapImageUrl, mapBounds, analyzingMap, dynamicProfile } = useSelector((s: RootState) => s.poetry)

  const profile = dynamicProfile
  const poetName = profile?.poetName || '诗人'
  const allPoints = profile?.points || []
  const poetId = profile?.poetId || ''
  const progressPct = allPoints.length > 0 ? Math.round((activatedPointIds.length / allPoints.length) * 100) : 0

  useEffect(() => { if (poetId) dispatch(fetchProgress(poetId)) }, [dispatch, poetId])
  useEffect(() => {
    if (!allPoints[0]) return
    if (!activePointId || !allPoints.some((p) => p.id === activePointId)) {
      dispatch(poetryActions.setActivePoint(allPoints[0].id))
      dispatch(poetryActions.setSelectedPeriod(allPoints[0].periodId))
    }
  }, [activePointId, allPoints, dispatch])

  const currentIdx = useMemo(() => {
    const idx = allPoints.findIndex((p) => p.id === activePointId)
    return idx >= 0 ? idx : 0
  }, [activePointId, allPoints])
  const currentPoint = allPoints[currentIdx]
  const nextPoint = currentIdx < allPoints.length - 1 ? allPoints[currentIdx + 1] : null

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

  const pathPoints = useMemo(() => allPoints.slice(0, currentIdx + 1).map((p) => lonLatToPercent(p.lon, p.lat, mapBounds)), [allPoints, currentIdx, mapBounds])

  if (!profile) return (
    <div className="h-full flex flex-col items-center justify-center">
      <p className="text-sm text-amber-700">未找到诗人资料</p>
      <button onClick={() => flipTo('select')} className="mt-4 text-xs text-amber-600 underline">返回选择</button>
    </div>
  )

  if (allPoints.length === 0) return (
    <div className="h-full flex flex-col items-center justify-center text-center px-4">
      <p className="text-sm font-bold text-amber-900">暂无可展示的生平地点</p>
      <p className="mt-2 text-[11px] text-amber-700/60">AI 未返回有效地图数据，请返回后换一个诗人姓名或重新生成。</p>
      <button onClick={() => flipTo('select')} className="mt-4 text-xs text-amber-600 underline">返回选择</button>
    </div>
  )

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <button onClick={() => flipTo('select')} className="text-[11px] text-amber-700/60 hover:text-amber-900 flex items-center gap-1"><ArrowLeft size={13}/> 返回</button>
        <span className="text-[10px] text-amber-600/50">进度 {progressPct}%</span>
      </div>
      <div className="mb-2">
        <div className="text-sm font-extrabold text-amber-900">{currentPoint?.periodLabel || poetName} · {currentPoint?.place || '生平地图'}</div>
        <div className="text-[10px] text-amber-600/50">第 {currentIdx + 1} / {allPoints.length} 站 · {mapBounds.description || '点击气泡进入对话'}</div>
      </div>
      <div className="flex-1 relative rounded-xl overflow-hidden border border-amber-200/30 bg-amber-50/20">
        <div className="absolute inset-0" style={cameraStyle}>
          {mapImageUrl && <img src={mapImageUrl} alt="地图" className="w-full h-full select-none pointer-events-none" style={{ display: 'block', objectFit: 'fill' }} draggable={false} />}
          {!analyzingMap && <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
            {pathPoints.length >= 2 && <polyline points={pathPoints.map((p) => `${p.x * 100}%,${p.y * 100}%`).join(' ')} fill="none" stroke="#EF4444" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="6 3" vectorEffect="non-scaling-stroke"/>}
          </svg>}
          {!analyzingMap && allPoints.slice(0, currentIdx + 1).map((p, i) => {
            const pos = lonLatToPercent(p.lon, p.lat, mapBounds)
            const isCurrent = i === currentIdx
            const isActivated = activatedPointIds.includes(p.id)
            return (
              <button key={p.id} onClick={() => { dispatch(poetryActions.setActivePoint(p.id)); dispatch(poetryActions.setSelectedPeriod(p.periodId)) }}
                className="absolute -translate-x-1/2 -translate-y-1/2 group z-10" style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, transition: 'opacity 0.6s' }}>
                <div className="relative w-8 h-10">
                  <div className={cn('absolute top-0 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full border flex items-center justify-center',
                    isCurrent ? 'border-amber-400 bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 shadow-lg shadow-amber-400/50 animate-pulse' :
                      isActivated ? 'border-white/70 bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-700' : 'border-gray-300 bg-gray-400/60')}>
                    <div className="w-4 h-4 rounded-full bg-white/20 border border-white/30"/>
                  </div>
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2"><div className={cn('w-0 h-0 border-l-[5px] border-r-[5px] border-t-[8px] border-l-transparent border-r-transparent', isCurrent ? 'border-t-amber-500' : 'border-t-white/95')}/></div>
                </div>
                <div className={cn('absolute left-1/2 -translate-x-1/2 top-[38px] px-1.5 py-0.5 rounded-full text-[9px] font-semibold whitespace-nowrap border',
                  isCurrent ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white/85 text-gray-800 border-gray-200')}>{p.place}</div>
              </button>
            )
          })}
          
          {/* 小人跟随当前选中的气泡 */}
          {!analyzingMap && currentPoint && (
            <div
              className="absolute -translate-x-1/2 z-30 pointer-events-none will-change-[left,top]"
              style={{
                left: `${lonLatToPercent(currentPoint.lon, currentPoint.lat, mapBounds).x * 100}%`,
                top: `calc(${lonLatToPercent(currentPoint.lon, currentPoint.lat, mapBounds).y * 100}% - 44px)`,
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
      </div>
    </div>
  )
}

export function MapRight() {
  const dispatch = useDispatch<AppDispatch>()
  const { activePointId, activatedPointIds, chatsByPointId, sending, sendError, dynamicProfile } = useSelector((s: RootState) => s.poetry)
  const [input, setInput] = useState('')
  type Tab = 'chat' | 'challenge'
  type Phase = 'idle' | 'loading_poem' | 'poem_ready' | 'loading_quiz' | 'quiz_ready' | 'grading' | 'submitted'
  const [tab, setTab] = useState<Tab>('chat')
  const [phase, setPhase] = useState<Phase>('idle')
  const [poem, setPoem] = useState<{ poemTitle: string; poemText: string; analysis: string } | null>(null)
  const [quizQuestions, setQuizQuestions] = useState<Array<{ question_type: string; stem: string; options?: string[]; correct_answer?: string; score: number }>>([])
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({})
  const [quizScore, setQuizScore] = useState<number | null>(null)
  const [gradeResults, setGradeResults] = useState<Array<{ index: number; score: number; fullScore: number; comment: string }>>([])
  const [challengeError, setChallengeError] = useState<string | null>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  const profile = dynamicProfile
  const poetName = profile?.poetName || '诗人'
  const poetId = profile?.poetId || ''
  const dynasty = profile?.dynasty || '唐'
  const birthYear = profile?.birthYear || 0
  const allPoints = profile?.points || []
  const activePoint = useMemo(() => allPoints.find(p => p.id === activePointId) || null, [allPoints, activePointId])
  const activePointAge = useMemo(
    () => (activePoint ? resolvePoetAge(activePoint.age, activePoint.adYear, birthYear) : null),
    [activePoint, birthYear],
  )
  const chatList = activePoint ? chatsByPointId[activePoint.id] || [] : []
  const currentIdx = allPoints.findIndex((p) => p.id === activePointId)
  const hasNext = currentIdx >= 0 && currentIdx < allPoints.length - 1
  const sceneVideo = getSceneVideo(activePoint?.place, activePoint?.title)
  const allCompleted = Boolean(profile && allPoints.length > 0 && allPoints.every((p) => activatedPointIds.includes(p.id)))

  useEffect(() => { setTab('chat'); setPhase('idle'); setPoem(null); setQuizQuestions([]); setQuizAnswers({}); setQuizScore(null); setGradeResults([]); setChallengeError(null) }, [activePointId])
  useEffect(() => { if(!activatedPointIds.length||!poetId) return; activatedPointIds.forEach(id => dispatch(fetchHistory({poetId,pointId:id}))) }, [activatedPointIds,dispatch,poetId])
  useEffect(() => { if(activePointId&&poetId) dispatch(fetchHistory({poetId,pointId:activePointId})) }, [activePointId,dispatch,poetId])
  useEffect(() => { chatEndRef.current?.scrollIntoView({behavior:'smooth'}) }, [chatList.length])
  useEffect(() => { if (allCompleted && profile) void unlockPoet(profile.poetName, undefined, profile.dynasty) }, [allCompleted, profile])

  const send = async () => {
    if(!activePoint||!poetId||activePointAge===null) return; const text=input.trim(); if(!text) return; setInput('')
    await dispatch(streamChat({ poetId, poetName, dynasty, point:{id:activePoint.id, period:activePoint.periodLabel, place:activePoint.place, title:activePoint.title, adYear:activePoint.adYear, age:activePointAge, intro:activePoint.intro, hintKeywords:activePoint.hintKeywords}, userText:text, temperature:0.8, maxTokens:300 }))
  }

  const handlePoemChallenge = async () => {
    setTab('challenge')
    if (poem || !activePoint) return
    if (activePointAge === null) {
      setChallengeError('当前记录年龄缺失或未知，已跳过该记录，不生成相关内容。')
      return
    }
    setPhase('loading_poem')
    setChallengeError(null)
    try {
      const res = await fetch('/api/poet/poem-challenge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ poetName, dynasty, place: activePoint.place, adYear: activePoint.adYear, title: activePoint.title }) }).then((r) => r.json())
      if (!res?.success) throw new Error(res?.error || '获取诗歌失败')
      setPoem(res.data)
      setPhase('poem_ready')
    } catch (e) { setChallengeError(e instanceof Error ? e.message : String(e)); setPhase('idle') }
  }

  const handleStartQuiz = async () => {
    if (!poem) return
    setPhase('loading_quiz')
    setChallengeError(null)
    try {
      const res = await fetch('/api/poet/poem-quiz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(poem) }).then((r) => r.json())
      if (!res?.success) throw new Error(res?.error || '生成题目失败')
      setQuizQuestions(res.data.questions || [])
      setPhase('quiz_ready')
    } catch (e) { setChallengeError(e instanceof Error ? e.message : String(e)); setPhase('poem_ready') }
  }

  const handleSubmitQuiz = async () => {
    if (!poem || !activePoint) return
    setPhase('grading')
    setChallengeError(null)
    try {
      const res = await fetch('/api/poet/poem-grade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...poem, questions: quizQuestions, answers: quizAnswers }) }).then((r) => r.json())
      if (!res?.success) throw new Error(res?.error || 'AI 批阅失败')
      const total = Number(res.data.total)
      setQuizScore(Number.isFinite(total) ? total : 0)
      setGradeResults(Array.isArray(res.data.results) ? res.data.results : [])
      setPhase('submitted')
      if (Number.isFinite(total) && total >= 60) {
        dispatch(activatePoint({ poetId, pointId: activePoint.id }))
        // 如果还有下一站，在短暂延迟后自动平移到下一个气泡位置
        if (hasNext) {
          setTimeout(() => {
            const next = allPoints[currentIdx + 1]
            dispatch(poetryActions.setActivePoint(next.id))
            dispatch(poetryActions.setSelectedPeriod(next.periodId))
          }, 1500)
        }
      }
    } catch (e) { setChallengeError(e instanceof Error ? e.message : String(e)); setPhase('quiz_ready') }
  }

  const goNext = () => {
    if (!hasNext) return
    const next = allPoints[currentIdx + 1]
    dispatch(poetryActions.setActivePoint(next.id))
    dispatch(poetryActions.setSelectedPeriod(next.periodId))
  }

  if (!activePoint) return (
    <div className="h-full flex flex-col items-center justify-center text-center px-4">
      <MessageSquareText size={36} className="text-amber-300/60 mb-3"/>
      <h3 className="text-sm font-bold text-amber-900 mb-1" style={{fontFamily:'serif'}}>入境同行</h3>
      <p className="text-[11px] text-amber-700/50 max-w-xs">地图正在聚焦到{poetName}的第一个人生站点，请稍候…</p>
    </div>
  )

  return (
    <div className="h-full flex flex-col relative overflow-hidden -m-6">
      <video src={sceneVideo} autoPlay loop muted className="absolute inset-0 w-full h-full object-cover z-0 opacity-24 sepia-[.65] saturate-[.75] brightness-125 contrast-90 mix-blend-multiply" />
      <div className="absolute inset-0 z-10 bg-[radial-gradient(circle_at_50%_18%,rgba(255,252,232,0.78),rgba(245,225,170,0.46)_48%,rgba(178,116,45,0.18)_100%)]" />
      <div className="absolute inset-x-5 top-5 bottom-5 z-10 rounded-[22px] border border-amber-200/25 bg-[#fff7df]/30 shadow-inner" />
      <div className="relative z-20 h-full flex flex-col p-6">
        <div className="flex items-start justify-between gap-2 mb-2 pb-2 border-b border-amber-200/30">
          <div>
            <div className="text-sm font-extrabold text-amber-900">{activePoint.title}·{activePoint.place}</div>
            <div className="text-[10px] text-amber-600/60">
              {poetName}{activePointAge !== null ? `·${activePointAge}岁` : ''}
            </div>
          </div>
          <button onClick={()=>dispatch(poetryActions.setActivePoint(null))} className="p-1.5 rounded-lg hover:bg-amber-100/50 text-amber-400"><X size={14}/></button>
        </div>
        <div className="flex gap-1 mb-2">
          <button onClick={() => setTab('chat')} className={cn('px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors', tab === 'chat' ? 'bg-amber-800 text-white' : 'bg-amber-100/50 text-amber-700 hover:bg-amber-100')}>同行</button>
          <button onClick={handlePoemChallenge} className={cn('px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors', tab === 'challenge' ? 'bg-amber-800 text-white' : 'bg-amber-100/50 text-amber-700 hover:bg-amber-100')}>诗歌挑战</button>
        </div>
        {tab === 'chat' && (
          <>
            <div className="text-[11px] text-amber-800/70 leading-relaxed mb-2 bg-amber-50/30 rounded-lg p-2">{activePoint.intro}</div>
            <div className="flex-1 overflow-y-auto space-y-2 mb-2">
              {chatList.length===0 && <div className="text-[10px] text-amber-500/60 text-center py-4">风声渐起，{poetName}正望向远处。写下一句话，与他同行。</div>}
              {chatList.map(m => <div key={m.id} className={cn('flex', m.role==='user'?'justify-end':'justify-start')}><div className={cn('max-w-[85%] rounded-xl px-3 py-2 text-[11px] leading-relaxed', m.role==='user'?'bg-amber-800 text-white':'bg-white/70 text-amber-900 border border-amber-200/40')}><div dangerouslySetInnerHTML={{__html: renderMd(m.content)}}/></div></div>)}
              <div ref={chatEndRef}/>
            </div>
            <div className="border-t border-amber-200/30 pt-2"><div className="flex items-end gap-2"><textarea value={input} onChange={e=>setInput(e.target.value.slice(0,200))} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}} rows={2} className="flex-1 resize-none rounded-xl border border-amber-200/50 bg-white/50 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-400/40" placeholder={`写下给${poetName}的一句话（≤200字）`}/><button onClick={send} disabled={!activePoint||sending||!input.trim()} className={cn('w-[38px] h-[38px] rounded-xl font-bold text-[11px] flex items-center justify-center', !activePoint||sending||!input.trim()?'bg-amber-100 text-amber-400 cursor-not-allowed':'bg-amber-800 text-white hover:bg-amber-700')}><MessageSquareText size={15}/></button></div>{sendError && <div className="text-[10px] text-red-500 mt-1">{sendError}</div>}</div>
          </>
        )}
        {tab === 'challenge' && (
          <div className="flex-1 overflow-y-auto">
            {phase === 'loading_poem' && <div className="flex items-center justify-center h-full"><div className="flex flex-col items-center gap-2"><Loader2 size={20} className="animate-spin text-amber-600"/><span className="text-xs text-amber-700">AI 正在搜索诗歌…</span></div></div>}
            {(phase === 'poem_ready' || phase === 'loading_quiz' || phase === 'quiz_ready' || phase === 'grading' || phase === 'submitted') && poem && (
              <div className="space-y-3"><div className="bg-[#fffaf0]/78 rounded-2xl border border-amber-200/45 px-4 py-4 text-center shadow-[0_8px_24px_rgba(120,68,24,0.08)] backdrop-blur-[2px]"><div className="text-sm font-extrabold text-amber-900 mb-0.5" style={{ fontFamily: 'serif' }}>{poem.poemTitle}</div><div className="text-[10px] text-amber-600/60 mb-3">［{dynasty}］{poetName}</div><div className="space-y-1">{poem.poemText.split('\n').map((line, i) => <p key={i} className="text-[12px] text-amber-900 leading-relaxed tracking-wide" style={{ fontFamily: 'serif' }}>{line}</p>)}</div></div><div className="bg-[#fff6df]/70 rounded-2xl border border-amber-200/40 p-3 shadow-[0_8px_22px_rgba(120,68,24,0.06)] backdrop-blur-[2px]"><div className="text-[10px] font-bold text-amber-700 mb-1">诗歌赏析</div><div className="text-[11px] text-amber-800/85 leading-relaxed whitespace-pre-line">{poem.analysis}</div></div>{phase === 'poem_ready' && <button onClick={handleStartQuiz} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-700 to-amber-900 text-white font-bold text-xs hover:from-amber-600 hover:to-amber-800 transition-all shadow-md">进行解题</button>}{phase === 'loading_quiz' && <div className="flex items-center justify-center gap-2 py-3"><Loader2 size={14} className="animate-spin text-amber-600"/><span className="text-xs text-amber-700">AI 正在生成题目…</span></div>}{(phase === 'quiz_ready' || phase === 'grading' || phase === 'submitted') && quizQuestions.length > 0 && <div className="space-y-3"><div className="text-[10px] font-bold text-amber-700">答题挑战（共 {quizQuestions.length} 题）</div>{quizQuestions.map((q, i) => <div key={i} className="bg-[#fffaf0]/78 rounded-2xl border border-amber-200/45 p-3 shadow-[0_8px_22px_rgba(120,68,24,0.06)] backdrop-blur-[2px]"><div className="text-[11px] font-bold text-amber-900 mb-2">{i + 1}. {q.stem}</div>{q.options ? q.options.map((opt, oi) => <label key={oi} className={cn('flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors mb-1', quizAnswers[i] === opt ? 'bg-amber-200/50 text-amber-900' : 'hover:bg-amber-50/50 text-amber-800', phase === 'submitted' && 'cursor-default')}><input type="radio" name={`q-${i}`} checked={quizAnswers[i] === opt} disabled={phase === 'submitted'} onChange={() => setQuizAnswers(prev => ({...prev, [i]: opt}))}/><span>{opt}</span></label>) : <textarea value={quizAnswers[i] || ''} disabled={phase === 'submitted'} onChange={(e) => setQuizAnswers(prev => ({...prev, [i]: e.target.value.slice(0, 300)}))} className="w-full min-h-[70px] resize-none rounded-lg border border-amber-200/50 bg-white/50 px-2 py-2 text-[11px] outline-none focus:ring-2 focus:ring-amber-400/30" placeholder="写下你的理解…"/>}{phase === 'submitted' && gradeResults.find(r => r.index === i) && <div className="mt-2 text-[10px] text-amber-700 bg-amber-50/60 rounded-lg px-2 py-1.5">得分 {gradeResults.find(r => r.index === i)?.score}/{gradeResults.find(r => r.index === i)?.fullScore}：{gradeResults.find(r => r.index === i)?.comment}</div>}</div>)}{phase === 'quiz_ready' && <button onClick={handleSubmitQuiz} disabled={Object.keys(quizAnswers).length < quizQuestions.length} className={cn('w-full py-2.5 rounded-xl font-bold text-xs transition-all shadow-md', Object.keys(quizAnswers).length < quizQuestions.length ? 'bg-amber-100 text-amber-400 cursor-not-allowed' : 'bg-gradient-to-r from-amber-700 to-amber-900 text-white hover:from-amber-600 hover:to-amber-800')}>提交给 AI 批阅</button>}{phase === 'grading' && <div className="flex items-center justify-center gap-2 py-3"><Loader2 size={14} className="animate-spin text-amber-600"/><span className="text-xs text-amber-700">AI 正在批阅…</span></div>}{phase === 'submitted' && <div className="bg-[#fffaf0]/82 rounded-2xl border border-amber-200/45 p-3 text-center shadow-[0_8px_22px_rgba(120,68,24,0.06)] backdrop-blur-[2px]"><div className="text-[10px] text-amber-600 mb-1">AI 批阅总分</div><div className="text-2xl font-extrabold text-amber-900">{quizScore}</div>{quizScore !== null && quizScore >= 60 && <div className="text-[10px] text-emerald-700 mt-1">挑战通过，已点亮此站气泡</div>}{quizScore !== null && quizScore < 60 && <div className="text-[10px] text-amber-700 mt-1">再读一遍诗意，重新挑战会更好</div>}{hasNext && quizScore !== null && quizScore >= 60 && <button onClick={goNext} className="mt-2 px-4 py-2 rounded-xl bg-amber-800 text-white text-xs font-bold hover:bg-amber-700">进入下一站</button>}</div>}</div>}</div>
            )}
            {challengeError && <div className="text-xs text-red-600 bg-red-50/60 px-3 py-2 rounded-lg mt-2">{challengeError}</div>}
          </div>
        )}
      </div>
    </div>
  )
}
