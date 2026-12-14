'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useDialogFocus } from '@/lib/hooks/useDialogFocus'
import { createClient } from '@/lib/supabase/client'
import { X, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react'

/**
 * שכחתי סיסמה — בקשה אנושית, לא איפוס אוטומטי.
 *
 * אין מייל במערכת, ולכן המשתמש מוסר מספר טלפון וקוד מזהה. השרת מאמת
 * שהקוד קיים ושהטלפון תואם למה שבמסד, ופותח בקשה שמגיעה למפקד המגמה
 * ולמגמת הרבנות גם בתיבה וגם בהתראה.
 */
export default function ForgotPasswordModal({ onClose }: { onClose: () => void }) {
  const dialogRef = useDialogFocus<HTMLDivElement>(true, onClose)
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!code.trim() || !phone.trim()) {
      setError('יש למלא קוד מזהה ומספר טלפון')
      return
    }
    setBusy(true)
    const supabase = createClient()
    const { data, error: rpcError } = await supabase.rpc('request_password_reset', {
      p_personal_code: code.trim(),
      p_phone: phone.trim(),
      p_note: note.trim() || null,
    })
    setBusy(false)

    if (rpcError) {
      setError('לא הצלחנו לשלוח את הבקשה. נסה שוב.')
      return
    }
    const res = data as { ok: boolean; reason?: string } | null
    if (!res?.ok) {
      setError(
        res?.reason === 'phone_mismatch'
          ? 'הטלפון אינו תואם למספר שרשום אצלנו. פנה למפקד היחידה.'
          : 'לא נמצא משתמש עם הקוד הזה',
      )
      return
    }
    setDone(true)
  }

  const inputClass =
    'w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-[15px] text-slate-900 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-800/20 focus:border-slate-800'

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="שכחתי סיסמה"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="relative bg-gradient-to-l from-slate-800 to-slate-900 px-6 py-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירה"
            className="absolute top-3 left-3 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2 text-white">
            <KeyRound className="h-5 w-5 text-yellow-400" />
            <h2 className="text-lg font-bold">שכחתי סיסמה</h2>
          </div>
          <p className="text-xs text-slate-300 mt-1">הבקשה תישלח למפקד המגמה ולמגמת הרבנות</p>
        </div>

        {done ? (
          <div className="p-6 text-center">
            <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-900 mb-1">הבקשה נשלחה</p>
            <p className="text-xs text-slate-600 leading-5">
              מפקד המגמה או מגמת הרבנות ייצרו איתך קשר ויאפסו את הסיסמה.
              הסיסמה החדשה תימסר לך ישירות.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
            >
              חזרה להתחברות
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="fp-code">קוד מזהה</label>
              <input
                id="fp-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                placeholder="למשל 9545328"
                className={inputClass}
                dir="ltr"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="fp-phone">מספר טלפון</label>
              <input
                id="fp-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                autoComplete="tel"
                placeholder="מספר הטלפון שרשום אצלנו"
                className={inputClass}
                dir="ltr"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="fp-note">
                הערה <span className="font-normal text-slate-600">(לא חובה)</span>
              </label>
              <input
                id="fp-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="אם יש משהו שכדאי שנדע"
                className={inputClass}
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5" role="alert">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <p className="text-xs text-red-800 leading-5">{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold transition-colors"
            >
              {busy ? 'שולח...' : 'שלח בקשה'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              חזרה להתחברות
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}
