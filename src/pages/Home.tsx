import React from 'react'
import { ArrowRight, Sparkles, Upload, Video } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function Home() {
  const navigate = useNavigate();

  return (
    <div className="max-w-5xl mx-auto py-12 px-4">
      <div className="text-center mb-16 space-y-4">
        <div className="animate-[fadeUp_.55s_ease-out_both]">
          <h1 className="text-4xl lg:text-5xl font-extrabold text-gray-900 tracking-tight">
            AI 智能教学辅助平台
          </h1>
          <p className="text-xl text-gray-500 max-w-2xl mx-auto mt-4">
            利用先进的 AI 技术，为您提供深度学习辅助、术语解析与实验支持。
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8">
        {/* 辅助学习模块入口 */}
        <div
          onClick={() => navigate('/upload')}
          className="group relative bg-white rounded-3xl p-8 lg:p-12 shadow-xl shadow-blue-100/50 border border-blue-50 cursor-pointer hover:shadow-2xl hover:shadow-blue-200/50 transition-all duration-500 overflow-hidden animate-[fadeUp_.55s_ease-out_both] [animation-delay:120ms]"
        >
          {/* Background Decorative Element */}
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-blue-50 rounded-full opacity-50 group-hover:scale-110 transition-transform duration-700" />
          
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-6 flex-1">
              <div className="inline-flex items-center space-x-2 bg-blue-100 text-[#3A7BFF] px-4 py-1.5 rounded-full text-sm font-bold uppercase tracking-wider">
                <Sparkles size={16} />
                <span>核心功能</span>
              </div>
              
              <div className="space-y-3">
                <h2 className="text-3xl font-bold text-gray-900">辅助学习模块</h2>
                <p className="text-lg text-gray-600 leading-relaxed max-w-xl">
                  支持 PDF、EPUB、MOBI 格式教材上传。AI 自动提取专业术语，为您生成即时、深度的知识解析，让阅读不再有盲点。
                </p>
              </div>

              <div className="flex flex-wrap gap-4 pt-2">
                {['术语提取', '智能解释', '秒传校验', '异步解析'].map((tag) => (
                  <span key={tag} className="bg-gray-50 text-gray-500 px-3 py-1 rounded-lg text-sm font-medium">
                    {tag}
                  </span>
                ))}
              </div>

              <button className="flex items-center space-x-2 bg-[#3A7BFF] hover:bg-[#2F6CE5] text-white px-8 py-4 rounded-2xl font-bold text-lg transition-all shadow-lg shadow-blue-200 group-hover:translate-x-1">
                <span>立即进入学习</span>
                <ArrowRight size={20} />
              </button>
            </div>

            <div className="lg:w-1/3 flex justify-center lg:justify-end">
              <div className="w-48 h-48 lg:w-64 lg:h-64 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-3xl rotate-3 shadow-2xl flex items-center justify-center group-hover:rotate-6 transition-transform duration-500">
                <Upload size={80} className="text-white opacity-90" />
              </div>
            </div>
          </div>
        </div>

        {/* 微课助手入口 */}
        <div
          onClick={() => navigate('/microcourse')}
          className="group relative bg-white rounded-3xl p-8 lg:p-12 shadow-xl shadow-emerald-100/40 border border-emerald-50 cursor-pointer hover:shadow-2xl hover:shadow-emerald-200/40 transition-all duration-500 overflow-hidden animate-[fadeUp_.55s_ease-out_both] [animation-delay:180ms]"
        >
          <div className="absolute -left-16 -bottom-16 w-72 h-72 bg-emerald-50 rounded-full opacity-60 group-hover:scale-110 transition-transform duration-700" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-6 flex-1">
              <div className="inline-flex items-center space-x-2 bg-emerald-100 text-emerald-700 px-4 py-1.5 rounded-full text-sm font-bold uppercase tracking-wider">
                <Sparkles size={16} />
                <span>微课</span>
              </div>
              <div className="space-y-3">
                <h2 className="text-3xl font-bold text-gray-900">微课助手</h2>
                <p className="text-lg text-gray-600 leading-relaxed max-w-xl">
                  上传教学视频，AI 自动提取教师语音并转写成文本，分析知识逻辑结构，生成清晰的知识逻辑图。
                </p>
              </div>
              <div className="flex flex-wrap gap-4 pt-2">
                {['视频上传', '语音转写', '逻辑分析', '知识图谱'].map((tag) => (
                  <span key={tag} className="bg-gray-50 text-gray-500 px-3 py-1 rounded-lg text-sm font-medium">
                    {tag}
                  </span>
                ))}
              </div>
              <button className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-4 rounded-2xl font-bold text-lg transition-all shadow-lg shadow-emerald-200 group-hover:translate-x-1">
                <span>生成知识逻辑图</span>
                <ArrowRight size={20} />
              </button>
            </div>
            <div className="lg:w-1/3 flex justify-center lg:justify-end">
              <div className="w-48 h-48 lg:w-64 lg:h-64 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-3xl -rotate-2 shadow-2xl flex items-center justify-center group-hover:-rotate-6 transition-transform duration-500">
                <Video size={78} className="text-white opacity-90" />
              </div>
            </div>
          </div>
        </div>

        {/* 其他模块预留 (简约版) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div 
            onClick={() => navigate('/experiments')}
            className="bg-gray-50/50 border border-gray-100 rounded-2xl p-6 flex items-center justify-between group cursor-pointer hover:bg-white hover:shadow-md transition-all"
          >
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-xl flex items-center justify-center font-bold">
                实
              </div>
              <div>
                <h3 className="font-bold text-gray-900">实验模块</h3>
                <p className="text-sm text-gray-500 text-nowrap">模拟实验环境与报告提交</p>
              </div>
            </div>
            <ArrowRight size={18} className="text-gray-300 group-hover:text-purple-500 transition-colors" />
          </div>

          <div 
            onClick={() => navigate('/poetry')}
            className="bg-gray-50/50 border border-gray-100 rounded-2xl p-6 flex items-center justify-between group cursor-pointer hover:bg-white hover:shadow-md transition-all"
          >
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center font-bold">
                诗
              </div>
              <div>
                <h3 className="font-bold text-gray-900">诗歌环游</h3>
                <p className="text-sm text-gray-500 text-nowrap">探索诗词中的地理与历史</p>
              </div>
            </div>
            <ArrowRight size={18} className="text-gray-300 group-hover:text-orange-500 transition-colors" />
          </div>
        </div>
      </div>
    </div>
  );
}
