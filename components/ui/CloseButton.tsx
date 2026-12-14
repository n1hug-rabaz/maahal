'use client'

import { X } from 'lucide-react'

export default function CloseButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="סגור"
      className={`${className || 'absolute left-0 top-0 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors'}`}
    >
      <X className="h-6 w-6" />
    </button>
  )
}
