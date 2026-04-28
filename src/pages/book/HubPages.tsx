import React from 'react'
import { Bot, MessageCircle, Search, Trophy } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useBook } from '@/components/BookShell'
import type { RootState } from '@/store'

/**
 * 主页左页 — 人物插画区域（预留）
 */
export function HubLeft() {
  return (
    <div className="h-full flex flex-col items-center justify-center">
      {/* 人物插画占位 — 后期替换 */}
      <div className="w-36 h-36 md:w-44 md:h-44 rounded-full border-4 border-amber-200/60 bg-amber-50/40 flex items-center justify-center mb-4">
        <span className="text-6xl md:text-7xl" style={{ fontFamily: 'serif' }}>大唐</span>
      </div>
      <h1
        className="text-4xl md:text-5xl font-extrabold text-amber-900 tracking-widest mb-2"
        style={{ fontFamily: 'serif' }}
      >
        长安三万里
      </h1>
      <p className="text-amber-700/50 text-xs text-center max-w-xs">
        穿越千年时光，踏遍万里山河，与诗人同行
      </p>
    </div>
  )
}

/**
 * 主页右页 — 功能导航
 */
const NAV_ITEMS: Array<{
  icon: React.ElementType
  label: string
  desc: string
  target: 'select' | 'guide' | 'achieve' | ''
  color: string
  kind?: 'recent'
}> = [
  { icon: Search, label: '探索', desc: '输入诗人，AI 生成地图', target: 'select', color: 'from-emerald-400 to-teal-500' },
  { icon: MessageCircle, label: '最近进度', desc: '继续上次诗人对话', target: '', color: 'from-rose-400 to-pink-500', kind: 'recent' },
  { icon: Trophy, label: '成就', desc: '诗人图鉴成就墙', target: 'achieve', color: 'from-amber-400 to-orange-500' },
]

export function HubRight() {
  const { flipTo } = useBook()
  const { dynamicProfile, activePointId, activatedPointIds } = useSelector((s: RootState) => s.poetry)
  const recentPoint = dynamicProfile?.points.find((p) => p.id === activePointId) || dynamicProfile?.points[0] || null
  const progressPct = dynamicProfile?.points.length ? Math.round((activatedPointIds.length / dynamicProfile.points.length) * 100) : 0

  const handleClick = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.kind === 'recent') {
      flipTo(dynamicProfile ? 'map' : 'select')
      return
    }
    if (item.target) flipTo(item.target as any)
  }

  const getDesc = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.kind !== 'recent') return item.desc
    if (!dynamicProfile) return '暂无记录，先探索诗人'
    return `${dynamicProfile.poetName} · ${recentPoint?.place || '未开始'} · ${progressPct}%`
  }

  return (
    <div className="h-full flex flex-col">
      {/* 顶部标题 */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-lg font-bold text-amber-900" style={{ fontFamily: 'serif' }}>
          &nbsp;
        </span>
        <button
          onClick={() => flipTo('guide')}
          className="text-lg text-amber-600/50 hover:text-amber-800 flex items-center gap-1 transition-colors"
        >
          <Bot size={18} />
          重新引导
        </button>
      </div>

      {/* 功能网格 */}
      <div className="grid grid-cols-2 gap-4 flex-1 content-center">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.label}
            onClick={() => handleClick(item)}
            className="group min-h-[128px] flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl bg-white/45 hover:bg-white/75 border border-amber-200/30 hover:border-amber-200/60 transition-all hover:shadow-md"
          >
            <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${item.color} shadow-md flex items-center justify-center group-hover:scale-110 transition-transform`}>
              <item.icon size={28} className="text-white" />
            </div>
            <span className="text-base font-bold text-amber-900">{item.label}</span>
            <span className="text-sm text-amber-700/50 text-center leading-tight min-h-[32px] line-clamp-2">{getDesc(item)}</span>
          </button>
        ))}
      </div>

      {/* 底部 */}
      <div className="text-center pt-2">
        <p className="text-amber-600/30 text-sm" style={{ fontFamily: 'serif' }}>
          — 长安三万里 · 情境化古诗词教学 —
        </p>
      </div>
    </div>
  )
}
