import React from 'react';
import { Beaker, ClipboardCheck, ArrowRight } from 'lucide-react';

export default function Experiments() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 py-8">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">实验模块</h1>
        <p className="text-gray-500">模拟实验环境与在线实验报告提交</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Experiment List Placeholder */}
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center text-center space-y-4 hover:shadow-md transition-shadow">
          <div className="w-16 h-16 bg-purple-50 text-purple-500 rounded-full flex items-center justify-center">
            <Beaker size={32} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">实验列表</h2>
            <p className="text-sm text-gray-400 mt-2">查看当前课程关联的所有模拟实验</p>
          </div>
          <button className="mt-4 px-6 py-2 bg-gray-100 text-gray-400 rounded-full font-medium cursor-not-allowed flex items-center space-x-2">
            <span>即将开放</span>
            <ArrowRight size={16} />
          </button>
        </div>

        {/* Experiment Report Placeholder */}
        <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center text-center space-y-4 hover:shadow-md transition-shadow">
          <div className="w-16 h-16 bg-green-50 text-green-500 rounded-full flex items-center justify-center">
            <ClipboardCheck size={32} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">实验报告</h2>
            <p className="text-sm text-gray-400 mt-2">提交并管理你的在线实验报告</p>
          </div>
          <button className="mt-4 px-6 py-2 bg-gray-100 text-gray-400 rounded-full font-medium cursor-not-allowed flex items-center space-x-2">
            <span>即将开放</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
