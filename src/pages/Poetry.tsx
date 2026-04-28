import React from 'react'
import { ArrowRight, Compass } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function Poetry() {
  const navigate = useNavigate()

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="flex items-start justify-between gap-8">
        <div>
          <div className="inline-flex items-center gap-2 text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full text-sm font-bold">
            <Compass size={16} />
            诗歌环游
          </div>
          <h1 className="text-3xl font-extrabold text-gray-900 mt-4">以诗为舟，行走山河</h1>
          <p className="text-gray-600 mt-3 max-w-2xl">
            目前仅开放「诗人平生」子模块入口，后续将扩展诗歌地图、时间线与成就体系。
          </p>
        </div>
      </div>

      <div className="mt-10">
        <button
          onClick={() => navigate('/poetry/poet-life')}
          className="w-full md:w-auto group bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all px-7 py-5 flex items-center justify-between gap-6"
        >
          <div className="text-left">
            <div className="text-lg font-bold text-gray-900">诗人平生</div>
            <div className="text-sm text-gray-500 mt-1">选择诗人 → 打开生平地图 → 与时空中的诗人对话</div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
            <ArrowRight size={20} />
          </div>
        </button>
      </div>
    </div>
  )
}

