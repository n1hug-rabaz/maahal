'use client'

import { useEffect } from 'react'

/**
 * גבול שגיאה גלובלי — מוצג כשקריאה או רינדור נכשלים בלקוח.
 *
 * במקום מסך לבן או מחסנית שגיאה של הדפדפן, המשתמש מקבל הסבר בעברית
 * וכפתור ניסיון חוזר שמרנדר מחדש את הקטע (reset), בלי לצאת מהמערכת.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // השגיאה נרשמת לקונסולה לצורך אבחון; אין כאן חשיפה של פרטים למשתמש.
    console.error(error)
  }, [error])

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6">
      <main id="main-content" className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">משהו השתבש</h1>
        <p className="text-sm text-slate-600 leading-6 mb-6">
          לא הצלחנו להציג את המסך הזה. אפשר לנסות שוב — אם התקלה נמשכת, פנו למנהל המערכת.
        </p>
        {error.digest && (
          <p className="text-xs text-slate-600 mb-4">
            מזהה תקלה: <span className="font-mono tabular-nums">{error.digest}</span>
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition-colors"
          >
            ניסיון חוזר
          </button>
          <a
            href="/dashboard"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            חזרה לאזור האישי
          </a>
        </div>
      </main>
    </div>
  )
}
