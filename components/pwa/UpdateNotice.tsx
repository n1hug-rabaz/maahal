'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** הגרסה שאיתה נבנתה האפליקציה שרצה כרגע בדפדפן. */
const MY_BUILD = process.env.NEXT_PUBLIC_BUILD_ID

/** כמה זמן להמתין בין זיהוי גרסה חדשה לבין הצגת ההודעה — לוודא שזו לא פריסה באמצע */
const CONFIRM_DELAY_MS = 8000

/** הגרסה שאליה המשתמש כבר עדכן — כדי לא להציג שוב את אותו כפתור */
const UPDATED_KEY = 'maal-updated-to'

/** כמה זמן רישום "ביקשתי לעדכן" נחשב תקף. אחריו הוא לא נועל את האפליקציה. */
const UPDATED_TTL_MS = 15 * 60 * 1000

interface UpdatedMark {
  id: string
  at: number
}

function readMark(): UpdatedMark | null {
  try {
    const raw = sessionStorage.getItem(UPDATED_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<UpdatedMark>
    if (typeof parsed?.id !== 'string' || typeof parsed?.at !== 'number') return null
    return { id: parsed.id, at: parsed.at }
  } catch {
    return null
  }
}

function writeMark(id: string) {
  try {
    sessionStorage.setItem(UPDATED_KEY, JSON.stringify({ id, at: Date.now() }))
  } catch {
    // אין אחסון זמני — ממשיכים בכל מקרה
  }
}

/**
 * הודעת עדכון גרסה.
 *
 * הכלל: גרסה חדשה לא נכנסת מתחת לידיים של המשתמש. היא מוצגת בפס קבוע
 * עם כפתור, והמשתמש מחליט מתי לרענן. אין רענון אוטומטי.
 *
 * מה תוקן כאן (ההודעה חזרה מיד אחרי לחיצה על "עדכן"):
 *   1. `window.location.reload()` באפליקציה מותקנת (PWA) יכול להגיש מחדש
 *      את המעטפת השמורה, ואז הדפדפן ממשיך להריץ את החבילה הישנה — וההודעה
 *      חוזרת לנצח. התיקון: ניווט לכתובת עם פרמטר משתנה, שמאלץ שליפה מהרשת,
 *      ועדכון רישום ה-service worker לפני כן.
 *   2. ההודעה הופיעה בזמן שפריסה חדשה עוד היתה בעבודה. התיקון: מאשרים את
 *      הזיהוי פעמיים, בהפרש של שמונה שניות, לפני שמציגים משהו.
 *   3. אם בכל זאת הדפדפן נשאר על אותה גרסה אחרי עדכון — לא מציגים שוב ושוב
 *      את אותו כפתור, אלא אומרים שהעדכון לא הושלם ומשאירים "נסה שוב"
 *      ו"אחר כך". הרישום תקף 15 דקות, ואחריו המצב משתחרר לבד.
 */
export default function UpdateNotice() {
  const [targetId, setTargetId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [stuck, setStuck] = useState(false)
  const pending = useRef<string | null>(null)
  const confirmTimer = useRef<number | null>(null)
  const shown = useRef(false)

  const showFor = useCallback((id: string) => {
    const mark = readMark()
    // הדפדפן כבר עדכן לגרסה הזו ואנחנו עדיין מריצים את הישנה — לא לופ.
    // הרישום תקף 15 דקות בלבד, כדי שרישום ישן לא ינעל את האפליקציה לצמיתות.
    if (mark && mark.id === id && Date.now() - mark.at < UPDATED_TTL_MS) {
      shown.current = true
      setTargetId(id)
      setStuck(true)
      return
    }
    shown.current = true
    setStuck(false)
    setTargetId(id)
  }, [])

  const check = useCallback(async () => {
    if (!MY_BUILD || shown.current) return
    try {
      const res = await fetch('/api/version', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { id?: string | null }
      // אין מזהה = לא פרודקשן (פריסה מקדימה) — אין מה לעדכן
      if (!data.id || data.id === MY_BUILD) {
        pending.current = null
        return
      }
      if (pending.current === data.id) return

      const id = data.id
      pending.current = id
      // מאשרים בזמן: אם עברו שמונה שניות ואנחנו עדיין מריצים את אותה גרסה,
      // זו פריסה אמיתית ולא הבהוב. אין תלות בבדיקה שנייה שיכולה להיכשל.
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current)
      confirmTimer.current = window.setTimeout(() => showFor(id), CONFIRM_DELAY_MS)
    } catch {
      // אין רשת כרגע — ננסה שוב בפעם הבאה
    }
  }, [showFor])

  useEffect(() => {
    if (!MY_BUILD) return
    void check()

    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    const interval = window.setInterval(() => void check(), 5 * 60 * 1000)

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      window.clearInterval(interval)
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current)
    }
  }, [check])

  async function applyUpdate() {
    if (!targetId) return
    setBusy(true)
    writeMark(targetId)

    // קודם כל: מבקשים מה-service worker לבדוק אם יש לו גרסה חדשה
    try {
      const regs = await navigator.serviceWorker?.getRegistrations?.()
      await Promise.all((regs || []).map((r) => r.update()))
    } catch {
      // אין SW — לא חוסם
    }

    // ניווט לכתובת שונה: מאלץ שליפה מהרשת גם כשהמעטפת נשמרה במטמון
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('_v', String(Date.now()))
      window.location.replace(url.toString())
    } catch {
      window.location.reload()
    }
  }

  if (stuck) {
    return (
      <div
        className="fixed left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-md"
        style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        role="status"
      >
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-2xl">
          <p className="text-sm font-medium text-amber-900">
            העדכון לא הושלם בסשן הזה. נסה שוב, ואם הוא חוזר — סגור את האפליקציה ופתח אותה מחדש.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={applyUpdate}
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-blue-600 text-white text-sm font-bold transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'מעדכן…' : 'נסה שוב'}
            </button>
            <button
              type="button"
              onClick={() => { setStuck(false); setTargetId(null) }}
              className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-lg border border-amber-300 text-amber-900 text-sm hover:bg-amber-100"
            >
              אחר כך
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!targetId) return null

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-md"
      style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
      role="status"
    >
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 shadow-2xl">
        <span className="text-sm font-medium text-slate-800">גרסה חדשה זמינה</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={applyUpdate}
            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-blue-600 text-white text-sm font-bold transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'מעדכן…' : 'עדכן עכשיו'}
          </button>
          <button
            type="button"
            onClick={() => setTargetId(null)}
            className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-lg border border-slate-300 text-slate-700 text-sm hover:bg-slate-50"
          >
            אחר כך
          </button>
        </div>
      </div>
    </div>
  )
}
