'use client'

import type { ReactNode } from 'react'

/**
 * שורת הכפתורים בתחתית חלון קופץ: ביטול בצד אחד ופעולה ראשית בצד השני.
 *
 * היה כתוב פעמיים — פעם בחלון האישור ופעם בחלון הדחייה — עם הבדל בצבע
 * ובאייקון בלבד. מקום אחד כדי שלא ייפרדו.
 */
export default function ModalFooter({
  onClose,
  onSubmit,
  label,
  busyLabel,
  busy = false,
  disabled = false,
  tone = 'primary',
  icon,
}: {
  onClose: () => void
  onSubmit: () => void
  label: string
  busyLabel?: string
  busy?: boolean
  disabled?: boolean
  tone?: 'primary' | 'danger'
  icon?: ReactNode
}) {
  const toneClasses =
    tone === 'danger'
      ? 'bg-red-600 hover:bg-red-700'
      : 'bg-green-700 hover:bg-green-800'

  return (
    <div className="border-t border-slate-200 p-4 flex gap-2 shrink-0">
      <button
        type="button"
        onClick={onClose}
        className="flex-1 min-h-[44px] border border-slate-300 text-slate-600 rounded-lg text-sm hover:bg-slate-50"
      >
        ביטול
      </button>
      <button
        type="button"
        onClick={onSubmit}
        disabled={disabled || busy}
        className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 ${toneClasses} disabled:bg-slate-300 text-white rounded-lg text-sm font-bold`}
      >
        {icon}
        {busy ? busyLabel || label : label}
      </button>
    </div>
  )
}
