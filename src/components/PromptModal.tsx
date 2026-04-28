import React, { useEffect } from 'react'

type PromptModalProps = {
  open: boolean
  title: string
  children: React.ReactNode
  onConfirm: () => void
  onCancel: () => void
  confirmText?: string
  cancelText?: string
}

export default function PromptModal({
  open,
  title,
  children,
  onConfirm,
  onCancel,
  confirmText = '确定',
  cancelText = '取消',
}: PromptModalProps) {
  useEffect(() => {
    if (!open) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[1200]">
      <div className="absolute inset-0 bg-black/30" onClick={onCancel} />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          className="w-[400px] max-w-full rounded-[12px] bg-white border border-[#E5E7EB] shadow-[0_4px_12px_rgba(0,0,0,0.15)] overflow-hidden"
        >
          <div className="h-12 px-4 flex items-center">
            <h3 className="text-base font-bold text-[#1F2937] leading-[1.5]">{title}</h3>
          </div>
          <div className="py-4 px-6 text-sm text-gray-600 leading-[1.5]">{children}</div>
          <div className="h-14 px-6 flex items-center justify-between">
            <button
              onClick={onCancel}
              className="h-9 px-4 rounded-[6px] bg-[#9CA3AF] text-white text-sm transition-opacity duration-200 ease-out hover:opacity-90"
            >
              {cancelText}
            </button>
            <button
              onClick={onConfirm}
              className="h-9 px-4 rounded-[6px] bg-[#3B82F6] text-white text-sm transition-opacity duration-200 ease-out hover:opacity-90"
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

