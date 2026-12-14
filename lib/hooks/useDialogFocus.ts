'use client'

import { useEffect, useRef } from 'react'

/**
 * ניהול פוקוס לחלון קופץ — 2.4.3 (סדר פוקוס) ו-2.1.2 (אין מלכודת מקלדת).
 *
 * שלושה דברים שהדפדפן לא עושה לבד בגלל portal:
 *  · מעביר את הפוקוס אל תוך החלון בפתיחה — אחרת קורא מסך נשאר בעמוד שמאחור.
 *  · מחזיק את Tab בפנים ומחזיר אותו לאלמנט שפתח את החלון בסגירה.
 *  · Esc סוגר.
 */
export function useDialogFocus<T extends HTMLElement>(open: boolean, onClose?: () => void) {
  const ref = useRef<T | null>(null)

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const el = ref.current

    const focusables = () =>
      Array.from(
        el?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ) || [],
      ).filter((n) => n.offsetParent !== null)

    const raf = requestAnimationFrame(() => {
      const first = focusables()[0]
      ;(first || el)?.focus()
    })

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose?.()
        return
      }
      if (e.key !== 'Tab') return
      const list = focusables()
      if (list.length === 0) return
      const first = list[0]
      const last = list[list.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [open, onClose])

  return ref
}
