'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useUserData } from '@/lib/hooks/useUserData'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import GreetingBlock from '@/components/dashboard/GreetingBlock'
import LiveTrainingBanner from '@/components/dashboard/LiveTrainingBanner'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import {
  CalendarDays, Users, ClipboardCheck, BookOpen, ArrowLeft,
  ShieldAlert, Clock, MapPin, UserCheck,
} from 'lucide-react'
import { trainingHref } from '@/lib/trainingLinks'
import QuickActionTile from '@/components/dashboard/QuickActionTile'
import { loadOfficerData, loadOfficerAssignments, loadOfficerRequests, type OfficerData } from '@/lib/dashboard/roleData'

/**
 * דאשבורד קצין.
 *
 * לקצין אין הרשאת אישור — הוא לא מחליט על בקשות. התפקיד שלו הוא
 * בשטח: הוא מגיע לאימונים שאליהם שובץ, והוא מכיר את החיילים.
 * לכן הדאשבורד שלו עונה על "מה מחכה לי" ולא על "מה ממתין להחלטה".
 *
 * אותו עיצוב של שני הדאשבורדים האחרים: אייקונים צבעוניים, גוש
 * חריגות עם קישור לטיפול, פיזור ופעולות. אף מדד לא מופיע פעמיים.
 */

interface Assignment { id: string; request_id: string; user_id: string; assignment_role: string }
interface RequestRow {
  id: string
  status: string
  created_at: string
  request_data: Record<string, unknown> | null
}
interface UserRow { id: string; full_name: string | null; unit_symbol: string | null }

const ZONE_HE: Record<string, string> = { south: 'דרום', north: 'צפון', center: 'מרכז', home: 'העורף' }
const LOC_HE: Record<string, string> = {
  field: 'שטח', simulator: 'סימולטור', base: 'בסיס', classroom: 'כיתה',
  shooting: 'מטווח', urban: 'שטח בנוי', mal: 'מא״ל', base_area: 'מתחם בסיס',
}

const dateIL = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** מתי האימון, במילים — "היום", "מחר", "בעוד 5 ימים" */
function whenLabel(iso: string | null): { text: string; urgent: boolean } {
  if (!iso) return { text: 'ללא תאריך', urgent: false }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const d = new Date(iso)
  d.setHours(0, 0, 0, 0)
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000)
  if (days < 0) return { text: 'עבר', urgent: false }
  if (days === 0) return { text: 'היום', urgent: true }
  if (days === 1) return { text: 'מחר', urgent: true }
  if (days <= 7) return { text: `בעוד ${days} ימים`, urgent: days <= 2 }
  return { text: dateIL(iso), urgent: false }
}

export default function OfficerHome({
  fullName, militaryRank, militaryRole, initial,
}: {
  fullName?: string
  militaryRank?: string
  militaryRole?: string
  /** נתוני השרת — מגיעים עם העמוד, ולכן אין סבב בקשות בטעינה ראשונה */
  initial?: OfficerData
}) {
  const { loaded } = useUserData()
  const [uid, setUid] = useState<string | null>(initial?.uid ?? null)
  const [assignments, setAssignments] = useState<Assignment[]>((initial?.assignments ?? []) as Assignment[])
  const [requests, setRequests] = useState<RequestRow[]>((initial?.requests ?? []) as RequestRow[])
  const [users, setUsers] = useState<UserRow[]>((initial?.users ?? []) as UserRow[])
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(initial?.error ?? null)

  async function load() {
    const data = await loadOfficerData(createClient())
    setUid(data.uid)
    if (data.error) { setError(data.error); setLoading(false); return }
    setAssignments(data.assignments as Assignment[])
    setRequests(data.requests as RequestRow[])
    setUsers(data.users as UserRow[])
    setLoading(false)
  }

  useEffect(() => {
    if (!loaded) return
    if (initial) return // הנתונים כבר כאן
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  // עדכון חי — כל טבלה מרעננת רק את הפרוסה שלה
  useRealtimeTable('training_assignments', async () => {
    const slice = await loadOfficerAssignments(createClient())
    if (slice.error) { setError(slice.error); return }
    setAssignments(slice.rows as Assignment[])
  })
  useRealtimeTable('training_requests', async () => {
    const slice = await loadOfficerRequests(createClient())
    if (slice.error) { setError(slice.error); return }
    setRequests(slice.rows as RequestRow[])
  })

  const model = useMemo(() => {
    const myAssignments = assignments.filter((a) => a.user_id === uid)
    const byRequest = new Map(requests.map((r) => [r.id, r]))

    const myTrainings = myAssignments
      .map((a) => {
        const req = byRequest.get(a.request_id)
        if (!req) return null
        const data = req.request_data || {}
        const times = data.times as { date?: string }[] | undefined
        const date = times?.[0]?.date ?? null
        return {
          id: req.id,
          role: a.assignment_role === 'officer' ? 'קצין אימון' : 'חונך',
          place: LOC_HE[String(data.locationType || '')] || 'לא צוין',
          unitCode: String(data.unitCode || '—'),
          zone: ZONE_HE[String(data.zone || '')] || 'ללא גזרה',
          date,
          when: whenLabel(date),
        }
      })
      .filter(Boolean) as {
        id: string; role: string; place: string; unitCode: string; zone: string
        date: string | null
        when: { text: string; urgent: boolean }
      }[]

    const soon = myTrainings
      .filter((t) => t.date && t.when.text !== 'עבר')
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))

    const thisWeek = soon.filter((t) => ['היום', 'מחר'].includes(t.when.text) || /בעוד [1-7] ימים/.test(t.when.text))

    const zones = new Map<string, number>()
    for (const t of myTrainings) zones.set(t.zone, (zones.get(t.zone) || 0) + 1)
    const byZone = Array.from(zones.entries()).sort((a, b) => b[1] - a[1])

    // הצוות שאיתו הוא מאמן — מי שמופיע באותן בקשות
    const myRequestIds = new Set(myTrainings.map((t) => t.id))
    const names = new Map(users.map((u) => [u.id, u.full_name || '—']))
    const colleaguesMap = new Map<string, { name: string; roles: Set<string> }>()
    for (const a of assignments) {
      if (!myRequestIds.has(a.request_id) || a.user_id === uid) continue
      const name = names.get(a.user_id) || '—'
      if (name === '—') continue
      if (!colleaguesMap.has(a.user_id)) colleaguesMap.set(a.user_id, { name, roles: new Set() })
      colleaguesMap.get(a.user_id)!.roles.add(a.assignment_role === 'officer' ? 'קצין' : 'חונך')
    }
    const colleagues = Array.from(colleaguesMap.values())
      .map((c) => ({ name: c.name, role: Array.from(c.roles).join(' · ') }))
      .sort((a, b) => a.name.localeCompare(b.name))

    return {
      myTrainings, soon, thisWeek, byZone, colleagues,
      topZone: byZone[0] ?? null,
      stats: {
        assignments: myTrainings.length,
        week: thisWeek.length,
        colleagues: colleagues.length,
      },
      urgentToday: myTrainings.filter((t) => t.when.text === 'היום'),
    }
  }, [assignments, requests, users, uid])

  if (loading) return <LoadingCards />
  if (error) return <ErrorNote message={error} />

  const card = 'bg-white rounded-2xl border border-slate-200 p-4'
  const label = 'text-[11px] font-bold text-slate-600'

  return (
    <div className="max-w-4xl mx-auto space-y-4 pb-24">
      <GreetingBlock fullName={fullName} militaryRank={militaryRank} militaryRole={militaryRole} />

      <LiveTrainingBanner canClose initial={initial?.live} />

      {/* 1. האימונים שלי */}
      <div className="bg-white rounded-2xl border-2 border-blue-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-blue-600" />
            האימונים שאתה משובץ אליהם
            {model.soon.length > 0 && (
              <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold">
                {model.soon.length}
              </span>
            )}
          </h2>
          <Link href="/my-trainings" className="text-xs font-bold text-slate-700 inline-flex items-center gap-1 min-h-[44px] px-1">
            הכול <ArrowLeft className="h-3 w-3" />
          </Link>
        </div>

        {model.soon.length === 0 ? (
          <p className="text-sm text-slate-600">אין אימונים משובצים לפניך</p>
        ) : (
          <div className="space-y-2">
            {model.soon.slice(0, 4).map((t) => (
              <Link
                key={t.id}
                href={trainingHref(t.id)}
                prefetch={false}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 min-h-[44px] ${
                  t.when.urgent ? 'bg-amber-50 border border-amber-200' : 'bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <CalendarDays className={`h-4 w-4 shrink-0 ${t.when.urgent ? 'text-amber-600' : 'text-blue-500'}`} />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900 truncate">{t.role} · {t.place}</span>
                    <span className="block text-[11px] text-slate-600 truncate flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {t.unitCode !== '—' ? `יחידה ${t.unitCode} · ` : ''}{t.date ? dateIL(t.date) : 'תאריך טרם נקבע'}
                    </span>
                  </span>
                </span>
                <span className={`text-[11px] font-bold shrink-0 mr-2 ${t.when.urgent ? 'text-amber-700' : 'text-slate-600'}`}>
                  {t.when.text}
                </span>
              </Link>
            ))}
            {model.soon.length > 4 && (
              <p className="text-[11px] text-slate-600 pr-1">ועוד {model.soon.length - 4} אימונים</p>
            )}
          </div>
        )}
      </div>

      {/* 2. מצב */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={card}>
          <ClipboardCheck className="h-5 w-5 text-blue-500 mb-2" />
          <p className={label}>שיבוצים פעילים</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.assignments}</p>
        </div>
        <div className={card}>
          <Clock className="h-5 w-5 text-amber-500 mb-2" />
          <p className={label}>אימונים השבוע</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.week}</p>
        </div>
        <div className={card}>
          <Users className="h-5 w-5 text-slate-600 mb-2" />
          <p className={label}>עמיתים לאימון</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.colleagues}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">באותם אימונים</p>
        </div>
        <div className={card}>
          <UserCheck className="h-5 w-5 text-emerald-500 mb-2" />
          <p className={label}>האימון הקרוב</p>
          <p className="text-2xl font-bold text-slate-900">
            {model.soon[0]?.date ? dateIL(model.soon[0].date) : '—'}
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">{model.soon[0]?.when.text || 'אין אימון'}</p>
        </div>
      </div>

      {/* 3. חריגות */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-amber-500" />
          לתשומת לבך
        </h2>
        <div className="space-y-2">
          {[
            { n: model.urgentToday.length, t: 'אימון היום — ודא שאתה מגיע', href: '/my-trainings', always: false },
            { n: Math.max(0, model.stats.week - model.urgentToday.length), t: 'אימונים בשבוע הקרוב', href: '/my-trainings', always: false },
            { n: 0, t: 'הלומדות שלי', href: '/lectures', always: true },
          ].map((x) => (
            <Link
              key={x.t}
              href={x.href}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 min-h-[44px] border transition-colors ${
                x.n > 0 && !x.always ? 'bg-amber-50 border-amber-200 hover:bg-amber-100' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="text-xs font-semibold text-slate-800">{x.t}</span>
              <span className="flex items-center gap-2">
                {!x.always && <span className={`text-sm font-bold ${x.n > 0 ? 'text-amber-700' : 'text-slate-700'}`}>{x.n}</span>}
                <ArrowLeft className="h-3.5 w-3.5 text-slate-600" />
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* 4. פיזור */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
          <MapPin className="h-4 w-4 text-slate-600" />
          איפה אתה מאמן
        </h2>
        <p className="text-[11px] text-slate-600 mb-3">
          {model.topZone ? `רוב האימונים שלך: ${model.topZone[0]} — ${model.topZone[1]}` : 'אין נתונים להצגה'}
        </p>
        {model.byZone.length > 0 && (
          <div className="space-y-2">
            {model.byZone.map(([zone, n]) => (
              <div key={zone} className="flex items-center gap-2">
                <span className="text-[11px] text-slate-600 w-16 shrink-0 truncate">{zone}</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-blue-500"
                    style={{ width: `${Math.round((n / Math.max(model.stats.assignments, 1)) * 100)}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-slate-700 w-6 text-left">{n}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. הצוות שאיתך */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
          <Users className="h-4 w-4 text-slate-600" />
          הצוות שאיתך באימונים
        </h2>
        <p className="text-[11px] text-slate-600 mb-3">
          {model.colleagues.length === 0 ? 'אין שיבוצים משותפים' : `${model.colleagues.length} אנשים משובצים לאותם אימונים`}
        </p>
        {model.colleagues.length > 0 && (
          <div className="space-y-1.5">
            {model.colleagues.slice(0, 6).map((c) => (
              <div key={c.name} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-xs font-semibold text-slate-800">{c.name}</span>
                <span className="text-[10px] font-bold text-slate-600 bg-white border border-slate-200 rounded-full px-2 py-0.5">{c.role}</span>
              </div>
            ))}
            {model.colleagues.length > 6 && (
              <p className="text-[11px] text-slate-600 pr-1">ועוד {model.colleagues.length - 6}</p>
            )}
          </div>
        )}
      </div>

      {/* 6. פעולות */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { href: '/my-trainings', label: 'השיבוצים שלי', icon: ClipboardCheck },
          { href: '/soldiers', label: 'חיילי המגמה', icon: Users },
          { href: '/trainings', label: 'תפריט אימונים', icon: CalendarDays },
          { href: '/lectures', label: 'לומדות', icon: BookOpen },
        ].map((a) => (
          <QuickActionTile key={a.href} {...a} />
        ))}
      </div>
    </div>
  )
}
