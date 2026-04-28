import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bot, Sparkles, MapPin, MessageCircle, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * 小助手引导页
 * 机器人"诗小智"逐步引导用户了解诗歌漫游系统
 * 以李白为模板演示，完成后用户可自行选择诗人
 */

type GuideStep = {
  robotText: string
  highlight?: string
  action?: string
}

const GUIDE_STEPS: GuideStep[] = [
  {
    robotText: '你好！我是"诗小智"，你的 AI 诗歌学习助手！🤖',
    highlight: '欢迎来到诗歌漫游系统',
  },
  {
    robotText: '在这里，你可以穿越到唐宋时期，和古代诗人面对面对话，了解他们的人生故事。',
    highlight: 'AI 情境化教学',
  },
  {
    robotText: '我先用李白为例，给你演示一下怎么使用这个系统——',
    highlight: '引导教学',
    action: '好的，开始演示！',
  },
  {
    robotText: '第一步：选择一位诗人。系统会用 AI 分析他的生平经历，自动生成地图上的关键地点。',
    highlight: '① 选择诗人',
  },
  {
    robotText: '第二步：在地图上探索！每个气泡代表诗人人生中的一个重要地点，点击气泡就能和诗人对话。',
    highlight: '② 地图探索',
  },
  {
    robotText: '第三步：和诗人对话！你可以问他此地所见、诗作由来、人生感悟……他会以第一人称回答你。',
    highlight: '③ 穿越对话',
  },
  {
    robotText: '好了，现在你已经了解基本玩法了！让我们先用李白的模板体验一下吧？',
    highlight: '准备出发！',
    action: '进入李白的世界',
  },
]

function RobotAvatar({ speaking }: { speaking: boolean }) {
  return (
    <div className={cn(
      'w-14 h-14 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br from-amber-700 to-amber-900 flex items-center justify-center shadow-lg shadow-amber-900/20 shrink-0 transition-transform duration-500',
      speaking && 'animate-[floatY_2s_ease-in-out_infinite]',
    )}>
      <Bot size={28} className="text-amber-100" />
    </div>
  )
}

function ChatBubble({ text, visible }: { text: string; visible: boolean }) {
  return (
    <div
      className={cn(
        'bg-white/80 backdrop-blur-sm rounded-2xl rounded-tl-md px-5 py-4 shadow-md border border-amber-200/50 max-w-lg transition-all duration-500',
        visible
          ? 'opacity-100 animate-[bubblePop_0.4s_ease-out_forwards]'
          : 'opacity-0 scale-0',
      )}
    >
      <p className="text-amber-950 text-sm md:text-base leading-relaxed">{text}</p>
    </div>
  )
}

function FeatureCard({ icon: Icon, title, desc }: { icon: React.ElementType; title: string; desc: string }) {
  return (
    <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-amber-200/40 p-4 shadow-sm hover:shadow-md transition-all">
      <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center mb-2">
        <Icon size={18} className="text-amber-800" />
      </div>
      <div className="font-bold text-amber-950 text-sm">{title}</div>
      <div className="text-amber-800/60 text-xs mt-1">{desc}</div>
    </div>
  )
}

export default function GuidePage() {
  const navigate = useNavigate()
  const [currentStep, setCurrentStep] = useState(0)
  const [showBubble, setShowBubble] = useState(false)
  const [hasCompletedGuide, setHasCompletedGuide] = useState(false)

  const step = GUIDE_STEPS[currentStep]

  useEffect(() => {
    // 每步延迟显示对话气泡
    setShowBubble(false)
    const t = setTimeout(() => setShowBubble(true), 300)
    return () => clearTimeout(t)
  }, [currentStep])

  const handleNext = useCallback(() => {
    if (currentStep < GUIDE_STEPS.length - 1) {
      setCurrentStep((s) => s + 1)
    } else {
      // 最后一步：进入李白模板
      setHasCompletedGuide(true)
      localStorage.setItem('poetry_guide_done', '1')
      navigate('/poetry/poet-life/libai')
    }
  }, [currentStep, navigate])

  const handleSkip = useCallback(() => {
    setHasCompletedGuide(true)
    localStorage.setItem('poetry_guide_done', '1')
    navigate('/poetry-hub')
  }, [navigate])

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* 打开的课本背景 */}
      <img
        src="/backgrounds/book-bg.jpg"
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        draggable={false}
      />
      {/* 内容区域：对齐书页范围 */}
      <div
        className="absolute flex flex-col"
        style={{
          /* 书页区域（左页+右页），根据背景图中书页的实际位置 */
          left: '13%',
          right: '13%',
          top: '6%',
          bottom: '6%',
          padding: '3% 5%',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-amber-700" />
            <span className="font-bold text-amber-900" style={{ fontFamily: 'serif' }}>诗歌漫游系统</span>
          </div>
          <button
            onClick={handleSkip}
            className="text-sm text-amber-700/60 hover:text-amber-900 transition-colors"
          >
            跳过引导 →
          </button>
        </div>

        {/* 步骤指示器 */}
        <div className="flex items-center gap-1.5 mb-8">
          {GUIDE_STEPS.map((_, i) => (
            <div
              key={i}
              className={cn(
                'h-1.5 rounded-full transition-all duration-500',
                i === currentStep ? 'w-8 bg-amber-700' : i < currentStep ? 'w-4 bg-amber-500' : 'w-4 bg-amber-300/40',
              )}
            />
          ))}
        </div>

        {/* 高亮标签 */}
        {step?.highlight && (
          <div className="mb-6 animate-[fadeUp_0.5s_ease-out_both]">
            <span className="inline-flex items-center gap-2 bg-amber-800/10 text-amber-900 px-4 py-2 rounded-full text-sm font-bold" style={{ fontFamily: 'serif' }}>
              <Sparkles size={14} className="text-amber-700" />
              {step.highlight}
            </span>
          </div>
        )}

        {/* 机器人对话区 */}
        <div className="flex items-start gap-4 mb-10">
          <RobotAvatar speaking={showBubble} />
          <div className="flex flex-col gap-3 pt-1">
            <div className="text-xs font-bold text-amber-800">诗小智</div>
            <ChatBubble text={step?.robotText || ''} visible={showBubble} />
          </div>
        </div>

        {/* 功能展示卡片（步骤 3-5 时显示） */}
        {currentStep >= 3 && currentStep <= 5 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10 animate-[fadeUp_0.5s_ease-out_both]">
            <FeatureCard
              icon={Sparkles}
              title="AI 生成生平"
              desc="输入诗人名，AI 自动分析关键经历"
            />
            <FeatureCard
              icon={MapPin}
              title="地图标注"
              desc="在历史疆域图上标注人生足迹"
            />
            <FeatureCard
              icon={MessageCircle}
              title="穿越对话"
              desc="以诗人视角第一人称对话交流"
            />
          </div>
        )}

        {/* 操作按钮区 */}
        <div className="flex items-center gap-4 mt-auto pt-8">
          {step?.action ? (
            <button
              onClick={handleNext}
              className="bg-gradient-to-r from-amber-700 to-amber-900 hover:from-amber-600 hover:to-amber-800 text-amber-50 px-8 py-4 rounded-2xl font-bold text-lg shadow-xl shadow-amber-900/20 transition-all hover:scale-[1.02] flex items-center gap-3"
            >
              <span>{step.action}</span>
              <ArrowRight size={20} />
            </button>
          ) : (
            <button
              onClick={handleNext}
              className="bg-white/70 hover:bg-white/90 text-amber-900 px-8 py-4 rounded-2xl font-bold text-base shadow-md border border-amber-200/50 transition-all hover:scale-[1.02] flex items-center gap-3"
            >
              <span>继续</span>
              <ArrowRight size={18} />
            </button>
          )}
        </div>

        {/* 底部提示（已隐藏） */}
      </div>
    </div>
  )
}
