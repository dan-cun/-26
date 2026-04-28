import React, { useState, useCallback, createContext, useContext } from 'react'
import { cn } from '@/lib/utils'
import RobotAssistant from './RobotAssistant'

type PageId = 'hub' | 'select' | 'libai' | 'map' | 'guide' | 'achieve' | 'libaiSpace'

type BookCtx = {
  currentPage: PageId
  flipTo: (page: PageId) => void
  flipDirection: 'left' | 'right'
}

const BookContext = createContext<BookCtx>({
  currentPage: 'hub',
  flipTo: () => {},
  flipDirection: 'right',
})

export const useBook = () => useContext(BookContext)

// 页面顺序，用于判断翻页方向
const PAGE_ORDER: PageId[] = ['guide', 'hub', 'achieve', 'select', 'libai', 'map', 'libaiSpace']

type Props = {
  pages: Record<PageId, { left: React.ReactNode; right: React.ReactNode }>
  initialPage?: PageId
}

export default function BookShell({ pages, initialPage = 'hub' }: Props) {
  const [currentPage, setCurrentPage] = useState<PageId>(initialPage)
  const [flipDirection, setFlipDirection] = useState<'left' | 'right'>('right')
  const [flipping, setFlipping] = useState(false)

  const flipTo = useCallback((page: PageId) => {
    if (page === currentPage || flipping) return
    if (page === 'libaiSpace' || currentPage === 'libaiSpace') {
      setCurrentPage(page)
      setFlipping(false)
      return
    }
    const curIdx = PAGE_ORDER.indexOf(currentPage)
    const newIdx = PAGE_ORDER.indexOf(page)
    setFlipDirection(newIdx > curIdx ? 'right' : 'left')
    setFlipping(true)
    // 动画中间切换内容
    setTimeout(() => {
      setCurrentPage(page)
    }, 300)
    setTimeout(() => {
      setFlipping(false)
    }, 600)
  }, [currentPage, flipping])

  const pageContent = pages[currentPage]
  const isFullScreenPage = currentPage === 'libaiSpace'

  return (
    <BookContext.Provider value={{ currentPage, flipTo, flipDirection }}>
      <div className="fixed inset-0 z-40 overflow-hidden select-none">
        {isFullScreenPage ? (
          <div className="absolute inset-0">
            {pageContent?.left}
          </div>
        ) : (
          <>
            {/* 书本背景 */}
            <img
              src="/backgrounds/book-bg.jpg"
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
              draggable={false}
            />

            {/* 书页内容区域 */}
            <div
              className="absolute flex"
              style={{
                left: '13%',
                right: '13%',
                top: '6%',
                bottom: '6%',
              }}
            >
              {/* 左页 */}
              <div
                className={cn(
                  'w-1/2 h-full overflow-y-auto overflow-x-hidden p-[3%] transition-all duration-500',
                  flipping && flipDirection === 'right' && 'animate-[flipOutLeft_0.6s_ease-in-out]',
                  flipping && flipDirection === 'left' && 'animate-[flipInLeft_0.6s_ease-in-out]',
                )}
              >
                {pageContent?.left}
              </div>

              {/* 书脊分隔线 */}
              <div className="w-px bg-amber-300/30 shrink-0" />

              {/* 右页 */}
              <div
                className={cn(
                  'w-1/2 h-full overflow-y-auto overflow-x-hidden p-[3%] transition-all duration-500',
                  flipping && flipDirection === 'right' && 'animate-[flipInRight_0.6s_ease-in-out]',
                  flipping && flipDirection === 'left' && 'animate-[flipOutRight_0.6s_ease-in-out]',
                )}
              >
                {pageContent?.right}
              </div>
            </div>
          </>
        )}
      </div>
      {/* 机器人助手 */}
      {!isFullScreenPage && <RobotAssistant />}
    </BookContext.Provider>
  )
}
