import React, { useState } from 'react'
import { ArrowLeft, Loader2, Search, Sparkles } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import type { AppDispatch, RootState } from '@/store'
import { generatePoetProfile, analyzeMapByUrl, poetryActions } from '@/store/poetrySlice'
import type { PoetProfile } from '@/store/poetrySlice'
import { findDynastyMap } from '@/poetry/dynastyMaps'
import { useBook } from '@/components/BookShell'
import { cn } from '@/lib/utils'

/**
 * 诗人选择 — 左页（说明 + 快捷入口）
 */
export function SelectLeft() {
  const { flipTo } = useBook()

  return (
    <div className="h-full flex flex-col">
      <button
        onClick={() => flipTo('hub')}
        className="inline-flex items-center gap-1.5 text-xs text-amber-700/60 hover:text-amber-900 mb-6 self-start transition-colors"
      >
        <ArrowLeft size={14} />
        返回主页
      </button>

      <div className="flex-1 flex flex-col justify-center">
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles size={14} className="text-amber-600" />
            <span className="text-xs font-bold text-amber-700">AI 驱动</span>
          </div>
          <h2 className="text-xl font-extrabold text-amber-900 mb-2" style={{ fontFamily: 'serif' }}>
            选择诗人
          </h2>
          <p className="text-xs text-amber-700/60 leading-relaxed">
            输入唐时期的诗人姓名，AI 将自动分析其生平经历，生成历史地图上的关键地点与人生阶段。
          </p>
        </div>

        <div className="text-[11px] text-amber-700/45 leading-relaxed">
          请在右侧输入诗人姓名开始探索。
        </div>
      </div>
    </div>
  )
}

/**
 * 诗人选择 — 右页（搜索输入）
 */
export function SelectRight() {
  const { flipTo } = useBook()
  const dispatch = useDispatch<AppDispatch>()
  const { generatingProfile, generateProfileError } = useSelector((s: RootState) => s.poetry)
  const [poetName, setPoetName] = useState('')
  const [localError, setLocalError] = useState('')

  const handleSubmit = async () => {
    const name = poetName.trim()
    if (!name) return
    setLocalError('')

    if (name === '李白') {
      flipTo('libai')
      return
    }

    const result = await dispatch(generatePoetProfile(name))
    if (generatePoetProfile.fulfilled.match(result)) {
      try {
        const raw = result.payload
        const dynastyMap = findDynastyMap(raw.dynasty || '')
        const mapEntry = dynastyMap || { imagePath: '/maps/tang.jpg', bounds: { lonMin: 73, lonMax: 135, latMin: 18, latMax: 54, description: '中国全境' } }
        const periods = Array.isArray(raw.periods) ? raw.periods : []
        const birthYear = Number(raw.birthYear)
        const points = (Array.isArray(raw.points) ? raw.points : [])
          .map((point) => {
            const ageField = (point as { age?: unknown })?.age
            const ageText = typeof ageField === 'string' ? ageField.trim() : ''
            const ageFromField =
              typeof ageField === 'number'
                ? ageField
                : ageText && !/^(未知|unknown|null|none|na|n\/a|-|--|未填写|缺失)$/i.test(ageText)
                  ? Number(ageText)
                  : NaN
            const derivedAge = Number.isFinite(birthYear) ? Number(point.adYear) - birthYear : NaN
            const age = Number.isFinite(ageFromField) ? ageFromField : derivedAge
            if (!Number.isFinite(age) || age < 0 || age > 120) return null
            return { ...point, age: Math.round(age) }
          })
          .filter((point): point is NonNullable<typeof point> => point !== null)
        if ((raw.dynasty || '').trim() !== '唐' || points.length === 0) throw new Error('不是唐朝诗人哦，重新尝试')
        const profile: PoetProfile = {
          poetId: raw.poetId || name,
          poetName: raw.poetName || name,
          dynasty: raw.dynasty || '唐',
          birthYear: raw.birthYear || 700,
          mapImage: mapEntry.imagePath,
          periods,
          points,
        }
        dispatch(poetryActions.setDynamicProfile(profile))
        dispatch(poetryActions.setPoetId(profile.poetId))
        dispatch(poetryActions.setActivePoint(null))
        dispatch(poetryActions.setMapImage(profile.mapImage))
        dispatch(poetryActions.setMapBounds(mapEntry.bounds))
        dispatch(analyzeMapByUrl(profile.mapImage))
        if (periods.length > 0) dispatch(poetryActions.setSelectedPeriod(periods[0].id))
        flipTo('map')
      } catch (e) {
        dispatch(poetryActions.setDynamicProfile(null))
        setLocalError(e instanceof Error ? e.message : '不是唐朝诗人哦，重新尝试')
      }
    } else if (generatePoetProfile.rejected.match(result)) {
      setLocalError('不是唐朝诗人哦，重新尝试')
    }
  }

  return (
    <div className="h-full flex flex-col justify-center">
      <h2 className="text-lg font-extrabold text-amber-900 mb-4" style={{ fontFamily: 'serif' }}>
        输入诗人姓名
      </h2>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-amber-800/70 mb-1.5">诗人姓名</label>
          <input
            type="text"
            value={poetName}
            onChange={(e) => setPoetName(e.target.value.slice(0, 10))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !generatingProfile) handleSubmit() }}
            placeholder="例如：王维、白居易、杜甫…"
            className="w-full px-4 py-3 rounded-xl border border-amber-200/60 bg-white/60 text-sm outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition-all"
            disabled={generatingProfile}
          />
        </div>

        <button
          onClick={handleSubmit}
          disabled={!poetName.trim() || generatingProfile}
          className={cn(
            'w-full py-3 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors',
            !poetName.trim() || generatingProfile
              ? 'bg-amber-100 text-amber-400 cursor-not-allowed'
              : 'bg-gradient-to-r from-amber-700 to-amber-900 text-white hover:from-amber-600 hover:to-amber-800',
          )}
        >
          {generatingProfile ? (
            <><Loader2 size={16} className="animate-spin" /> AI 分析中…</>
          ) : (
            <><Search size={16} /> 开始探索</>
          )}
        </button>

        {generatingProfile && (
          <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50/60 px-3 py-2 rounded-lg">
            <Sparkles size={14} className="animate-pulse" />
            正在分析「{poetName}」的生平经历…
          </div>
        )}

        {(generateProfileError || localError) && (
          <div className="text-xs text-red-600 bg-red-50/60 px-3 py-2 rounded-lg">
            {localError || generateProfileError}
          </div>
        )}
      </div>
    </div>
  )
}
