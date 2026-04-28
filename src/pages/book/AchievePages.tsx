import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Lock } from 'lucide-react'
import { useBook } from '@/components/BookShell'
import { getCharacterById } from '@/poetry/characters'

const TOTAL_SLOTS = 20
const FIRST_VISIT_KEY = 'achieve_first_visit'
const UNLOCKED_KEY = 'achieve_unlocked_poets'

export type UnlockedPoet = {
  id: string
  name: string
  avatar?: string
  dynasty?: string
}

type ZoomOverlayState = {
  name: string
  avatar: string
  left: number
  top: number
  size: number
}

const poetVideoAliases: Record<string, string> = {
  libai: 'libai',
  baijuyi: 'baijuyi',
  yuanzhen: 'yuanzhen',
}

// 默认解锁的诗人列表
const DEFAULT_UNLOCKED: UnlockedPoet[] = [
  { id: 'libai', name: '李白', dynasty: '唐' },
  { id: 'baijuyi', name: '白居易', dynasty: '唐' },
  { id: 'yuanzhen', name: '元稹', dynasty: '唐' },
]

function getUnlockedPoets(): UnlockedPoet[] {
  try {
    const saved: UnlockedPoet[] = JSON.parse(localStorage.getItem(UNLOCKED_KEY) || '[]')
    // 合并默认解锁（去重）
    const merged = [...DEFAULT_UNLOCKED]
    for (const p of saved) {
      if (!merged.some((m) => m.name === p.name)) merged.push(p)
    }
    return merged
  } catch { return DEFAULT_UNLOCKED }
}

// Known avatar file extensions in public/avatars
const AVATAR_EXTENSIONS: Record<string, string> = {
  libai: 'png',
  dufu: 'png',
  baijuyi: 'png',
  wangwei: 'png',
  yuanzhen: 'png',
  censhen: 'jpg',
  lihe: 'jpg',
  lisangyin: 'jpg',
  menghaoran: 'jpg',
  wangchangling: 'jpg',
  yuxuanji: 'jpg',
}

// Helper to get avatar path from poet id
function getAvatarPath(poetId: string, existingAvatar?: string): string {
  if (existingAvatar) return existingAvatar
  const extension = AVATAR_EXTENSIONS[poetId] || 'png'
  return `/avatars/${poetId}.${extension}`
}

async function resolvePoetAvatar(name: string, fallbackAvatar?: string, dynasty?: string) {
  try {
    const qs = new URLSearchParams({ poetName: name })
    if (dynasty) qs.set('dynasty', dynasty)
    const res = await fetch(`/api/poet/avatar?${qs.toString()}`).then((r) => r.json())
    // Check if we have an avatar in public/avatars based on poet ID
    const poetId = DEFAULT_UNLOCKED.find(p => p.name === name)?.id || '';
    const extension = poetId ? (AVATAR_EXTENSIONS[poetId] || 'png') : 'png';
    const pinyinAvatarPath = poetId ? `/avatars/${poetId}.${extension}` : '';
    // First try pinyin path, then API result, then fallback
    return pinyinAvatarPath || String(res?.data?.avatar || fallbackAvatar || '/avatars/libai.png')
  } catch {
    return fallbackAvatar || '/avatars/libai.png'
  }
}

/** 外部调用：解锁一位诗人 */
export async function unlockPoet(name: string, avatar?: string, dynasty?: string) {
  const list = getUnlockedPoets()
  if (list.some((p) => p.name === name)) return
  const resolvedAvatar = avatar || await resolvePoetAvatar(name, avatar, dynasty)
  list.push({ id: name.toLowerCase().replace(/\s+/g, '_'), name, avatar: resolvedAvatar, dynasty })
  localStorage.setItem(UNLOCKED_KEY, JSON.stringify(list))
  window.dispatchEvent(new CustomEvent('achieve:unlocked'))
}

/**
 * 成就墙 — 左页（头像网格）
 */
export function AchieveLeft() {
  const { flipTo } = useBook()
  const [showTip, setShowTip] = useState(false)
  const [showTransition, setShowTransition] = useState(false)
  const [transitionVideo, setTransitionVideo] = useState('')
  const [unlocked, setUnlocked] = useState<UnlockedPoet[]>(() => getUnlockedPoets())
  const libaiCharacter = getCharacterById('libai')

  useEffect(() => {
    if (!localStorage.getItem(FIRST_VISIT_KEY)) {
      setShowTip(true)
      localStorage.setItem(FIRST_VISIT_KEY, '1')
    }
  }, [])

  useEffect(() => {
    const syncUnlocked = () => setUnlocked(getUnlockedPoets())
    window.addEventListener('achieve:unlocked', syncUnlocked)
    return () => window.removeEventListener('achieve:unlocked', syncUnlocked)
  }, [])

  // 所有诗人列表
  const allPoets: UnlockedPoet[] = [
    { id: 'libai', name: '李白', dynasty: '唐' },
    { id: 'dufu', name: '杜甫', dynasty: '唐' },
    { id: 'baijuyi', name: '白居易', dynasty: '唐' },
    { id: 'censhen', name: '岑参', dynasty: '唐' },
    { id: 'lihe', name: '李贺', dynasty: '唐' },
    { id: 'lisangyin', name: '李商隐', dynasty: '唐' },
    { id: 'menghaoran', name: '孟浩然', dynasty: '唐' },
    { id: 'wangchangling', name: '王昌龄', dynasty: '唐' },
    { id: 'wangwei', name: '王维', dynasty: '唐' },
    { id: 'yuanzhen', name: '元稹', dynasty: '唐' },
    { id: 'yuxuanji', name: '鱼玄机', dynasty: '唐' },
  ]

  const slots = [
    // 已解锁的诗人排在前面
    ...allPoets.filter(poet => unlocked.some(u => u.id === poet.id)),
    // 未解锁的诗人排在后面（用null表示未解锁状态）
    ...allPoets.filter(poet => !unlocked.some(u => u.id === poet.id)).map(() => null)
  ]

  const enterPoetSpace = () => {
    flipTo('libaiSpace')
    setShowTransition(false)
    setTransitionVideo('')
  }

  const handlePoetEnter = async (poet: UnlockedPoet) => {
    localStorage.setItem('achievement_selected_poet', JSON.stringify(poet))

    const videoName = poetVideoAliases[poet.id]
    if (!videoName) {
      enterPoetSpace()
      return
    }

    const videoPath = `/videos/bg/${videoName}.mp4`
    try {
      const res = await fetch(videoPath, { method: 'HEAD' })
      if (!res.ok) {
        enterPoetSpace()
        return
      }
      setTransitionVideo(videoPath)
      setShowTransition(true)
    } catch {
      enterPoetSpace()
    }
  }

  return (
    <div className="h-full flex flex-col relative">
      {/* 首次提示弹窗 */}
      {showTip && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/20 backdrop-blur-sm rounded-xl">
          <div className="bg-white/90 rounded-2xl shadow-xl border border-amber-200/50 px-6 py-5 max-w-[280px] text-center">
            <div className="text-3xl mb-3">🏮</div>
            <p className="text-sm text-amber-900 leading-relaxed mb-1" style={{ fontFamily: 'serif' }}>
              踏遍诗人一生的山河足迹
            </p>
            <p className="text-sm text-amber-900 leading-relaxed mb-3" style={{ fontFamily: 'serif' }}>
              方可在此留下他的身影
            </p>
            <p className="text-[10px] text-amber-600/60 mb-4">
              点亮一位诗人的全部地点气泡，即可解锁其成就
            </p>
            <button
              onClick={() => setShowTip(false)}
              className="bg-gradient-to-r from-amber-700 to-amber-900 text-white px-5 py-2 rounded-xl text-xs font-bold hover:from-amber-600 hover:to-amber-800 transition-all"
            >
              我知道了
            </button>
          </div>
        </div>
      )}

      {/* 顶部 */}
      <div className="flex items-center justify-between mb-4 shrink-0">
        <button onClick={() => flipTo('hub')} className="text-amber-700/60 hover:text-amber-900 transition-colors">
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-base font-bold text-amber-900" style={{ fontFamily: 'serif' }}>成就墙</h2>
        <div className="text-[10px] text-amber-600/50">{unlocked.length}/{TOTAL_SLOTS}</div>
      </div>

      {/* 头像网格 */}
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-amber-300 scrollbar-track-amber-100 hover:scrollbar-thumb-amber-400">
        <div className="grid grid-cols-4 gap-3 py-2">
          {slots.map((poet, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5">
              {poet ? (
                <>
                  {/* 已解锁 */}
                  <button
                    onClick={() => handlePoetEnter(poet)}
                    className="w-14 h-14 rounded-full bg-gradient-to-br from-amber-100 to-amber-200 border-2 border-amber-300 flex items-center justify-center shadow-md overflow-hidden transition-transform duration-300 hover:scale-105 hover:shadow-lg"
                  >
                    <img
                      src={getAvatarPath(poet.id, poet.avatar)}
                      alt={poet.name}
                      className="w-full h-full rounded-full object-cover"
                      onError={(e) => {
                        // If image fails to load, show text initial instead
                        const target = e.target as HTMLImageElement
                        target.style.display = 'none'
                        const parent = target.parentElement
                        if (parent) {
                          const span = document.createElement('span')
                          span.className = 'text-lg font-bold text-amber-800'
                          span.style.fontFamily = 'serif'
                          span.textContent = poet.name.slice(0, 1)
                          parent.appendChild(span)
                        }
                      }}
                    />
                  </button>
                  <span className="text-[10px] font-bold text-amber-900">{poet.name}</span>
                </>
              ) : (
                <>
                  {/* 未解锁 — 灰色头像 */}
                  <div className="w-14 h-14 rounded-full bg-gray-200 border-2 border-gray-300/50 flex items-center justify-center relative">
                    {/* 灰色人像剪影 */}
                    <svg viewBox="0 0 40 40" className="w-9 h-9 text-gray-300">
                      <circle cx="20" cy="14" r="7" fill="currentColor" />
                      <ellipse cx="20" cy="34" rx="13" ry="10" fill="currentColor" />
                    </svg>
                    <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-gray-300 flex items-center justify-center">
                      <Lock size={8} className="text-gray-500" />
                    </div>
                  </div>
                  <span className="text-[10px] text-gray-400">待解锁</span>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {showTransition && (
        <div className="fixed inset-0 z-[90] overflow-hidden bg-black">
          <video
            src={transitionVideo}
            className="absolute inset-0 w-full h-full object-cover"
            autoPlay
            playsInline
            muted={false}
            onEnded={enterPoetSpace}
          />
          <button
            onClick={enterPoetSpace}
            className="absolute top-6 right-6 z-10 rounded-full border border-white/25 bg-black/35 px-5 py-2 text-sm font-bold text-white shadow-lg backdrop-blur-md transition-colors hover:bg-white/20"
          >
            跳过
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * 成就墙 — 右页（说明 / 统计）
 */
export function AchieveRight() {
  const featuredPoet = getUnlockedPoets()[0] || { name: '李白', avatar: '/poets/libai.jpg' }

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
        <h2 className="text-[38px] font-bold text-amber-900 mb-14" style={{ fontFamily: 'serif' }}>
          成就墙
        </h2>


        <div className="mt-8 text-xs leading-6 text-amber-700/70 max-w-[240px]">
          <p>一屏一世界，一页一故人。点击头像，步入诗仙的旷世梦境。</p>
          <p className="mt-4">每一位被点亮的诗人，都是你走过的一段山河岁月。</p>
        </div>
      </div>

      <div className="text-center pt-2 mt-auto">
        <p className="text-amber-600/30 text-[10px]" style={{ fontFamily: 'serif' }}>
          — 长安三万里 · 情境化古诗词教学 —
        </p>
      </div>
    </div>
  )
}
