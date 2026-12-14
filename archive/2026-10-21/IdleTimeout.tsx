'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * ניתוק אוטומטי אחרי 12 שעות ללא פעילות.
 *
 * למה זה כאן ולא בהגדרות ספק ההזדהות: פסק זמן לסשן הוא תכונה בתשלום בתוכנית
 * הנוכחית. מערכת שמחזיקה פרטים אישיים לא יכולה להשאיר סשן פתוח לנצח, ולכן
 * הבדיקה מתבצעת באפליקציה עצמה — לפי חותם זמן של הפעילות האחרונה.
 *
 * הזמן נשמר ב-localStorage ולא בזיכרון, כדי שרענון דף או מעבר בין לשוניות
 * לא יאפסו את הספירה.
 */

const IDLE_MS = 12 * 60 * 60 * 1000
const CHECK_MS = 60 * 1000
const KEY = 'maal-last-activity'

export default function IdleTimeout() {
  useEffect(() => {
    const read = (): number => {
      try {
        return Number(localStorage.getItem(KEY)) || 0
      } catch {
        return 0
      }
    }
    const mark = () => {
      try {
        localStorage.setItem(KEY, String(Date.now()))
      } catch {
        // אין אחסון מקומי — הבדיקה תדלג, לא נשבור את המסך בגלל זה
      }
    }

    if (!read()) mark()

    const onActivity = () => mark()
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'focus']
    events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }))
    document.addEventListener('visibilitychange', onActivity)

    const timer = window.setInterval(() => {
      const last = read()
      if (!last || Date.now() - last < IDLE_MS) return
      window.clearInterval(timer)
      void createClient()
        .auth.signOut()
        .catch(() => {})
        .then(() => {
          try {
            localStorage.removeItem(KEY)
          } catch {
            /* אין אחסון */
          }
          window.location.replace('/login?reason=idle')
        })
    }, CHECK_MS)

    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity))
      document.removeEventListener('visibilitychange', onActivity)
      window.clearInterval(timer)
    }
  }, [])

  return null
}
