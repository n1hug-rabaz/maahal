'use client'

import { useState } from 'react'
import { CheckCircle2, Copy } from 'lucide-react'
import { notify } from '@/lib/toast'

/**
 * כרטיס פרטי התחברות — מוצג פעם אחת אחרי יצירת משתמש או חייל.
 *
 * אותו עיצוב בדיוק של כרטיס איפוס הסיסמה: מסגרת ירוקה, הכותרת הקטנה,
 * הערך הגדול במרכז, הסבר קצר וכפתור אחד שמעתיק את הפרטים וסוגר את החלון.
 * הסיבה לאיחוד לרכיב אחד: שלושה מסכים מציגים את אותה אינפורמציה,
 * ואם העיצוב ייכתב שלוש פעמים הוא ייפרד.
 */
export default function CredentialsCard({
  title,
  subtitle,
  code,
  password,
  onClose,
  closeLabel = 'סגור',
}: {
  title: string
  subtitle: string
  code: string
  password: string
  onClose: () => void
  closeLabel?: string
}) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(`קוד משתמש: ${code}\nסיסמה: ${password}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // דפדפן בלי הרשאת לוח — המשתמש יעתיק ידנית
      setCopied(false)
    }
  }

  return (
    <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center">
      <p className="text-xs font-bold text-emerald-900 mb-1">{title}</p>

      <div className="my-3 space-y-3" dir="rtl">
        <div>
          <p className="text-[11px] font-bold text-emerald-800 mb-0.5">קוד משתמש</p>
          <p className="text-xl font-black tracking-[0.2em] text-slate-900" dir="ltr">{code}</p>
        </div>
        <div>
          <p className="text-[11px] font-bold text-emerald-800 mb-0.5">סיסמה ראשונית</p>
          <p className="text-2xl font-black tracking-[0.25em] text-slate-900" dir="ltr">{password}</p>
        </div>
      </div>

      <p className="text-[11px] text-emerald-800 leading-5 mb-3">{subtitle}</p>

      <button
        type="button"
        onClick={async () => {
          await copy()
          notify(
            'פרטי ההתחברות הועתקו ללוח.',
            'הפרטים נמסרים למשתמש שלחשבונו נוצר בלבד, בערוץ אישי. אין להעביר אותם לאדם אחר או לשמור אותם במערכת — הסיסמה אינה נשמרת בה.'
          )
          onClose()
        }}
        className={`w-full min-h-[48px] rounded-xl text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors ${
          copied ? 'bg-emerald-600' : 'bg-slate-900 hover:bg-slate-800'
        }`}
      >
        {copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        העתק פרטים וסגור
      </button>
    </div>
  )
}
