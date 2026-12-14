'use client'

import { useLayoutEffect } from 'react'
import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useDialogFocus } from '@/lib/hooks/useDialogFocus'

export default function Modal({
  open,
  onClose,
  label,
  children,
  zIndex = 60,
}: {
  open: boolean
  onClose?: () => void
  label: string
  children: React.ReactNode
  zIndex?: number
}) {
  // Esc, מלכודת פוקוס והחזרת הפוקוס לפותח — במקום אחד לכל החלונות
  const dialogRef = useDialogFocus<HTMLDivElement>(open, onClose)

  useLayoutEffect(() => {
    if (!open) return
    const prevScrollTop = window.scrollY
    document.body.style.overflowY = 'hidden'

    return () => {
      document.body.style.overflowY = ''
      requestAnimationFrame(() => {
        window.scrollTo(0, prevScrollTop)
      })
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 bg-black/40"
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onClose) onClose()
      }}
    >
      <div className="h-full overflow-hidden p-4 md:pt-28 md:pb-6 flex justify-center items-center">
        <div className="max-h-full w-full flex justify-center items-center">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
