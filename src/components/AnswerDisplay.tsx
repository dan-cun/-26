import React, { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

function extractAnswerText(answer: unknown): string {
  if (!answer) return ''
  if (typeof answer === 'string') return answer
  if (typeof answer !== 'object') return String(answer)
  const obj = answer as Record<string, unknown>
  if (typeof obj.answer === 'string') return obj.answer
  if (Array.isArray(obj.answers)) return obj.answers.join('、')
  return JSON.stringify(answer, null, 2)
}

export function formatAnswerText(text: string): string {
  let s = text
  // 在"解释："、"说明："、"分析："等关键词前换行
  s = s.replace(/\s*(解释[：:]|说明[：:]|分析[：:]|注意[：:]|步骤[：:])/g, '\n$1')
  // 在编号列表项前换行：1. 2. 3. 或 (1) (2) 或 ① ② 等
  s = s.replace(/(?<=[；;。.\n])\s*(\d+[.、）)])/g, '\n$1')
  s = s.replace(/(?<=[；;。.\n])\s*([①②③④⑤⑥⑦⑧⑨⑩])/g, '\n$1')
  // 在分号结尾后如果紧跟下一条也换行
  s = s.replace(/([；;])\s*(?=\d+[.、）)])/g, '$1\n')
  // 清理多余空行
  s = s.replace(/\n{3,}/g, '\n\n')
  return s.trim()
}

function isCodeBlock(text: string): boolean {
  const codeIndicators = [
    /^(import |from |def |class |if __name__|#!)/m,
    /^(const |let |var |function |export |import )/m,
    /^(public |private |void |int |string )/m,
    /\{[\s\S]*\}/,
    /^\s{2,}(return|print|console\.log|for |while )/m,
  ]
  const hasNewlines = (text.match(/\n/g) || []).length >= 2
  const hasIndent = /\n\s{2,}\S/.test(text)
  return hasNewlines && (hasIndent || codeIndicators.some((re) => re.test(text)))
}

function detectLanguage(text: string): string {
  if (/^(import |from |def |class |if __name__)/m.test(text)) return 'python'
  if (/^(const |let |var |function |export |import )/m.test(text)) return 'javascript'
  if (/^(public |private |void |#include)/m.test(text)) return 'cpp'
  return ''
}

export default function AnswerDisplay({ answer, label = '标准答案' }: { answer: unknown; label?: string }) {
  const raw = extractAnswerText(answer)
  if (!raw) return null
  const code = isCodeBlock(raw)
  const text = code ? raw : formatAnswerText(raw)
  const lang = code ? detectLanguage(text) : ''
  const isLong = text.length > 300
  const [expanded, setExpanded] = useState(!isLong)

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700">{label}</span>
        {isLong && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="inline-flex items-center gap-0.5 text-[10px] text-blue-500 hover:text-blue-700"
          >
            {expanded ? <><ChevronUp size={12} />收起</> : <><ChevronDown size={12} />展开</>}
          </button>
        )}
      </div>
      {code ? (
        <div className="relative">
          {lang && (
            <span className="absolute top-1.5 right-2 text-[10px] text-gray-400 font-mono select-none">
              {lang}
            </span>
          )}
          <pre
            className={`rounded-lg bg-gray-900 text-gray-100 text-xs font-mono p-3 overflow-x-auto leading-relaxed ${
              !expanded ? 'max-h-40 overflow-hidden' : 'max-h-[60vh] overflow-y-auto'
            }`}
          >
            <code>{text}</code>
          </pre>
          {!expanded && (
            <div className="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-gray-900 to-transparent rounded-b-lg" />
          )}
        </div>
      ) : (
        <div
          className={`text-xs text-gray-600 whitespace-pre-wrap leading-relaxed bg-gray-50 rounded-lg p-2.5 border border-gray-100 ${
            !expanded ? 'max-h-24 overflow-hidden relative' : ''
          }`}
        >
          {text}
          {!expanded && (
            <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-gray-50 to-transparent" />
          )}
        </div>
      )}
    </div>
  )
}
