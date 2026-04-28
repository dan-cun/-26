import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Loader2 } from 'lucide-react'

type SearchItem = {
  title: string
  url: string
  snippet: string
  publishedAt: string
  organization: string
}

type SearchMeta = {
  degraded: boolean
  reason: string
  cached: boolean
}

function fmtDate(d: string) {
  const t = new Date(d).getTime()
  if (!Number.isFinite(t)) return ''
  const dt = new Date(t)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export default function TermDetail() {
  const navigate = useNavigate()
  const { termId } = useParams()
  const [termText, setTermText] = useState('')
  const [baseExplain, setBaseExplain] = useState('')
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchItems, setSearchItems] = useState<SearchItem[]>([])
  const [searchMeta, setSearchMeta] = useState<SearchMeta | null>(null)

  const ctx = useMemo(() => {
    if (typeof window === 'undefined') {
      return { subject: '', grade: '', edition: '' }
    }
    return {
      subject: window.sessionStorage.getItem('assist_learn_subject') || '',
      grade: window.sessionStorage.getItem('assist_learn_grade') || '',
      edition: window.sessionStorage.getItem('assist_learn_edition') || '',
    }
  }, [])

  useEffect(() => {
    let canceled = false

    const run = async () => {
      if (!termId) return

      try {
        const response = await fetch(`/api/terms/${termId}`).then((x) => x.json())
        if (!response?.success) throw new Error(response?.error || '加载失败')
        if (canceled) return

        const term = response.data
        setTermText(String(term?.term_text || ''))
        setBaseExplain(String(term?.explanations?.[0]?.explanation_text || ''))
      } catch {
        if (canceled) return
        setTermText('')
        setBaseExplain('')
      }
    }

    run()
    return () => {
      canceled = true
    }
  }, [termId])

  useEffect(() => {
    let canceled = false

    const run = async () => {
      if (!termId || !termText) return

      setSearchLoading(true)
      setSearchMeta(null)
      try {
        const qs = new URLSearchParams({
          subject: ctx.subject,
          grade: ctx.grade,
          edition: ctx.edition,
        })
        const response = await fetch(`/api/terms/${termId}/search?${qs.toString()}`).then((x) => x.json())
        if (!response?.success) throw new Error(response?.error || '搜索失败')
        if (canceled) return

        setSearchItems(Array.isArray(response.data) ? response.data : [])
        setSearchMeta(response.meta || { degraded: false, reason: '', cached: false })
      } catch {
        if (canceled) return
        setSearchItems([])
        setSearchMeta({ degraded: true, reason: '搜索服务异常', cached: true })
      } finally {
        if (!canceled) setSearchLoading(false)
      }
    }

    run()
    return () => {
      canceled = true
    }
  }, [termId, termText, ctx.subject, ctx.grade, ctx.edition])

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-gray-600 transition-colors hover:text-gray-900"
        >
          <ArrowLeft size={18} />
          返回
        </button>
        <div className="text-lg font-bold text-gray-900">深入讲解</div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="border-b border-gray-100 px-5 py-4">
              <div className="text-sm font-semibold text-gray-900">关键术语</div>
            </div>
            <div className="p-5">
              <div className="text-xl font-bold text-gray-900">{termText || '暂无术语'}</div>
              {baseExplain ? <div className="mt-3 text-sm leading-relaxed text-gray-600">{baseExplain}</div> : null}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <div>
                <div className="text-sm font-semibold text-gray-900">权威参考链接</div>
                <div className="text-xs text-gray-500">优先教育部、高校、期刊等可信来源，按时效与权威度排序。</div>
              </div>
              {searchLoading ? <Loader2 size={16} className="animate-spin text-gray-500" /> : null}
            </div>

            {searchMeta?.degraded ? (
              <div className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-xs text-amber-800">
                {searchMeta.reason || '搜索服务异常，已降级'}
                {searchMeta.cached ? '（已使用缓存结果）' : ''}
              </div>
            ) : null}

            <div className="divide-y divide-gray-50">
              {searchLoading && !searchItems.length ? (
                <div className="p-5 text-sm text-gray-500">检索中...</div>
              ) : searchItems.length ? (
                searchItems.map((item, idx) => (
                  <a
                    key={`${item.url}-${idx}`}
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block p-5 transition-colors hover:bg-gray-50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-gray-900">{item.title}</div>
                        <div className="mt-1 text-sm leading-relaxed text-gray-600">{item.snippet}</div>
                        <div className="mt-2 flex gap-3 text-xs text-gray-500">
                          <span>{item.organization}</span>
                          <span>{fmtDate(item.publishedAt)}</span>
                        </div>
                      </div>
                      <ExternalLink size={16} className="shrink-0 text-gray-400" />
                    </div>
                  </a>
                ))
              ) : (
                <div className="p-5 text-sm text-gray-500">暂无可用链接。</div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="border-b border-gray-100 px-5 py-4">
              <div className="text-sm font-semibold text-gray-900">查询上下文</div>
            </div>
            <div className="space-y-2 p-5 text-sm text-gray-700">
              <div>学科：{ctx.subject || '未设置'}</div>
              <div>年级：{ctx.grade || '未设置'}</div>
              <div>版本：{ctx.edition || '未设置'}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
