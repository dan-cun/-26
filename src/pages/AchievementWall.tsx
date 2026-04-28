import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Sparkles, X } from 'lucide-react'

/**
 * 成就墙页面
 * - 书本背景
 * - 首次打开弹出文艺提示
 * - 20 个灰色头像占位，解锁后替换为诗人信息
 */

type UnlockedPoet = {
  name: string
  avatar: string // 后期替换为真实头像路径
}

const TOTAL_SLOTS = 20

function getUnlockedPoets(): UnlockedPoet[] {
  try {
    const raw = localStorage.getItem('achievement_unlocked_poets')
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function hasSeenWelcome(): boolean {
  return localStorage.getItem('achievement_wall_welcomed') === '1'
}

export default function AchievementWall() {
  const navigate = useNavigate()
  const [showWelcome, setShowWelcome] = useState(false)
  const [unlockedPoets] = useState<UnlockedPoet[]>(() => getUnlockedPoets())

  useEffect(() => {
    if (!hasSeenWelcome()) {
      setShowWelcome(true)
    }
  }, [])

  const dismissWelcome = () => {
    setShowWelcome(false)
    localStorage.setItem('achievement_wall_welcomed', '1')
  }

  const slots = Array.from({ length: TOTAL_SLOTS }, (_, i) => {
    if (i < unlockedPoets.length) {
      return { unlocked: true as const, poet: unlockedPoets[i] }
    }
    return { unlocked: false as const }
  })

  return (
    <div className="fixed inset-0 z-50 overflow-hidden select-none">
      {/* 书本背景图 */}
      <img
        src="/backgrounds/book-bg.jpg"
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        draggable={false}
      />

      {/* 内容区域 */}
      <div
        className="absolute flex flex-col overflow-y-auto"
        style={{
          left: '13%',
          right: '13%',
          top: '6%',
          bottom: '6%',
          padding: '3% 5%',
        }}
      >
        {/* 顶部栏 */}
        <div className="flex items-center justify-between mb-6 shrink-0">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-amber-800/70 hover:text-amber-900 text-sm transition-colors"
          >
            <ArrowLeft size={16} />
            返回
          </button>
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-amber-700" />
            <span className="font-bold text-amber-900" style={{ fontFamily: 'serif' }}>
              成就墙
            </span>
          </div>
          <div className="w-14" />
        </div>

        {/* 装饰标题 */}
        <div className="text-center mb-8 shrink-0">
          <h1
            className="text-xl md:text-2xl font-extrabold text-amber-900 tracking-wider mb-2"
            style={{ fontFamily: 'serif' }}
          >
            群贤毕至
          </h1>
          <p className="text-amber-700/50 text-xs">
            — 点亮诗人足迹，解锁千古风华 —
          </p>
        </div>

        {/* 头像网格 — 左右分页 */}
        <div className="flex flex-1 min-h-0">
          {/* 左页 */}
          <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-x-4 gap-y-6 content-start px-2">
            {slots.slice(0, 10).map((slot, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                {slot.unlocked ? (
                  <>
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-amber-100 border-2 border-amber-300 flex items-center justify-center shadow-md overflow-hidden">
                      {slot.poet.avatar ? (
                        <img src={slot.poet.avatar} alt={slot.poet.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-lg font-bold text-amber-800" style={{ fontFamily: 'serif' }}>
                          {slot.poet.name.slice(0, 1)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-amber-900" style={{ fontFamily: 'serif' }}>
                      {slot.poet.name}
                    </span>
                  </>
                ) : (
                  <>
                    {/* 灰色头像占位 */}
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-gray-200 border-2 border-gray-300/50 flex items-center justify-center shadow-inner">
                      <svg viewBox="0 0 64 64" className="w-10 h-10 md:w-11 md:h-11 text-gray-400">
                        <circle cx="32" cy="22" r="10" fill="currentColor" />
                        <path d="M12 56 c0-14 10-20 20-20 s20 6 20 20" fill="currentColor" />
                      </svg>
                    </div>
                    <span className="text-xs text-gray-400">待解锁</span>
                  </>
                )}
              </div>
            ))}
          </div>

          {/* 书脊间隔 */}
          <div className="w-[6%] shrink-0" />

          {/* 右页 */}
          <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-x-4 gap-y-6 content-start px-2">
            {slots.slice(10, 20).map((slot, i) => (
              <div key={i + 10} className="flex flex-col items-center gap-2">
                {slot.unlocked ? (
                  <>
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-amber-100 border-2 border-amber-300 flex items-center justify-center shadow-md overflow-hidden">
                      {slot.poet.avatar ? (
                        <img src={slot.poet.avatar} alt={slot.poet.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-lg font-bold text-amber-800" style={{ fontFamily: 'serif' }}>
                          {slot.poet.name.slice(0, 1)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-amber-900" style={{ fontFamily: 'serif' }}>
                      {slot.poet.name}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-gray-200 border-2 border-gray-300/50 flex items-center justify-center shadow-inner">
                      <svg viewBox="0 0 64 64" className="w-10 h-10 md:w-11 md:h-11 text-gray-400">
                        <circle cx="32" cy="22" r="10" fill="currentColor" />
                        <path d="M12 56 c0-14 10-20 20-20 s20 6 20 20" fill="currentColor" />
                      </svg>
                    </div>
                    <span className="text-xs text-gray-400">待解锁</span>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ===== 首次访问欢迎弹窗 ===== */}
      {showWelcome && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div
            className="relative bg-amber-50/95 backdrop-blur rounded-3xl shadow-2xl border border-amber-200/60 max-w-md w-[90%] px-8 py-10 text-center"
          >
            <button
              onClick={dismissWelcome}
              className="absolute top-4 right-4 text-amber-400 hover:text-amber-700 transition-colors"
            >
              <X size={18} />
            </button>

            <Sparkles size={28} className="text-amber-600 mx-auto mb-4" />

            <h2
              className="text-lg md:text-xl font-extrabold text-amber-900 mb-4 leading-relaxed"
              style={{ fontFamily: 'serif' }}
            >
              此间群贤，待君一一唤醒
            </h2>

            <p className="text-sm text-amber-800/70 leading-relaxed mb-6" style={{ fontFamily: 'serif' }}>
              每一位诗人的足迹，皆是一段千古风华。<br />
              当你踏遍一位诗人的山河故地，<br />
              点亮其所有漫游气泡之时，<br />
              他便会从历史的烟尘中走出，<br />
              于此墙上留下自己的身影。
            </p>

            <button
              onClick={dismissWelcome}
              className="bg-gradient-to-r from-amber-700 to-amber-900 text-amber-50 px-8 py-3 rounded-2xl font-bold text-sm shadow-lg shadow-amber-900/20 hover:from-amber-600 hover:to-amber-800 transition-all"
            >
              我已知晓
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
