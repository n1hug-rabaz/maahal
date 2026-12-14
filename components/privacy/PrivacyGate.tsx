'use client'

import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import Modal from '@/components/ui/Modal'

/**
 * יידוע פרטיות בכניסה הראשונה.
 *
 * מוצג פעם אחת לכל משתמש, ועד שהוא מאשר — אין דרך לסגור אותו. הסיבה:
 * הצגה בלי אישור אינה הוכחה שהמשתמש ידע; מרגע האישור נשמרת הגרסה שלו
 * בשרת. כשהנוסח מתעדכן והגרסה עולה — ההודעה מופיעה שוב.
 */
export default function PrivacyGate({
  accepted,
  version,
}: {
  accepted: string | null
  version: string
}) {
  const [open, setOpen] = useState(accepted !== version)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // המסמך שנפתח מעל היידוע — כדי לחזור בדיוק לאותו מקום
  const [doc, setDoc] = useState<{ path: string; label: string } | null>(null)

  async function accept() {
    setBusy(true)
    setError(null)
    // השרת מתעד את גרסת המסמך, המועד וכתובת ה-IP — כך יש הוכחה לאישור
    try {
      const res = await fetch('/api/privacy/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version }),
      })
      if (!res.ok) throw new Error('save-failed')
      setOpen(false)
    } catch {
      setError('שמירת האישור נכשלה. נסה שוב.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  // אין onClose — אי אפשר לסגור את החלון בלי לאשר
  return (
    <>
    {doc && (
      <div className="fixed inset-0 z-[80] bg-white flex flex-col" dir="rtl" role="dialog" aria-label={doc.label}>
        <div className="flex items-center px-4 py-2.5 bg-[#1E293B]">
          <button
            type="button"
            onClick={() => setDoc(null)}
            className="inline-flex items-center min-h-[44px] px-4 rounded-lg bg-white text-[#1E293B] text-sm font-bold shrink-0"
          >
            חזרה לאישור
          </button>
        </div>
        <iframe src={`${doc.path}?embed=1`} title={doc.label} className="flex-1 w-full bg-white" />
      </div>
    )}
    <Modal open label="יידוע פרטיות">
      <div className="bg-white rounded-xl p-6 w-full max-w-lg border border-slate-200 space-y-4" dir="rtl">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-slate-700" aria-hidden="true" />
          <h2 className="font-serif text-xl font-bold text-slate-900">לפני שממשיכים</h2>
        </div>

        <p className="text-sm text-slate-700 leading-7">
          המערכת שומרת פרטים שנדרשים לניהול האימונים והלומדות: שם מלא, קוד משתמש, טלפון,
          דרגה, שיוך פיקודי, בקשות אימון ושיבוצים, התקדמות בלומדות, ציוני מבחנים ומשובים.
        </p>
        <p className="text-sm text-slate-700 leading-7">
          המידע נגיש לפי תפקיד בלבד, נשמר לצורכי תיעוד המגמה, ואינו מועבר לגורם אחר.
        </p>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
          <p className="text-sm font-semibold text-slate-900 mb-2">המסמכים שמחייבים אותך:</p>
          <ul className="space-y-1">
            <li>
              <button type="button" onClick={() => setDoc({ path: '/privacy', label: 'מדיניות הפרטיות' })}
                className="text-blue-700 underline underline-offset-2 text-sm inline-flex min-h-[44px] items-center">
                מדיניות הפרטיות
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setDoc({ path: '/terms', label: 'תנאי השימוש' })}
                className="text-blue-700 underline underline-offset-2 text-sm inline-flex min-h-[44px] items-center">
                תנאי השימוש
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setDoc({ path: '/accessibility', label: 'הצהרת הנגישות' })}
                className="text-blue-700 underline underline-offset-2 text-sm inline-flex min-h-[44px] items-center">
                הצהרת הנגישות
              </button>
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-600 leading-6 border-t border-slate-200 pt-3">
          הלחיצה על כפתור האישור מהווה הצהרה ואישור משפטי מחייב מצדך, כי קראת את שלושת
          המסמכים המפורטים לעיל במלואם, הבנת את תוכנם, ואתה מסכים להם, לתנאים ולמדיניות
          המפורטים בהם. ידוע לך כי באפשרותך לחזור ולקרוא אותם בכל עת, כי האישור נרשם
          במערכת יחד עם גרסת המסמכים ומועד האישור, וכי אין באישור כדי לגרוע מאחריותך
          לשימוש שנעשה בחשבונך. אם אינך מסכים לאמור — אין להשתמש במערכת.
        </p>

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

        <button
          type="button"
          onClick={accept}
          disabled={busy}
          className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-sm"
        >
          {busy ? 'שומר...' : 'קראתי את שלושת המסמכים ואני מאשר'}
        </button>
      </div>
    </Modal>
    </>
  )
}
