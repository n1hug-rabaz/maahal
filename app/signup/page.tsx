'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import SkipLink from '@/components/layout/SkipLink'
import { NCO_RANKS, OFFICER_RANKS, SOLDIER_RANKS, IDF_RANK_GROUPS } from '@/lib/roles'
import { Clock, LogOut, ShieldCheck, UserRound, XCircle } from 'lucide-react'

/**
 * השלמת הרשמה אחרי כניסה עם Google.
 *
 * ה-middleware מביא לכאן כל מי שמחובר ואין לו פרופיל. שני מסלולים:
 *   · חייל / משתמש — ממלא פרטים ונכנס מיד.
 *   · קצין / חונך — שולח בקשה, ומחכה כאן עד שמפקד המגמה מאשר.
 *     המסך מתעדכן בזמן אמת, ובאישור עובר לבד למסך הבית.
 */

type Kind = 'soldier' | 'staff'
type StaffRole = 'admin' | 'instructor'
type Phase = 'loading' | 'form' | 'pending' | 'rejected'

interface OwnRequest {
  status: 'pending' | 'approved' | 'rejected'
  requested_role: StaffRole
  full_name: string
  note: string | null
}

const ERRORS: Record<string, string> = {
  invalid_name: 'יש להזין שם מלא (2–80 תווים).',
  invalid_personal_id: 'מספר אישי לא תקין — ספרות בלבד, 5 עד 9 ספרות.',
  invalid_phone: 'מספר טלפון נייד לא תקין (למשל 0501234567).',
  personal_id_taken: 'המספר האישי כבר רשום במערכת. אם יש לך חשבון — היכנס עם קוד משתמש וסיסמה.',
  rank_required: 'יש לבחור דרגה.',
  rank_role_mismatch: 'הדרגה אינה תואמת לתפקיד: קצין בדרגת קצונה, חונך בדרגת חייל או נגד.',
  invalid_role: 'יש לבחור תפקיד.',
  not_google_account: 'ההרשמה כאן מיועדת לחשבונות Google בלבד.',
  not_authenticated: 'פג תוקף הכניסה. היכנס שוב.',
}

const ROLE_TEXT: Record<StaffRole, string> = { admin: 'קצין', instructor: 'חונך' }

const STAFF_RANKS: Record<StaffRole, readonly string[]> = {
  admin: OFFICER_RANKS,
  instructor: [...SOLDIER_RANKS, ...NCO_RANKS],
}

/** מעבר מלא (ולא router) — כדי שה-middleware וה-layout ייטענו עם הפרופיל החדש */
const goHome = () => window.location.assign('/dashboard')

function errorText(message: string | undefined): string {
  const key = Object.keys(ERRORS).find((k) => message?.includes(k))
  return key ? ERRORS[key] : 'השמירה נכשלה. נסה שוב.'
}

export default function SignupPage() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [kind, setKind] = useState<Kind>('soldier')
  const [staffRole, setStaffRole] = useState<StaffRole>('instructor')
  const [email, setEmail] = useState('')
  const [userId, setUserId] = useState<string | null>(null)
  const [fullName, setFullName] = useState('')
  const [personalId, setPersonalId] = useState('')
  const [phone, setPhone] = useState('')
  const [rank, setRank] = useState('')
  const [request, setRequest] = useState<OwnRequest | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const applyRequest = useCallback((r: OwnRequest | null) => {
    setRequest(r)
    if (!r) return setPhase('form')
    if (r.status === 'approved') return goHome()
    setPhase(r.status === 'pending' ? 'pending' : 'rejected')
  }, [])

  // טעינה ראשונה: מי המשתמש, ומה מצב הבקשה שלו
  useEffect(() => {
    const supabase = createClient()
    const fromUrl = new URLSearchParams(window.location.search).get('kind')
    if (fromUrl === 'staff') setKind('staff')

    void (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return window.location.assign('/login')
      setUserId(user.id)
      setEmail(user.email || '')
      const meta = user.user_metadata as { full_name?: string; name?: string } | null
      setFullName(meta?.full_name || meta?.name || '')

      const { data } = await supabase
        .from('signup_requests')
        .select('status, requested_role, full_name, note')
        .eq('user_id', user.id)
        .maybeSingle()
      applyRequest((data as OwnRequest | null) ?? null)
    })()
  }, [applyRequest])

  // בזמן ההמתנה: האישור או הדחייה מגיעים בזמן אמת
  useEffect(() => {
    if (!userId || phase !== 'pending') return
    const supabase = createClient()
    const channel = supabase
      .channel(`signup-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'signup_requests', filter: `user_id=eq.${userId}` },
        (payload) =>
          applyRequest(payload.eventType === 'DELETE' ? null : (payload.new as OwnRequest))
      )
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [userId, phase, applyRequest])

  // דרגה שאינה מתאימה לתפקיד שנבחר מתאפסת
  const rankOptions = useMemo(
    () => (kind === 'staff' ? STAFF_RANKS[staffRole] : null),
    [kind, staffRole]
  )
  useEffect(() => {
    if (rankOptions && rank && !rankOptions.includes(rank)) setRank('')
  }, [rankOptions, rank])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (kind === 'staff' && !rank) return setError(ERRORS.rank_required)

    setSaving(true)
    const supabase = createClient()
    const { data, error: rpcError } = await supabase.rpc('google_signup', {
      p_kind: kind,
      p_full_name: fullName,
      p_personal_id: personalId,
      p_phone: phone,
      p_rank: rank || null,
      p_role: kind === 'staff' ? staffRole : null,
    })
    setSaving(false)

    if (rpcError) return setError(errorText(rpcError.message))
    const status = (data as { status?: string } | null)?.status
    if (status === 'active') return goHome()
    applyRequest({ status: 'pending', requested_role: staffRole, full_name: fullName, note: null })
  }

  async function signOut() {
    await createClient().auth.signOut()
    window.location.assign('/login')
  }

  const input =
    'w-full min-h-[44px] px-3 py-2 border border-slate-300 bg-white text-slate-900 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all'
  const labelCls = 'block text-sm font-bold text-slate-700 mb-2 text-right'

  return (
    <>
      <SkipLink />
      <main id="main-content" className="min-h-screen flex items-center justify-center relative overflow-hidden bg-white py-10">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-white to-slate-50" />

        <div className="relative z-10 w-full max-w-md px-4">
          <div className="text-center mb-6">
            <div className="flex justify-center mb-4">
              <Image src="/logo.png" alt="לוגו מגמת הרבנות" width={96} height={96} className="h-24 w-24 object-contain" priority />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              {phase === 'pending' ? 'הבקשה התקבלה' : phase === 'rejected' ? 'הבקשה לא אושרה' : 'השלמת הרשמה'}
            </h1>
            {email && <p className="text-sm text-slate-600 mt-1" dir="ltr">{email}</p>}
          </div>

          <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xl border border-slate-100">
            {phase === 'loading' && (
              <p className="text-center text-sm text-slate-600 py-8" role="status">טוען...</p>
            )}

            {phase === 'pending' && request && (
              <div className="text-center space-y-4" role="status">
                <div className="mx-auto w-14 h-14 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                  <Clock className="h-7 w-7 text-amber-600" aria-hidden="true" />
                </div>
                <p className="text-slate-800 leading-7">
                  בקשתך להצטרף כ<strong>{ROLE_TEXT[request.requested_role]}</strong> נשלחה למפקד המגמה.
                  <br />
                  ברגע שתאושר, המסך יעבור אוטומטית למערכת.
                </p>
                <p className="text-xs text-slate-600">אפשר לסגור את הדף ולחזור מאוחר יותר עם אותו חשבון Google.</p>
              </div>
            )}

            {phase === 'rejected' && request && (
              <div className="text-center space-y-4">
                <div className="mx-auto w-14 h-14 rounded-full bg-red-50 border border-red-200 flex items-center justify-center">
                  <XCircle className="h-7 w-7 text-red-600" aria-hidden="true" />
                </div>
                <p className="text-slate-800 leading-7">בקשת ההצטרפות כ{ROLE_TEXT[request.requested_role]} נדחתה.</p>
                {request.note && (
                  <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">״{request.note}״</p>
                )}
                <button
                  type="button"
                  onClick={() => { setKind('staff'); setStaffRole(request.requested_role); setPhase('form') }}
                  className="w-full min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm"
                >
                  הגשת בקשה מחדש
                </button>
              </div>
            )}

            {phase === 'form' && (
              <form onSubmit={submit} noValidate className="space-y-5">
                <fieldset>
                  <legend className={labelCls}>אני נרשם כ־</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { k: 'soldier' as const, t: 'חייל / משתמש', d: 'כניסה מיידית', Icon: UserRound },
                      { k: 'staff' as const, t: 'סגל', d: 'קצין או חונך · באישור', Icon: ShieldCheck },
                    ]).map(({ k, t, d, Icon }) => (
                      <label
                        key={k}
                        className={`cursor-pointer rounded-xl border-2 p-3 text-center transition-colors ${
                          kind === k ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                        <Icon className="h-5 w-5 mx-auto text-slate-700" aria-hidden="true" />
                        <span className="block text-sm font-bold text-slate-900 mt-1">{t}</span>
                        <span className="block text-[11px] text-slate-600">{d}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {kind === 'staff' && (
                  <fieldset>
                    <legend className={labelCls}>תפקיד</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(['admin', 'instructor'] as const).map((r) => (
                        <label
                          key={r}
                          className={`cursor-pointer min-h-[44px] rounded-lg border-2 flex items-center justify-center text-sm font-bold transition-colors ${
                            staffRole === r ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <input type="radio" name="staffRole" value={r} checked={staffRole === r} onChange={() => setStaffRole(r)} className="sr-only" />
                          {ROLE_TEXT[r]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                <div>
                  <label htmlFor="fullName" className={labelCls}>שם מלא</label>
                  <input id="fullName" required autoComplete="name" maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} className={input} />
                </div>

                <div>
                  <label htmlFor="personalId" className={labelCls}>מספר אישי</label>
                  <input
                    id="personalId" required inputMode="numeric" dir="ltr" maxLength={9} autoComplete="off"
                    value={personalId}
                    onChange={(e) => setPersonalId(e.target.value.replace(/\D/g, ''))}
                    className={`${input} text-right`}
                  />
                </div>

                <div>
                  <label htmlFor="phone" className={labelCls}>טלפון נייד</label>
                  <input
                    id="phone" required type="tel" inputMode="tel" dir="ltr" autoComplete="tel" maxLength={12}
                    placeholder="05XXXXXXXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={`${input} text-right`}
                  />
                </div>

                <div>
                  <label htmlFor="rank" className={labelCls}>
                    דרגה{kind === 'soldier' && <span className="font-normal text-slate-600"> (לא חובה)</span>}
                  </label>
                  <select id="rank" value={rank} onChange={(e) => setRank(e.target.value)} className={input} required={kind === 'staff'}>
                    <option value="">בחר דרגה</option>
                    {rankOptions
                      ? rankOptions.map((r) => <option key={r} value={r}>{r}</option>)
                      : IDF_RANK_GROUPS.map((g) => (
                          <optgroup key={g.label} label={g.label}>
                            {g.ranks.map((r) => <option key={r} value={r}>{r}</option>)}
                          </optgroup>
                        ))}
                  </select>
                </div>

                {error && (
                  <div className="text-red-700 text-sm bg-red-50 p-3 rounded-lg border border-red-200" role="alert">{error}</div>
                )}

                <p className="text-xs text-slate-600 leading-5">
                  ההרשמה מהווה אישור ל
                  <Link href="/privacy" className="text-blue-700 underline underline-offset-2">מדיניות הפרטיות</Link>
                  {' '}ול
                  <Link href="/terms" className="text-blue-700 underline underline-offset-2">תנאי השימוש</Link>.
                </p>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[44px] bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-sm rounded-lg transition-all shadow-lg"
                >
                  {saving ? 'שומר...' : kind === 'staff' ? 'שליחת בקשה לאישור' : 'סיום הרשמה וכניסה'}
                </button>
              </form>
            )}

            {phase !== 'loading' && (
              <div className="text-center mt-4">
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 text-sm text-slate-600 hover:text-blue-700 font-medium"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  יציאה והחלפת חשבון
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </>
  )
}
