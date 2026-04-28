import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Map, MessageCircle, Search, Sparkles, Trophy, User } from 'lucide-react'

/**
 * 诗歌漫游主页（书本背景 + 上人下功能布局）
 * - 背景为打开的书本图片
 * - 上方：人物插画区域（预留，后期补充）
 * - 下方：功能图标导航栏，位于书页底部
 */

const NAV_ITEMS = [
  { icon: Search, label: '探索', desc: '自由探索', path: '/poetry/poet-life/select', color: 'from-emerald-400 to-teal-500' },
  { icon: MessageCircle, label: '对话', desc: '穿越对话', path: '/poetry/poet-life/libai', color: 'from-sky-400 to-blue-500' },
  { icon: Map, label: '漫游', desc: '诗歌地图', path: '/poetry/poet-life/libai', color: 'from-violet-400 to-indigo-500' },
  { icon: Trophy, label: '成就', desc: '成就墙', path: '/achievement-wall', color: 'from-amber-400 to-orange-500' },
  { icon: User, label: '诗人', desc: '李白模板', path: '/poetry/poet-life/libai', color: 'from-rose-400 to-pink-500' },
]

export default function PoetryHub() {
  const navigate = useNavigate()
  const guideDone = localStorage.getItem('poetry_guide_done') === '1'

  return (
    <div className="fixed inset-0 z-40 overflow-hidden select-none">
      {/* 书本背景图 */}
      <img
        src="/backgrounds/book-bg.jpg"
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        draggable={false}
      />

      {/* 书页内容区域 — 对齐背景图中的书页范围 */}
      <div
        className="absolute flex flex-col"
        style={{
          left: '13%',
          right: '13%',
          top: '6%',
          bottom: '6%',
        }}
      >
        {/* ===== 顶部栏 ===== */}
        <div className="flex items-center justify-between px-[5%] pt-[3%] pb-2">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-amber-700" />
            <span className="font-bold text-amber-900 text-sm" style={{ fontFamily: 'serif' }}>
              诗歌漫游
            </span>
          </div>
          <button
            onClick={() => navigate('/guide')}
            className="text-xs text-amber-700/50 hover:text-amber-900 transition-colors flex items-center gap-1"
          >
            <Bot size={13} />
            重新引导
          </button>
        </div>

        {/* ===== 人物插画区域（占据书页上方大部分空间） ===== */}
        <div className="flex-1 relative flex flex-col items-center justify-center px-[5%]">
          {/* 人物插画占位 — 后期替换为实际图片 */}
          <div className="flex flex-col items-center gap-4">
            {/* 占位圆形头像区 */}
            <div className="w-28 h-28 md:w-36 md:h-36 rounded-full border-4 border-amber-200/60 bg-amber-50/40 flex items-center justify-center">
              <span className="text-3xl md:text-4xl font-extrabold tracking-wider" style={{ fontFamily: 'serif' }}>长安</span>
            </div>
            <h1
              className="text-2xl md:text-3xl font-extrabold text-amber-900 tracking-widest"
              style={{ fontFamily: 'serif' }}
            >
              长安三万里
            </h1>
            <p className="text-amber-700/60 text-xs md:text-sm max-w-md text-center">
              穿越千年时光，与唐宋诗人诗歌
            </p>
          </div>
        </div>

        {/* ===== 底部功能导航栏 — 书页下边缘 ===== */}
        <div className="px-[5%] pb-[3%]">
          {/* 装饰分隔线 */}
          <div className="flex items-center gap-3 max-w-sm mx-auto mb-4">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent to-amber-300/50" />
            <Sparkles size={12} className="text-amber-400/60" />
            <div className="flex-1 h-px bg-gradient-to-l from-transparent to-amber-300/50" />
          </div>

          {/* 图标导航 — 左右书页均匀分布 */}
          <div className="flex items-start justify-between">
            {/* 左页按钮 */}
            <div className="flex items-center justify-evenly flex-1 gap-2 md:gap-4">
              {NAV_ITEMS.slice(0, 3).map((item) => (
                <button
                  key={item.label}
                  onClick={() => item.path && navigate(item.path)}
                  className="group flex flex-col items-center gap-1.5 transition-transform hover:scale-110"
                >
                  <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br ${item.color} shadow-lg flex items-center justify-center group-hover:shadow-xl transition-shadow`}>
                    <item.icon size={22} className="text-white" />
                  </div>
                  <span className="text-[11px] md:text-xs font-bold text-amber-900/80">{item.label}</span>
                </button>
              ))}
            </div>
            {/* 书脊间隔 */}
            <div className="w-[6%] shrink-0" />
            {/* 右页按钮 */}
            <div className="flex items-center justify-evenly flex-1 gap-2 md:gap-4">
              {NAV_ITEMS.slice(3).map((item) => (
                <button
                  key={item.label}
                  onClick={() => item.path && navigate(item.path)}
                  className="group flex flex-col items-center gap-1.5 transition-transform hover:scale-110"
                >
                  <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br ${item.color} shadow-lg flex items-center justify-center group-hover:shadow-xl transition-shadow`}>
                    <item.icon size={22} className="text-white" />
                  </div>
                  <span className="text-[11px] md:text-xs font-bold text-amber-900/80">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 底部装饰文字 */}
          <div className="text-center mt-3">
            <p className="text-amber-600/30 text-[10px]" style={{ fontFamily: 'serif' }}>
              — AI 赋能 · 情境化古诗词教学 —
            </p>
          </div>
        </div>
      </div>

      {/* 小助手浮动按钮 */}
      {!guideDone && (
        <button
          onClick={() => navigate('/guide')}
          className="fixed bottom-8 right-8 bg-gradient-to-br from-violet-500 to-indigo-600 text-white w-14 h-14 rounded-2xl shadow-xl shadow-violet-300/50 flex items-center justify-center hover:scale-110 transition-transform animate-[floatY_3s_ease-in-out_infinite] z-50"
        >
          <Bot size={28} />
        </button>
      )}
    </div>
  )
}
