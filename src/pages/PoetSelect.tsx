import React, { useState } from 'react'
import { ArrowLeft, CheckCircle2, Loader2, Search, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import type { AppDispatch, RootState } from '@/store'
import { generatePoetProfile, analyzeMapByUrl, poetryActions } from '@/store/poetrySlice'
import type { PoetProfile } from '@/store/poetrySlice'
import { findDynastyMap } from '@/poetry/dynastyMaps'
import { cn } from '@/lib/utils'

export default function PoetSelect() {
  const navigate = useNavigate()
  const dispatch = useDispatch<AppDispatch>()
  const { generatingProfile, generateProfileError } = useSelector((s: RootState) => s.poetry)

  const [poetName, setPoetName] = useState('')

  const handleSubmit = async () => {
    const name = poetName.trim()
    if (!name) return

    if (name === '李白') {
      navigate('/poetry/poet-life/libai')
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
        if (points.length === 0) {
          throw new Error('检测到年龄字段缺失或未知，已过滤全部无效记录，请重试')
        }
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
        dispatch(poetryActions.setMapImage(profile.mapImage))
        dispatch(poetryActions.setMapBounds(mapEntry.bounds))
        // AI 视觉分析地图图片，获取精确地理边界（后台异步执行）
        dispatch(analyzeMapByUrl(profile.mapImage))
        if (periods.length > 0) {
          dispatch(poetryActions.setSelectedPeriod(periods[0].id))
        }
        navigate('/poetry/poet-life/map')
      } catch (e) {
        dispatch(poetryActions.setDynamicProfile(null))
        alert(e instanceof Error ? e.message : '数据解析失败，请重试')
      }
    }
  }

  return (
    <div className="fixed inset-0 overflow-y-auto">
      <img src="/backgrounds/book-bg.jpg" alt="" className="fixed inset-0 w-full h-full object-cover -z-10" draggable={false} />
    <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/poetry/poet-life')}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft size={18} />
          返回
        </button>
      </div>

      <div>
        <h1 className="text-3xl font-extrabold text-gray-900">输入诗人姓名</h1>
        <p className="text-gray-600 mt-2">输入唐宋时期中国古代诗人，AI 自动分析其生平经历，生成地图与对话。</p>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-8 space-y-6">
        <div className="flex items-end gap-4">
          <div className="flex-1">
            <label className="block text-sm font-semibold text-gray-700 mb-2">诗人姓名</label>
            <input
              type="text"
              value={poetName}
              onChange={(e) => setPoetName(e.target.value.slice(0, 10))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !generatingProfile) handleSubmit()
              }}
              placeholder="例如：苏轼、杜甫、辛弃疾、陆游…"
              className="w-full px-5 py-3.5 rounded-2xl border border-gray-200 text-lg outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all"
              disabled={generatingProfile}
            />
          </div>
          <button
            onClick={handleSubmit}
            disabled={!poetName.trim() || generatingProfile}
            className={cn(
              'h-[54px] px-7 rounded-2xl font-bold text-base inline-flex items-center gap-2 transition-colors',
              !poetName.trim() || generatingProfile
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white',
            )}
          >
            {generatingProfile ? (
              <span key="loading" className="inline-flex items-center gap-2">
                <Loader2 size={18} className="animate-spin" />
                <span>AI 分析中…</span>
              </span>
            ) : (
              <span key="idle" className="inline-flex items-center gap-2">
                <Search size={18} />
                <span>开始探索</span>
              </span>
            )}
          </button>
        </div>

        {generatingProfile && (
          <div className="flex items-center gap-3 text-sm text-emerald-700 bg-emerald-50 px-5 py-3 rounded-xl">
            <Sparkles size={16} className="animate-pulse" />
            正在通过 AI 分析「{poetName}」的生平经历、关键地点与人生阶段，请稍候…
          </div>
        )}

        {generateProfileError && (
          <div className="text-sm text-red-600 bg-red-50 px-5 py-3 rounded-xl">
            生成失败：{generateProfileError}
          </div>
        )}
      </div>

      <div className="border-t border-gray-100 pt-6">
        <div className="text-sm font-semibold text-gray-500 mb-4">快速进入</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            onClick={() => navigate('/poetry/poet-life/libai')}
            className="text-left bg-white rounded-2xl border border-emerald-100 shadow-sm hover:shadow-md transition-all p-6 group"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs font-bold text-emerald-700 bg-emerald-50 inline-flex px-2.5 py-1 rounded-full">内置模板</div>
                <div className="text-xl font-extrabold text-gray-900 mt-2">李白</div>
                <div className="text-sm text-gray-500 mt-1">青莲居士 · 预置完整生平数据</div>
              </div>
              <CheckCircle2 className="text-emerald-600" size={20} />
            </div>
          </button>
        </div>
      </div>
    </div>
    </div>
  )
}
