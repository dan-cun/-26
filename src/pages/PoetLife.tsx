import React from 'react'
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function PoetLife() {
  const navigate = useNavigate()

  return (
    <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/poetry')}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft size={18} />
          返回
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-8 md:p-10">
          <div className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full text-sm font-bold">
            <Sparkles size={16} />
            诗人平生
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mt-4">输入一位诗人，走进他的山河</h1>
          <p className="text-gray-600 mt-3 max-w-2xl">
            输入任意中国古代诗人，AI 自动分析其生平经历，生成地图与对话。
          </p>

          <div className="mt-8">
            <button
              onClick={() => navigate('/poetry/poet-life/select')}
              className="group inline-flex items-center gap-3 bg-emerald-600 hover:bg-emerald-700 text-white px-7 py-4 rounded-2xl font-bold transition-colors"
            >
              输入诗人姓名
              <ArrowRight size={18} className="group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

