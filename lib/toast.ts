'use client'

/**
 * הודעות קצרות שנעלמות מעצמן.
 *
 * הרכיבים שמציגים פרטי התחברות נסגרים מיד אחרי ההעתקה, ולכן ההודעה לא יכולה
 * לשבת בתוכם — היא הייתה נעלמת יחד איתם. כאן היא מנותקת מהרכיב שנסגר: כל מי
 * שרוצה להציג הודעה קורא ל-notify, והמארחת שמאזינה נמצאת במעטפת האפליקציה.
 */

export type ToastPayload = { title: string; detail?: string }

const EVENT = 'maal:toast'

export function notify(title: string, detail?: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ToastPayload>(EVENT, { detail: { title, detail } }))
}

export const TOAST_EVENT = EVENT
