'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

/**
 * התנתקות יזומה אחרי חוסר פעילות.
 *
 * למה בצד הלקוח: הגבלת זמן סשן בהגדרות סופבייס זמינה רק בתוכנית Pro,
 * והפרויקט הזה בתוכנית חינם. לכן המדיניות נאכפת כאן, בשקיפות מלאה:
 * התראה שתי דקות לפני, וכפתור "המשך" שמאפס את השעון.
 *
 * ברירת המחדל: 12 שעות חוסר פעילות (החלטת הבעלים). זה לא מנתק אדם
 * באמצע יום עבודה, ועדיין עוצר מכשיר שנשכח פתוח. אפשר לשנות במקום אחד —
 * הקבוע למטה.
 */
const IDLE_MINUTES = 12 * 60
const STORE_KEY = 'maal-last-activity'
const WARN_SECONDS = 120

const ACTIVITY = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

export default function IdleLogout() {
  const router = useRouter()
  const [warning, setWarning] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(WARN_SECONDS)
  // הזמן נשמר גם ב-localStorage: רענון דף או מעבר בין לשוניות אינו מאפס את השעון
  const lastActivity = useRef(Date.now())

  const stamp = () => {
    try { localStorage.setItem(STORE_KEY, String(Date.now())) } catch { /* אין אחסון */ }
  }
  // הקוקי שהשרת בודק. מעדכנים בתדירות נמוכה — פעם בחמש דקות פעילות.
  const lastCookie = useRef(0)
  const stampCookie = () => {
    const now = Date.now()
    if (now - lastCookie.current < 5 * 60_000) return
    lastCookie.current = now
    try {
      document.cookie = `maal-activity=${now}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`
    } catch { /* אין קוקיז */ }
  }

  const signOutNow = useCallback(async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/login')
  }, [router])

  useEffect(() => {
    /**
     * טעינת עמוד נחשבת פעילות.
     *
     * הבאג שהיה: השעון נקרא מהאחסון, ולכן דפדפן שנשאר עם חותם מלפני יותר
     * מ-12 שעות ניתק את המשתמש מיד עם הכניסה — פעם אחר פעם, גם אחרי שהשרת
     * אישר את הסשן. אם הדף נטען, הסשן תקף; השעון מתחיל כאן.
     */
    lastActivity.current = Date.now()
    stamp()
    stampCookie()
    const bump = () => {
      lastActivity.current = Date.now()
      stamp()
      stampCookie()
      setWarning(false)
    }
    stampCookie()
    ACTIVITY.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const onVisible = () => { if (document.visibilityState === 'visible') bump() }
    document.addEventListener('visibilitychange', onVisible)

    const tick = window.setInterval(() => {
      const idleMs = Date.now() - lastActivity.current
      const left = IDLE_MINUTES * 60_000 - idleMs
      if (left <= 0) {
        void signOutNow()
        return
      }
      if (left <= WARN_SECONDS * 1000) {
        setWarning(true)
        setSecondsLeft(Math.ceil(left / 1000))
      } else if (warning) {
        setWarning(false)
      }
    }, 1000)

    return () => {
      ACTIVITY.forEach((e) => window.removeEventListener(e, bump))
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(tick)
    }
  }, [signOutNow, warning])

  if (!warning) return null

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-2rem)] max-w-md"
      style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
      role="alertdialog"
      aria-label="התנתקות קרובה"
    >
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-2xl">
        <p className="text-sm font-bold text-amber-900 mb-1">התנתקות בעוד {secondsLeft} שניות</p>
        <p className="text-xs text-amber-800 mb-3">לא הייתה פעילות בחשבון. לחיצה תשאיר אותך מחובר.</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => { lastActivity.current = Date.now(); stamp(); stampCookie(); setWarning(false) }}
            className="inline-flex items-center justify-center min-h-[44px] flex-1 rounded-lg bg-slate-900 text-white text-sm font-bold"
          >
            המשך
          </button>
          <button
            type="button"
            onClick={() => void signOutNow()}
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-semibold"
          >
            התנתק
          </button>
        </div>
      </div>
    </div>
  )
}
