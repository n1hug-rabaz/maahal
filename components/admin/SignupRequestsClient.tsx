'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { notify } from '@/lib/toast'
import { SIGNUP_SELECT, type SignupRequest } from '@/lib/signupRequests'
import Modal from '@/components/ui/Modal'
import CloseButton from '@/components/ui/CloseButton'
import {
  AlertTriangle, BadgeCheck, Bell, CheckCircle2, Clock, Hash, Inbox, Mail, Phone, Search,
  ShieldCheck, UserPlus, Users, XCircle,
} from 'lucide-react'

/**
 * בקשות הצטרפות של קצינים וחונכים שנרשמו עם Google.
 *
 * אישור יוצר את הפרופיל בתפקיד המבוקש ומוסיף את האדם לחיילי המגמה;
 * עד אז אין לו גישה לשום נתון. ההחלטה נאכפת במסד (decide_signup_request) —
 * כאן התור, החיפוש והחלון שמסביר מה בדיוק יקרה לפני שלוחצים.
 */

type Status = SignupRequest['status']
type RoleFilter = 'all' | SignupRequest['requested_role']
type Mode = 'view' | 'approve' | 'reject'

const ROLE: Record<SignupRequest['requested_role'], { text: string; badge: string; avatar: string }> = {
  admin: {
    text: 'קצין',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    avatar: 'bg-indigo-600',
  },
  instructor: {
    text: 'חונך',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    avatar: 'bg-sky-600',
  },
}

const STATUS_TABS: { k: Status; t: string; dot: string; empty: string }[] = [
  { k: 'pending', t: 'ממתינות', dot: 'bg-amber-500', empty: 'אין בקשות שממתינות לטיפול' },
  { k: 'approved', t: 'אושרו', dot: 'bg-emerald-500', empty: 'עדיין לא אושרו בקשות' },
  { k: 'rejected', t: 'נדחו', dot: 'bg-slate-400', empty: 'אין בקשות שנדחו' },
]

const REJECT_REASONS = [
  'המבקש אינו מוכר במגמה',
  'התפקיד המבוקש אינו נכון',
  'הפרטים שמולאו שגויים',
]

const ERRORS: Record<string, string> = {
  already_decided: 'הבקשה כבר טופלה על ידי מאשר אחר.',
  personal_id_taken: 'המספר האישי כבר רשום למשתמש אחר במערכת. מומלץ לדחות ולבקש מהמבקש לבדוק את הפרטים.',
  already_registered: 'למבקש כבר יש חשבון פעיל במערכת.',
  account_deleted: 'חשבון ה-Google של המבקש נמחק בינתיים.',
  not_allowed_role: 'אין לך הרשאה לאשר תפקיד זה.',
  not_allowed: 'אין לך הרשאה לטפל בבקשות הצטרפות.',
}

const STALE_HOURS = 24

/** תאריך ושעה לפי שעון ירושלים (לא לפי שעון המכשיר): 14/12/26 06:17 */
function dateTimeIL(iso: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date(iso)).map((x) => [x.type, x.value])
  )
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`
}

/** תאריך בתוך טקסט עברי — מבודד כדי שהספרות לא יתהפכו */
const When = ({ iso }: { iso: string }) => <bdi dir="ltr">{dateTimeIL(iso)}</bdi>

function timeAgo(iso: string): string {
  const min = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (min < 1) return 'עכשיו'
  if (min < 60) return `לפני ${min} דק׳`
  const h = Math.floor(min / 60)
  if (h < 24) return `לפני ${h} שע׳`
  const d = Math.floor(h / 24)
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`
}

const hoursSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 3_600_000

/** 0501234567 → 050-123-4567 */
const formatPhone = (p: string) => (/^05\d{8}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}` : p)

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('')

function Avatar({ r, size = 'md' }: { r: SignupRequest; size?: 'md' | 'lg' }) {
  const s = size === 'lg' ? 'w-14 h-14 text-lg' : 'w-11 h-11 text-sm'
  return (
    <span
      aria-hidden="true"
      className={`${s} ${ROLE[r.requested_role].avatar} shrink-0 rounded-full text-white font-bold flex items-center justify-center shadow-sm`}
    >
      {initials(r.full_name)}
    </span>
  )
}

function RoleBadge({ role }: { role: SignupRequest['requested_role'] }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${ROLE[role].badge}`}>
      {role === 'admin' ? <ShieldCheck className="h-3 w-3" aria-hidden="true" /> : <Users className="h-3 w-3" aria-hidden="true" />}
      {ROLE[role].text}
    </span>
  )
}

export default function SignupRequestsClient({ initial }: { initial: SignupRequest[] }) {
  const [rows, setRows] = useState<SignupRequest[]>(initial)
  const [tab, setTab] = useState<Status>('pending')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<SignupRequest | null>(null)
  const [mode, setMode] = useState<Mode>('view')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const focusId = useSearchParams().get('focus')

  async function load() {
    const { data } = await createClient()
      .from('signup_requests')
      .select(SIGNUP_SELECT)
      .order('created_at', { ascending: false })
    if (data) setRows(data as unknown as SignupRequest[])
  }

  useRealtimeTable('signup_requests', () => { void load() })

  // הגעה מהתראה: ?focus=<id> פותח את הבקשה
  useEffect(() => {
    if (!focusId) return
    const row = rows.find((r) => r.id === focusId)
    if (!row) return
    setTab(row.status)
    setSelected(row)
    setMode('view')
    window.history.replaceState({}, '', window.location.pathname)
  }, [focusId, rows])

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0 }
    rows.forEach((r) => { c[r.status] += 1 })
    return c
  }, [rows])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return rows
      .filter((r) => r.status === tab)
      .filter((r) => roleFilter === 'all' || r.requested_role === roleFilter)
      .filter((r) =>
        !q ||
        r.full_name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (digits.length > 0 && (r.personal_id.includes(digits) || r.phone.includes(digits)))
      )
      // ממתינות: הוותיקה ראשונה (מי שמחכה הכי הרבה). טופלו: האחרונה ראשונה.
      .sort((a, b) =>
        tab === 'pending'
          ? a.created_at.localeCompare(b.created_at)
          : (b.handled_at || b.created_at).localeCompare(a.handled_at || a.created_at)
      )
  }, [rows, tab, roleFilter, query])

  function open(r: SignupRequest, m: Mode) {
    setSelected(r); setMode(m); setNote(''); setError(null)
  }

  function close() {
    if (busy) return
    setSelected(null); setMode('view'); setNote(''); setError(null)
  }

  async function decide(approve: boolean) {
    if (!selected) return
    setBusy(true)
    setError(null)
    const { error: e } = await createClient().rpc('decide_signup_request', {
      p_request_id: selected.id,
      p_approve: approve,
      p_note: note.trim() || null,
    })
    setBusy(false)
    if (e) {
      const key = Object.keys(ERRORS).find((k) => e.message.includes(k))
      setError(key ? ERRORS[key] : 'הפעולה לא הושלמה. בדוק את החיבור ונסה שוב.')
      return
    }
    const status: Status = approve ? 'approved' : 'rejected'
    const now = new Date().toISOString()
    setRows((rs) => rs.map((r) => (r.id === selected.id ? { ...r, status, handled_at: now, note: note.trim() || null } : r)))
    notify(
      approve ? `${selected.full_name} אושר כ${ROLE[selected.requested_role].text}` : `הבקשה של ${selected.full_name} נדחתה`,
      approve ? 'החשבון פעיל, והמבקש קיבל התראה שהוא יכול להיכנס.' : 'המבקש יראה את הסיבה ויוכל להגיש בקשה מתוקנת.'
    )
    setSelected(null); setMode('view'); setNote('')
  }

  return (
    <div className="max-w-4xl mx-auto pb-24">
      {/* ── כותרת ── */}
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-sm">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">בקשות הצטרפות</h1>
            <p className="text-sm text-slate-600 mt-0.5">קצינים וחונכים שנרשמו עם Google ומחכים לאישור שלך</p>
          </div>
        </div>
        {counts.pending > 0 && (
          <span className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1.5 text-sm font-bold text-amber-800">
            <Bell className="h-4 w-4" aria-hidden="true" />
            {counts.pending} ממתינות
          </span>
        )}
      </header>

      {/* ── לשוניות מצב ── */}
      <div className="grid grid-cols-3 gap-2 mb-3" role="tablist" aria-label="מצב הבקשות">
        {STATUS_TABS.map((x) => (
          <button
            key={x.k}
            type="button"
            role="tab"
            aria-selected={tab === x.k}
            onClick={() => setTab(x.k)}
            className={`rounded-2xl border-2 px-3 py-3 text-center transition-all ${
              tab === x.k ? 'border-slate-900 bg-white shadow-sm' : 'border-transparent bg-white/70 hover:bg-white hover:border-slate-200'
            }`}
          >
            <p className="text-2xl font-black text-slate-900 leading-none">{counts[x.k]}</p>
            <p className="mt-1.5 text-xs font-semibold text-slate-600 flex items-center justify-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${x.dot}`} aria-hidden="true" />
              {x.t}
            </p>
          </button>
        ))}
      </div>

      {/* ── חיפוש וסינון ── */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <label className="relative flex-1">
          <span className="sr-only">חיפוש</span>
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש לפי שם, מספר אישי, טלפון או מייל"
            className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pr-9 pl-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </label>
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="סינון לפי תפקיד">
          {([['all', 'הכל'], ['admin', 'קצינים'], ['instructor', 'חונכים']] as const).map(([k, t]) => (
            <button
              key={k}
              type="button"
              aria-pressed={roleFilter === k}
              onClick={() => setRoleFilter(k)}
              className={`flex-1 sm:flex-none min-h-[36px] px-4 rounded-lg text-sm font-semibold transition-colors ${
                roleFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* ── רשימה ── */}
      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Inbox className="h-10 w-10 mx-auto text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            {query || roleFilter !== 'all' ? 'לא נמצאו בקשות שמתאימות לחיפוש' : STATUS_TABS.find((t) => t.k === tab)?.empty}
          </p>
          {tab === 'pending' && !query && roleFilter === 'all' && (
            <p className="mt-1 text-xs text-slate-600">כשקצין או חונך יירשמו, הבקשה תופיע כאן ותקבל התראה.</p>
          )}
        </div>
      ) : (
        <ul className="space-y-2.5" aria-label={`בקשות ${STATUS_TABS.find((t) => t.k === tab)?.t}`}>
          {visible.map((r) => {
            const stale = r.status === 'pending' && hoursSince(r.created_at) >= STALE_HOURS
            return (
              <li
                key={r.id}
                className={`rounded-2xl border bg-white p-4 shadow-sm transition-colors ${stale ? 'border-amber-300' : 'border-slate-200 hover:border-slate-300'}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => open(r, 'view')}
                    className="flex items-start gap-3 flex-1 min-w-0 text-right rounded-xl focus-visible:ring-2 focus-visible:ring-blue-500"
                    aria-label={`פרטי הבקשה של ${r.full_name}`}
                  >
                    <Avatar r={r} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900 truncate">{r.full_name}</span>
                        <RoleBadge role={r.requested_role} />
                        {stale && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[11px] font-bold">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            ממתינה מעל יום
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-xs text-slate-600">
                        {r.military_rank} · מ״א <span dir="ltr">{r.personal_id}</span> · <span dir="ltr">{formatPhone(r.phone)}</span>
                      </span>
                      <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {r.status === 'pending' ? (
                          <time dateTime={r.created_at} title={dateTimeIL(r.created_at)}>נשלחה {timeAgo(r.created_at)}</time>
                        ) : (
                          <span>
                            {r.status === 'approved' ? 'אושרה' : 'נדחתה'}
                            {r.handler?.full_name ? ` ע״י ${r.handler.full_name}` : ''}
                            {r.handled_at && <> · <When iso={r.handled_at} /></>}
                          </span>
                        )}
                      </span>
                      {r.status !== 'pending' && r.note && (
                        <span className="mt-1.5 block text-xs text-slate-700 bg-slate-50 rounded-lg px-2 py-1 truncate">״{r.note}״</span>
                      )}
                    </span>
                  </button>

                  {r.status === 'pending' ? (
                    <div className="flex gap-2 sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => open(r, 'approve')}
                        className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        אישור
                      </button>
                      <button
                        type="button"
                        onClick={() => open(r, 'reject')}
                        className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-red-50 hover:border-red-300 hover:text-red-700 text-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        דחייה
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`self-start sm:self-center shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                        r.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {r.status === 'approved' ? <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                      {r.status === 'approved' ? 'אושר' : 'נדחה'}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* ── חלון בקשה: פרטים / אישור / דחייה ── */}
      <Modal open={!!selected} onClose={close} label={selected ? `בקשת הצטרפות של ${selected.full_name}` : 'בקשת הצטרפות'} zIndex={70}>
        {selected && (
          <div className="relative w-full max-w-lg rounded-3xl bg-white shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center gap-3 px-5 pt-5 pb-4 border-b border-slate-100">
              <Avatar r={selected} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-slate-900 truncate">{selected.full_name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <RoleBadge role={selected.requested_role} />
                  <span className="text-xs text-slate-600">{selected.military_rank}</span>
                </div>
              </div>
              <CloseButton onClick={close} className="shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100" />
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <dl className="grid grid-cols-2 gap-3">
                {([
                  ['מספר אישי', selected.personal_id, Hash, true],
                  ['טלפון', formatPhone(selected.phone), Phone, true],
                  ['דרגה', selected.military_rank, ShieldCheck, false],
                  ['נשלחה', dateTimeIL(selected.created_at), Clock, true],
                  ['חשבון Google', selected.email, Mail, true],
                ] as const).map(([k, v, Icon, ltr]) => (
                  <div key={k} className={`rounded-xl bg-slate-50 px-3 py-2.5 ${k === 'חשבון Google' ? 'col-span-2' : ''}`}>
                    <dt className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {k}
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold text-slate-900 break-all">
                      {ltr ? <bdi dir="ltr">{v}</bdi> : v}
                    </dd>
                  </div>
                ))}
              </dl>

              {selected.status !== 'pending' && (
                <div className={`rounded-xl border p-3 text-sm ${selected.status === 'approved' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                  <p className="font-bold">
                    {selected.status === 'approved' ? 'הבקשה אושרה' : 'הבקשה נדחתה'}
                    {selected.handler?.full_name ? ` ע״י ${selected.handler.full_name}` : ''}
                    {selected.handled_at && <> · <When iso={selected.handled_at} /></>}
                  </p>
                  {selected.note && <p className="mt-1">״{selected.note}״</p>}
                </div>
              )}

              {selected.status === 'pending' && mode === 'view' && (
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMode('approve')}
                    className="flex-1 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    אישור הצטרפות
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('reject')}
                    className="min-h-[48px] px-5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-red-50 hover:border-red-300 hover:text-red-700"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    דחייה
                  </button>
                </div>
              )}

              {selected.status === 'pending' && mode === 'approve' && (
                <section aria-label="אישור ההצטרפות" className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                  <p className="text-sm font-bold text-emerald-900">מה יקרה כשתאשר:</p>
                  <ul className="space-y-2 text-sm text-slate-800">
                    {[
                      `ייפתח ל${selected.full_name} חשבון בתפקיד ${ROLE[selected.requested_role].text}, עם ההרשאות של התפקיד.`,
                      'הוא יתווסף לחיילי המגמה, תחת הפיקוד שלך. אפשר לשנות במסך חיילי המגמה.',
                      'הוא יקבל התראה, ויוכל להיכנס מיד עם חשבון ה-Google שלו.',
                    ].map((t) => (
                      <li key={t} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                        {t}
                      </li>
                    ))}
                  </ul>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">הערה פנימית (לא חובה)</span>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={300}
                      rows={2}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                  </label>
                </section>
              )}

              {selected.status === 'pending' && mode === 'reject' && (
                <section aria-label="דחיית הבקשה" className="rounded-2xl border-2 border-red-200 bg-red-50/60 p-4 space-y-3">
                  <p className="text-sm font-bold text-red-900">סיבת הדחייה</p>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="סיבות נפוצות">
                    {REJECT_REASONS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={note === t}
                        onClick={() => setNote(t)}
                        className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                          note === t ? 'border-red-600 bg-red-600 text-white' : 'border-red-200 bg-white text-red-800 hover:bg-red-100'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">או כתוב סיבה אחרת</span>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={300}
                      rows={2}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500"
                    />
                  </label>
                  <p className="text-xs text-slate-600">המבקש יראה את הסיבה, ויוכל לתקן ולהגיש בקשה חדשה.</p>
                </section>
              )}

              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 flex items-start gap-2" role="alert">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  {error}
                </p>
              )}
            </div>

            {selected.status === 'pending' && mode !== 'view' && (
              <div className="flex gap-2 px-5 py-4 border-t border-slate-100 bg-slate-50/70">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide(mode === 'approve')}
                  className={`flex-1 min-h-[48px] rounded-xl text-white font-bold text-sm disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {mode === 'approve' ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <XCircle className="h-4 w-4" aria-hidden="true" />}
                  {busy ? 'שומר...' : mode === 'approve' ? `אשר את ${selected.full_name.split(' ')[0]}` : 'דחה את הבקשה'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setMode('view'); setError(null) }}
                  className="min-h-[48px] px-5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100"
                >
                  חזרה
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
