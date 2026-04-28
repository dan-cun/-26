import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BookOpen, X } from 'lucide-react'

type ResourceUploadedEvent = {
  fileName: string
  fileType: string
  uploadTime: string
  userId: string
  courseId: string
}

type CourseCard = ResourceUploadedEvent & { key: string; subtitle: string; title: string }

function toTitle(fileName: string) {
  const noExt = fileName.replace(/\.[^.]+$/, '')
  if (noExt.length <= 18) return noExt
  return `${noExt.slice(0, 18)}...`
}

function toSubtitle(uploadTime: string) {
  const d = new Date(uploadTime || Date.now())
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `上传于${hh}:${mm}`
}

function minuteKey(evt: ResourceUploadedEvent) {
  const d = new Date(evt.uploadTime || Date.now())
  return `${evt.userId}_${d.getFullYear()}${d.getMonth() + 1}${d.getDate()}_${d.getHours()}${d.getMinutes()}`
}

function toCard(evt: ResourceUploadedEvent): CourseCard {
  return {
    ...evt,
    key: `${evt.courseId}_${evt.userId}_${evt.uploadTime}`,
    title: toTitle(evt.fileName),
    subtitle: toSubtitle(evt.uploadTime),
  }
}

const placeholderImage =
  'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=600&q=70'

export default function Courses() {
  const [cards, setCards] = useState<CourseCard[]>([])
  const [tip, setTip] = useState('')
  const eventSourceRef = useRef<EventSource | null>(null)

  const pushEvent = (evt: ResourceUploadedEvent) => {
    setCards((prev) => {
      const mKey = minuteKey(evt)
      const withoutSameMinute = prev.filter((x) => minuteKey(x) !== mKey)
      if (withoutSameMinute.length !== prev.length) {
        setTip('已更新为最新文件')
        setTimeout(() => setTip(''), 2200)
      }
      const next = [toCard(evt), ...withoutSameMinute]
      return next.slice(0, 10)
    })
  }

  useEffect(() => {
    fetch('/api/events/resources/recent?limit=10')
      .then((r) => r.json())
      .then((r) => {
        if (!r?.success) return
        const arr = (r.data || []) as ResourceUploadedEvent[]
        const seeded = [...arr].reverse().map(toCard).slice(-10).reverse()
        setCards(seeded)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const es = new EventSource('/api/events/resources')
    eventSourceRef.current = es
    es.addEventListener('resource:uploaded', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent).data) as ResourceUploadedEvent
        pushEvent(data)
      } catch { /* noop */ }
    })
    return () => {
      es.close()
      eventSourceRef.current = null
    }
  }, [])

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<ResourceUploadedEvent>).detail
      if (!detail) return
      pushEvent(detail)
    }
    window.addEventListener('resource:uploaded', handler as EventListener)
    return () => window.removeEventListener('resource:uploaded', handler as EventListener)
  }, [])

  const empty = useMemo(() => cards.length === 0, [cards.length])

  return (
    <div className="relative min-h-[78vh]">
      <div className="p-8 bg-white rounded-xl shadow-sm text-center text-gray-500 font-medium">全部课程 - 开发中</div>

      <div className="fixed right-6 bottom-6 z-[1100] w-[360px] max-w-[calc(100vw-24px)] rounded-2xl border border-gray-200 bg-white shadow-xl overflow-hidden">
        <div className="h-12 px-4 flex items-center justify-between border-b border-gray-100">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900">
            <BookOpen size={16} />
            实时课程更新
          </div>
          <Bell size={14} className="text-[#3A7BFF]" />
        </div>

        {tip && (
          <div className="px-4 py-2 text-xs text-amber-700 bg-amber-50 border-b border-amber-100">{tip}</div>
        )}

        <div className="max-h-[420px] overflow-y-auto p-3 space-y-2">
          {empty && <div className="text-xs text-gray-400 px-1 py-2">暂无上传记录，上传课件后将实时显示。</div>}
          {cards.map((card) => (
            <div
              key={card.key}
              className="rounded-xl border border-gray-100 bg-white p-2.5 transition-all duration-300 ease-out animate-[fadeIn_.3s_ease-out]"
            >
              <div className="flex gap-2">
                <img
                  loading="lazy"
                  src={placeholderImage}
                  alt="课程封面"
                  className="w-14 h-14 rounded-lg object-cover border border-gray-100"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-gray-900 truncate">{card.title}</div>
                  <div className="text-xs text-gray-500 mt-1">{card.subtitle}</div>
                  <div className="text-[11px] text-gray-400 mt-1 truncate">{card.fileType}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="h-10 px-3 border-t border-gray-100 flex items-center justify-end">
          <button
            className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
            onClick={() => setCards([])}
          >
            <X size={12} />
            清空视图
          </button>
        </div>
      </div>
    </div>
  )
}
