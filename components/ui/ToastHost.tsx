'use client'

import { useEffect, useState } from 'react'
import { TOAST_EVENT, type ToastPayload } from '@/lib/toast'

/** הודעה קצרה בתחתית המסך — נעלמת אחרי חמש שניות, או בסגירה ידנית. */
export default function ToastHost() {
  const [toast, setToast] = useState<ToastPayload | null>(null)

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<ToastPayload>).detail
      if (detail?.title) setToast(detail)
    }
    window.addEventListener(TOAST_EVENT, onToast)
    return () => window.removeEventListener(TOAST_EVENT, onToast)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(t)
  }, [toast])

  if (!toast) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-md"
      style={{ bottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
    >
      <div className="relative rounded-xl border border-amber-300 bg-amber-50 p-4 pr-12 shadow-2xl">
        <button
          type="button"
          onClick={() => setToast(null)}
          aria-label="סגירת ההודעה"
          className="absolute left-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-amber-900 hover:bg-amber-100"
        >
          ✕
        </button>
        <p className="text-sm font-semibold text-amber-900 leading-6">{toast.title}</p>
        {toast.detail && (
          <p className="text-xs text-amber-900/90 leading-5 mt-1">{toast.detail}</p>
        )}
      </div>
    </div>
  )
}
