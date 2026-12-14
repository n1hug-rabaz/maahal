'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { notify } from '@/lib/toast'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { KeyRound, Clock, CheckCircle2, XCircle, User, ShieldCheck, Copy } from 'lucide-react'

/**
 * איפוסי סיסמה.
 *
 * אין מייל במערכת, ולכן איפוס הוא בקשה אנושית: המשתמש מוסר קוד מזהה וטלפון,
 * המערכת מאמתת, ומפקד המגמה או מגמת הרבנות מטפלים. המסך הזה הוא התור.
 *
 * שלוש לשוניות: ממתין / טופל / נדחה. לחיצה על בקשה פותחת את הפרופיל המלא,
 * כדי שהמטפל יראה מי האדם לפני שהוא נוגע בסיסמה שלו.
 */

export interface ResetRequest {
  id: string
  user_id: string | null
  phone: string
  personal_code: string
  status: 'pending' | 'done' | 'rejected'
  note: string | null
  created_at: string
  handled_at: string | null
}

export interface Profile {
  id: string
  full_name: string | null
  personal_id: string | null
  phone: string | null
  military_rank: string | null
  military_role: string | null
  unit_symbol: string | null
  role: string | null
}

const hoursSince = (iso: string) =>
  Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)

const dateTimeIL = (iso: string) => {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`
}

export interface PasswordResetsInitial {
  rows: ResetRequest[]
  profiles: Record<string, Profile>
}

export default function PasswordResetsClient({ initial }: { initial: PasswordResetsInitial }) {
  const [rows, setRows] = useState<ResetRequest[]>(initial.rows)
  const [profiles, setProfiles] = useState<Record<string, Profile>>(initial.profiles)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'pending' | 'done' | 'rejected'>('pending')
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const searchParams = useSearchParams()
  const focusId = searchParams.get('focus')
  const [selected, setSelected] = useState<ResetRequest | null>(null)
  const [confirm, setConfirm] = useState<'done' | 'rejected' | null>(null)
  const [newPassword, setNewPassword] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  // עדכון בזמן אמת — כל שינוי בטבלה מרענן את התור בלי רענון דף
  useRealtimeTable('password_reset_requests', () => { void load() })

  async function load() {
    const supabase = createClient()
    const { data, error: e } = await supabase
      .from('password_reset_requests')
      .select('id,user_id,phone,personal_code,status,note,created_at,handled_at')
      .order('created_at', { ascending: false })
    if (e) { setError(e.message); setLoading(false); return }

    const list = (data || []) as ResetRequest[]
    setRows(list)

    const ids = Array.from(new Set(list.map((r) => r.user_id).filter(Boolean))) as string[]
    if (ids.length) {
      const { data: ps } = await supabase
        .from('users')
        .select('id,full_name,personal_id,phone,military_rank,military_role,unit_symbol,role')
        .in('id', ids)
      setProfiles(Object.fromEntries(((ps || []) as Profile[]).map((p) => [p.id, p])))
    }
    setLoading(false)
  }

  // הנתונים הגיעו מהשרת עם העמוד; מרעננים רק כשיש שינוי חי
  const skipFirstLoad = useRef(true)
  useEffect(() => {
    if (skipFirstLoad.current) { skipFirstLoad.current = false; return }
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ESC סוגר את כרטיס הבקשה
  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setSelected(null); setConfirm(null); setNewPassword(null) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [selected])


  const counts = useMemo(() => ({
    pending: rows.filter((r) => r.status === 'pending').length,
    done: rows.filter((r) => r.status === 'done').length,
    rejected: rows.filter((r) => r.status === 'rejected').length,
  }), [rows])

  // התראת בקשת איפוס: ?focus=<id> — עובר ללשונית הנכונה, גולל ומדגיש.
  useEffect(() => {
    if (!focusId || !rows.length) return
    const row = rows.find((r) => r.id === focusId)
    if (!row) return
    setTab(row.status)
    setHighlightId(row.id)
    let tries = 0
    const iv = setInterval(() => {
      const el = document.querySelector(`[data-reset-id="${row.id}"]`)
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); clearInterval(iv); return }
      if (++tries > 20) clearInterval(iv)
    }, 300)
    const t = setTimeout(() => {
      setHighlightId(null)
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, '', window.location.pathname)
      }
    }, 8000)
    return () => { clearInterval(iv); clearTimeout(t) }
  }, [focusId, rows])

  const visible = useMemo(() => rows.filter((r) => r.status === tab), [rows, tab])

  async function decide(id: string, status: 'done' | 'rejected') {
    setBusy(true)
    const supabase = createClient()
    if (status === 'rejected') {
      await supabase.rpc('reject_password_reset', { p_request_id: id })
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: 'rejected', handled_at: new Date().toISOString() } : r)))
      setBusy(false)
      setSelected(null); setConfirm(null)
      return
    }
    // איפוס אמיתי: סיסמה חדשה, ניתוק סשנים וחובת החלפה — במסד
    const { data, error: e } = await supabase.rpc('approve_password_reset', { p_request_id: id })
    setBusy(false)
    const res = data as { ok: boolean; password?: string } | null
    if (!e && res?.ok && res.password) {
      setNewPassword(res.password)
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: 'done', handled_at: new Date().toISOString() } : r)))
      setConfirm(null)
    }
  }

  if (loading) return <div className="max-w-4xl mx-auto"><LoadingCards /></div>
  if (error) return <div className="max-w-4xl mx-auto"><ErrorNote message={error} /></div>

  const card = 'bg-white rounded-2xl border border-slate-200 p-4'
  const label = 'text-[11px] font-bold text-slate-600'

  return (
    <>
    <div className="max-w-4xl mx-auto pb-24">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <KeyRound className="h-6 w-6 text-slate-700" />
            איפוסי סיסמה
          </h1>
          <p className="text-sm text-slate-600 mt-1">בקשות של משתמשים שאינם מצליחים להתחבר</p>
        </div>
        {counts.pending > 0 && (
          <span className="shrink-0 inline-flex items-center justify-center min-w-[28px] h-[28px] px-2 rounded-full bg-amber-500 text-white text-sm font-bold">
            {counts.pending}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        {([
          { k: 'pending' as const, n: counts.pending, t: 'ממתין', c: 'bg-amber-500' },
          { k: 'done' as const, n: counts.done, t: 'טופל', c: 'bg-emerald-500' },
          { k: 'rejected' as const, n: counts.rejected, t: 'נדחה', c: 'bg-slate-400' },
        ]).map((x) => (
          <button
            key={x.k}
            type="button"
            onClick={() => setTab(x.k)}
            className={`rounded-xl border-2 px-3 py-3 text-center transition-colors ${
              tab === x.k ? 'border-slate-800 bg-slate-50' : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <p className="text-xl font-bold text-slate-900">{x.n}</p>
            <p className="text-[11px] font-semibold text-slate-600 flex items-center justify-center gap-1">
              <span className={`w-1.5 h-1.5 rounded-full ${x.c}`} />
              {x.t}
            </p>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className={`${card} text-center py-10`}>
          <p className="text-sm text-slate-600">
            {tab === 'pending' ? 'אין בקשות ממתינות' : tab === 'done' ? 'אין בקשות שטופלו' : 'אין בקשות שנדחו'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((r) => {
            const p = r.user_id ? profiles[r.user_id] : null
            const hrs = hoursSince(r.created_at)
            return (
              <button
                key={r.id}
                type="button"
                data-reset-id={r.id}
                onClick={() => { setSelected(r); setConfirm(null); setNewPassword(null) }}
                className={`w-full text-right ${card} transition-colors ${
                  highlightId === r.id ? 'border-blue-400 ring-2 ring-blue-300 bg-blue-50/40' : 'hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 truncate">{p?.full_name || 'משתמש לא מזוהה'}</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      קוד {r.personal_code}
                      {p?.unit_symbol ? ` · ${p.unit_symbol}` : ''}
                    </p>
                    {r.note && <p className="text-[11px] text-slate-600 mt-1.5 truncate">״{r.note}״</p>}
                  </div>
                  <div className="text-left shrink-0">
                    <p className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {r.status === 'pending' ? `${hrs}ש׳` : dateTimeIL(r.created_at).slice(0, 5)}
                    </p>
                    <p className="text-[10px] text-slate-600 mt-0.5">{dateTimeIL(r.created_at)}</p>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* פרופיל מלא + טיפול */}
      {selected && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm md:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="פרטי בקשת איפוס"
          onMouseDown={(e) => { if (e.target === e.currentTarget) { setSelected(null); setConfirm(null); setNewPassword(null) } }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="relative bg-gradient-to-l from-slate-800 to-slate-900 px-5 py-4">
              <button
                type="button"
                onClick={() => { setSelected(null); setConfirm(null) }}
                aria-label="סגירה"
                className="absolute top-3 left-3 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                ✕
              </button>
              <p className="text-white font-bold text-base">בקשת איפוס סיסמה</p>
              <p className="text-[11px] text-slate-300 mt-0.5">{dateTimeIL(selected.created_at)}</p>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {(() => {
                const p = selected.user_id ? profiles[selected.user_id] : null
                return (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-10 h-10 rounded-full bg-slate-800 text-white flex items-center justify-center">
                          <User className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{p?.full_name || '—'}</p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {[p?.military_rank, p?.military_role].filter(Boolean).join(' · ') || '—'}
                          </p>
                        </div>
                      </div>
                      <dl className="space-y-2.5 text-[11px]">
                        <div>
                          <dt className="block text-[10px] font-bold text-slate-600 mb-0.5">קוד מזהה</dt>
                          <dd className="block font-bold text-slate-900" dir="ltr">{p?.personal_id || selected.personal_code}</dd>
                        </div>
                        <div>
                          <dt className="block text-[10px] font-bold text-slate-600 mb-0.5">טלפון במסד</dt>
                          <dd className="block font-bold text-slate-900" dir="ltr">{p?.phone || '—'}</dd>
                        </div>
                        <div>
                          <dt className="block text-[10px] font-bold text-slate-600 mb-0.5">טלפון בבקשה</dt>
                          <dd className={`block font-bold ${p?.phone && p.phone.trim() === selected.phone.trim() ? 'text-green-700' : 'text-red-700'}`} dir="ltr">{selected.phone}</dd>
                        </div>
                        <div>
                          <dt className="block text-[10px] font-bold text-slate-600 mb-0.5">סימול יחידה</dt>
                          <dd className="block font-bold text-slate-900">{p?.unit_symbol || '—'}</dd>
                        </div>
                      </dl>
                    </div>

                    {selected.note && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                        <p className={label}>הערת המשתמש</p>
                        <p className="text-xs text-slate-800 leading-5 mt-1">{selected.note}</p>
                      </div>
                    )}

                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-start gap-2">
                      <ShieldCheck className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                      <p className="text-[11px] text-slate-600 leading-5">
                        לפני איפוס — ודא שהמבקש הוא בעל החשבון. הטלפון בבקשה מוצג מול הטלפון שבמסד.
                      </p>
                    </div>

                    {newPassword ? (
                      <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center">
                        <p className="text-xs font-bold text-emerald-900 mb-1">הסיסמה אופסה</p>
                        <p className="text-2xl font-black tracking-[0.3em] text-slate-900 my-2" dir="ltr">{newPassword}</p>
                        <p className="text-[11px] text-emerald-800 leading-5 mb-3">
                          העבר אותה למשתמש בטלפון. היא מוצגת פעם אחת בלבד ואינה נשמרת במערכת.
                          בכניסה הבאה הוא יידרש להחליף אותה.
                        </p>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(newPassword)
                              setCopied(true)
                            } catch {
                              // דפדפן בלי הרשאת לוח — המשתמש יעתיק ידנית
                              setCopied(false)
                            }
                            setNewPassword(null)
                            setSelected(null)
                            notify(
                              'הסיסמה הועתקה ללוח.',
                              'הסיסמה נמסרת למשתמש שלחשבונו בוצע האיפוס בלבד, בערוץ אישי. אין להעביר אותה לאדם אחר, לצרף לקבוצה או לשמור אותה במערכת. המשתמש יידרש להחליף אותה בכניסה הבאה.'
                            )
                          }}
                          className="w-full min-h-[48px] rounded-xl text-white font-bold text-sm inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 transition-colors"
                        >
                          <Copy className="h-4 w-4" />
                          העתק סיסמה וסגור
                        </button>
                      </div>
                    ) : selected.status === 'pending' ? (
                      confirm === null ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirm('done')}
                            className="flex-1 min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            אפס סיסמה
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirm('rejected')}
                            className="min-h-[48px] px-4 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
                          >
                            <XCircle className="h-4 w-4" />
                            דחה
                          </button>
                        </div>
                      ) : (
                        <div className={`rounded-xl border-2 p-3 ${confirm === 'done' ? 'border-slate-800 bg-slate-50' : 'border-red-300 bg-red-50'}`}>
                          <p className="text-xs font-bold text-slate-900 mb-1">
                            {confirm === 'done' ? `לאפס סיסמה ל${p?.full_name || 'משתמש'}?` : `לדחות את הבקשה של ${p?.full_name || 'משתמש'}?`}
                          </p>
                          <p className="text-[11px] text-slate-600 leading-5 mb-3">
                            {confirm === 'done'
                              ? 'הפעולה נרשמת בשמך. הסיסמה החדשה תימסר למשתמש ישירות.'
                              : 'המשתמש יישאר בלי סיסמה עד שיפנה שוב.'}
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => { decide(selected.id, confirm); setConfirm(null) }}
                              className={`flex-1 min-h-[44px] rounded-xl text-white font-bold text-sm ${
                                confirm === 'done' ? 'bg-slate-900 hover:bg-slate-800' : 'bg-red-600 hover:bg-red-700'
                              }`}
                            >
                              {confirm === 'done' ? 'כן, אפס סיסמה' : 'כן, דחה'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirm(null)}
                              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm"
                            >
                              ביטול
                            </button>
                          </div>
                        </div>
                      )
                    ) : (
                      <p className="text-center text-xs font-bold text-slate-600 py-2">
                        {selected.status === 'done' ? 'הבקשה טופלה' : 'הבקשה נדחתה'}
                      </p>
                    )}
                  </div>
                )
              })()}
            </div>
          </div>
        </div>
      )}
    </div>

    </>
  )
}
