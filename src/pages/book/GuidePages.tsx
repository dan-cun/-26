import React, { useState, useEffect, useCallback, useRef } from 'react'
import { ArrowRight, Bot, MapPin, MessageCircle, Sparkles } from 'lucide-react'
import { useBook } from '@/components/BookShell'
import { cn } from '@/lib/utils'

type GuideStep = { robotText: string; highlight?: string; action?: string }

const GUIDE_STEPS: GuideStep[] = [
  { robotText: '你好！欢迎来到「长安三万里」，我是诗小智，接下来由我带你了解这里的玩法。' },
  { robotText: '在这里，你可以穿越千年时光，踏上诗人走过的山河，与他们面对面交谈。' },
  { robotText: '我先以李白为例，给你简单演示一下吧——', action: '好的，开始！' },
  { robotText: '首先，选择一位诗人。系统会自动梳理他的生平经历，标注出关键地点。' },
  { robotText: '然后，在疆域地图上探索——每个气泡都是诗人生命中的一个重要足迹。' },
  { robotText: '点击气泡，就能以诗人的视角，用第一人称和你对话，还有诗歌挑战等你完成！' },
  { robotText: '好了，玩法就是这些。准备好了吗？让我们从李白开始吧！', action: '进入李白的世界' },
]

/**
 * 引导 — 左页（机器人对话，累积显示）
 * 所有已播放的对话步骤在同一页内累积展示
 * 超出空间时可滚动，顶部渐变遮罩让旧消息淡出
 */
export function GuideLeft() {
  const { flipTo } = useBook()
  const [currentStep, setCurrentStep] = useState(0)
  const [animatingIdx, setAnimatingIdx] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  // 新消息出现时的入场动画
  useEffect(() => {
    setAnimatingIdx(currentStep)
    // 自动滚动到底部
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
    })
  }, [currentStep])

  const handleNext = useCallback(() => {
    if (currentStep < GUIDE_STEPS.length - 1) {
      setCurrentStep((s) => s + 1)
    } else {
      localStorage.setItem('poetry_guide_done', '1')
      flipTo('libai')
    }
  }, [currentStep, flipTo])

  const step = GUIDE_STEPS[currentStep]

  return (
    <div className="h-full flex flex-col">
      {/* 步骤指示器 */}
      <div className="flex items-center gap-1 mb-3 shrink-0">
        {GUIDE_STEPS.map((_, i) => (
          <div
            key={i}
            className={cn(
              'h-1 rounded-full transition-all duration-500',
              i === currentStep ? 'w-6 bg-amber-700' : i < currentStep ? 'w-3 bg-amber-500' : 'w-3 bg-amber-300/40',
            )}
          />
        ))}
      </div>

      {/* 对话区域（可滚动，顶部渐隐） */}
      <div className="flex-1 relative overflow-hidden min-h-0">
        {/* 顶部渐变遮罩 */}
        <div className="absolute top-0 left-0 right-0 h-10 bg-gradient-to-b from-[#f5f0e8] to-transparent z-10 pointer-events-none" />

        <div ref={scrollRef} className="h-full overflow-y-auto pr-1 pb-2 scroll-smooth" style={{ scrollbarWidth: 'thin' }}>
          {/* 留出顶部渐变空间 */}
          <div className="h-6" />

          {GUIDE_STEPS.slice(0, currentStep + 1).map((s, i) => {
            const isNew = i === animatingIdx && i === currentStep
            return (
              <div key={i} className={cn('mb-4 transition-all duration-500', isNew ? 'animate-fadeUp' : '')}>
                {/* 消息气泡 */}
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-700 to-amber-900 flex items-center justify-center shrink-0 shadow-sm">
                    <Bot size={16} className="text-amber-100" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[9px] font-bold text-amber-700 mb-0.5">诗小智</div>
                    <div className="bg-white/70 backdrop-blur-sm rounded-xl rounded-tl-sm px-3 py-2.5 shadow-sm border border-amber-200/40">
                      <p className="text-amber-950 text-[13px] leading-relaxed">{s.robotText}</p>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex gap-3 shrink-0 pt-2">
        {step?.action ? (
          <button
            onClick={handleNext}
            className="bg-gradient-to-r from-amber-700 to-amber-900 text-amber-50 px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg hover:from-amber-600 hover:to-amber-800 flex items-center gap-2 transition-all"
          >
            {step.action} <ArrowRight size={16} />
          </button>
        ) : (
          <button
            onClick={handleNext}
            className="bg-white/60 hover:bg-white/90 text-amber-900 px-5 py-2.5 rounded-xl font-bold text-sm border border-amber-200/50 shadow-sm flex items-center gap-2 transition-all"
          >
            继续 <ArrowRight size={14} />
          </button>
        )}
        <button
          onClick={() => { localStorage.setItem('poetry_guide_done', '1'); flipTo('hub') }}
          className="text-xs text-amber-600/50 hover:text-amber-800 self-center transition-colors"
        >
          跳过
        </button>
      </div>
    </div>
  )
}

/**
 * 引导 — 右页（功能展示）
 */
export function GuideRight() {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-6">
      <h3 className="text-lg font-bold text-amber-900" style={{ fontFamily: 'serif' }}>系统功能</h3>
      <div className="space-y-4 w-full">
        {[
          { icon: MessageCircle, title: '穿越对话', desc: '以诗人第一人称视角，在历史场景中与你面对面交流' },
          { icon: Sparkles, title: '诗歌挑战', desc: '每到一处，赏析当地名篇并完成诗词答题，点亮旅程' },
          { icon: MapPin, title: '动态诗人探索', desc: '输入任意诗人名，自动生成生平地图与对话体验' },
        ].map((f) => (
          <div key={f.title} className="bg-white/50 rounded-xl border border-amber-200/30 p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
              <f.icon size={16} className="text-amber-800" />
            </div>
            <div>
              <div className="text-xs font-bold text-amber-900">{f.title}</div>
              <div className="text-[10px] text-amber-700/60">{f.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
