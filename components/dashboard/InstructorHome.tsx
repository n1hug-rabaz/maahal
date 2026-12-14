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
  CalendarDays, ClipboardCheck, BookOpen, Users, ArrowLeft,
  ShieldAlert, MapPin, Star, Map as MapIcon,
} from 'lucide-react'
import { trainingHref } from '@/lib/trainingLinks'
import {
  loadInstructorData, loadInstructorAssignments, loadInstructorRequests, type InstructorData,
} from '@/lib/dashboard/roleData'

/**
 * דאשבורד חונך.
 *
 * החונך הוא מי שמעביר את האימון בפועל. אין לו הרשאות ניהוליות ואין לו
 * בקשות לאשר — העבודה שלו היא להיות במקום הנכון בזמן הנכון, לדעת
 * שהוא החונך המוביל או לא, ולדעת מה קורה עם החיילים.
 *
 * אותו עיצוב של שלושת הדאשבורדים האחרים, בתוכן של חונך.
 */

interface Assignment { id: string; request_id: string; user_id: string; assignment_role: string; is_lead_instructor: boolean }
interface RequestRow { id: string; status: string; created_at: string; completed_at?: string | null; closed_at?: string | null; request_data: Record<string, unknown> | null }
interface UserRow { id: string; full_name: string | null }

const LOC_HE: Record<string, string> = {
  field: 'שטח', simulator: 'סימולטור', base: 'בסיס', classroom: 'כיתה',
  shooting: 'מטווח', urban: 'שטח בנוי', mal: 'מא״ל', base_area: 'מתחם בסיס',
}
const ZONE_HE: Record<string, string> = { south: 'דרום', north: 'צפון', center: 'מרכז', home: 'העורף' }

const dateIL = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

function whenLabel(iso: string | null): { text: string; urgent: boolean; past: boolean } {
  if (!iso) return { text: 'ללא תאריך', urgent: false, past: false }
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const d = new Date(iso); d.setHours(0, 0, 0, 0)
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000)
  if (days < 0) return { text: 'הסתיים', urgent: false, past: true }
  if (days === 0) return { text: 'היום', urgent: true, past: false }
  if (days === 1) return { text: 'מחר', urgent: true, past: false }
  if (days <= 7) return { text: `בעוד ${days} ימים`, urgent: days <= 2, past: false }
  return { text: dateIL(iso), urgent: false, past: false }
}

export default function InstructorHome({
  fullName, militaryRank, militaryRole, initial,
}: {
  fullName?: string
  militaryRank?: string
  militaryRole?: string
  /** נתוני השרת — מגיעים עם העמוד, ולכן אין סבב בקשות בטעינה ראשונה */
  initial?: InstructorData
}) {
  const { loaded } = useUserData()
  const [uid, setUid] = useState<string | null>(initial?.uid ?? null)
  const [assignments, setAssignments] = useState<Assignment[]>((initial?.assignments ?? []) as Assignment[])
  const [requests, setRequests] = useState<RequestRow[]>((initial?.requests ?? []) as RequestRow[])
  const [users, setUsers] = useState<UserRow[]>((initial?.users ?? []) as UserRow[])
  const [feedback, setFeedback] = useState<{ request_id: string; instructor_score: number | null }[]>(initial?.feedback ?? [])
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(initial?.error ?? null)

  async function load() {
    const data = await loadInstructorData(createClient())
    setUid(data.uid)
    if (data.error) { setError(data.error); setLoading(false); return }
    setAssignments(data.assignments as Assignment[])
    setRequests(data.requests as RequestRow[])
    setUsers(data.users as UserRow[])
    setFeedback(data.feedback)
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
    const slice = await loadInstructorAssignments(createClient())
    if (slice.error) { setError(slice.error); return }
    setAssignments(slice.rows as Assignment[])
  })
  useRealtimeTable('training_requests', async () => {
    const slice = await loadInstructorRequests(createClient())
    if (slice.error) { setError(slice.error); return }
    setRequests(slice.rows as RequestRow[])
  })

  const model = useMemo(() => {
    const mine = assignments.filter((a) => a.user_id === uid)
    const byRequest = new Map(requests.map((r) => [r.id, r]))

    // ממוצע הדירוג שלי כחונך — מהמשובים על האימונים שהייתי משובץ בהם
    const myRequests = new Set(mine.map((a) => a.request_id))
    const myScores = feedback
      .filter((f) => myRequests.has(f.request_id) && typeof f.instructor_score === 'number')
      .map((f) => f.instructor_score as number)
    const rating = myScores.length
      ? { avg: Math.round((myScores.reduce((x, y) => x + y, 0) / myScores.length) * 10) / 10, count: myScores.length }
      : null

    const trainings = mine
      .map((a) => {
        const req = byRequest.get(a.request_id)
        if (!req) return null
        const data = req.request_data || {}
        const times = data.times as { date?: string }[] | undefined
        const date = times?.[0]?.date ?? null
        // מקום האימון כפי שהמזמין הזין — עדיף על סוג המיקום הגנרי
        const other = String(data.locationOther || '').trim()
        const loc = other
          || (data.locationType === 'mal' ? 'מא״ל' : LOC_HE[String(data.locationType || '')])
          || 'לא צוין'
        const zone = ZONE_HE[String(data.zone || '')] || '—'
        return {
          id: req.id,
          lead: a.is_lead_instructor,
          location: loc,
          zone,
          unitCode: String(data.unitCode || '—'),
          zoneKey: String(data.zone || ''),
          isMal: data.locationType === 'mal',
          finished: Boolean(req.completed_at || req.closed_at),
          date,
          when: whenLabel(date),
        }
      })
      .filter(Boolean) as {
        id: string; lead: boolean; location: string; zone: string; unitCode: string
        zoneKey: string; isMal: boolean; finished: boolean
        date: string | null; when: { text: string; urgent: boolean; past: boolean }
      }[]

    const upcoming = trainings
      .filter((t) => !t.when.past)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''))

    const thisWeek = upcoming.filter(
      (t) => ['היום', 'מחר'].includes(t.when.text) || /בעוד [1-7] ימים/.test(t.when.text),
    )

    // פילוח גזרות: מא״ל עומד בפני עצמו, ושאר האימונים לפי הגזרה שלהם
    const zoneCounts = new Map<string, number>()
    for (const t of trainings) {
      const key = t.isMal ? 'מא״ל' : ZONE_HE[t.zoneKey] || 'לא צוין'
      zoneCounts.set(key, (zoneCounts.get(key) || 0) + 1)
    }
    const byZone = ['מא״ל', 'צפון', 'דרום', 'מרכז', 'העורף']
      .map((z) => [z, zoneCounts.get(z) || 0] as [string, number])
    const topZone = [...byZone].sort((a, b) => b[1] - a[1])[0]

    return {
      trainings, upcoming, thisWeek, byZone, topZone, rating,
      // "לתשומת לבך": רק אימונים פתוחים — שעוד לא קרו או שקורים היום
      openLeadCount: trainings.filter((t) => t.lead && !t.finished && !t.when.past).length,
      stats: { total: trainings.length, week: thisWeek.length, soldiers: users.filter((u) => u.full_name).length },
    }
  }, [assignments, requests, users, uid, feedback])

  if (loading) return <LoadingCards />
  if (error) return <ErrorNote message={error} />

  const card = 'bg-white rounded-2xl border border-slate-200 p-4'
  const label = 'text-[11px] font-bold text-slate-600'

  return (
    <div className="max-w-4xl mx-auto space-y-4 pb-24">
      <GreetingBlock fullName={fullName} militaryRank={militaryRank} militaryRole={militaryRole} />

      <LiveTrainingBanner canClose initial={initial?.live} />

      {/* 1. האימונים שאתה מעביר */}
      <div className="bg-white rounded-2xl border-2 border-emerald-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald-600" />
            האימונים שאתה מעביר
            {model.upcoming.length > 0 && (
              <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold">
                {model.upcoming.length}
              </span>
            )}
          </h2>
          <Link href="/my-trainings" className="text-xs font-bold text-slate-700 inline-flex items-center gap-1 min-h-[44px] px-1">
            הכול <ArrowLeft className="h-3 w-3" />
          </Link>
        </div>

        {model.upcoming.length === 0 ? (
          <p className="text-sm text-slate-600">אין אימונים לפניך</p>
        ) : (
          <div className="space-y-2">
            {model.upcoming.slice(0, 4).map((t) => (
              <Link
                key={t.id}
                href={trainingHref(t.id)}
                prefetch={false}
                className={`block rounded-xl px-3 py-2.5 min-h-[44px] ${
                  t.when.urgent ? 'bg-amber-50 border border-amber-200' : 'bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 min-w-0">
                    <BookOpen className={`h-4 w-4 shrink-0 ${t.when.urgent ? 'text-amber-600' : 'text-emerald-600'}`} />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                        {t.location}
                        {t.lead && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-900 bg-yellow-200 rounded-full px-1.5 py-px">
                            <Star className="h-2.5 w-2.5" />
                            מוביל
                          </span>
                        )}
                      </span>
                      <span className="block text-[11px] text-slate-600 truncate flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {t.zone} · יחידה {t.unitCode}
                      </span>
                    </span>
                  </span>
                  <span className={`text-[11px] font-bold shrink-0 ${t.when.urgent ? 'text-amber-700' : 'text-slate-600'}`}>
                    {t.date
                      ? t.when.text === dateIL(t.date)
                        ? dateIL(t.date)
                        : `${dateIL(t.date)} · ${t.when.text}`
                      : '—'}
                  </span>
                </div>
              </Link>
            ))}
            {model.upcoming.length > 4 && (
              <p className="text-[11px] text-slate-600 pr-1">ועוד {model.upcoming.length - 4} אימונים</p>
            )}
          </div>
        )}
      </div>

      {/* 2. מצב */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={card}>
          <ClipboardCheck className="h-5 w-5 text-blue-500 mb-2" />
          <p className={label}>שיבוצים</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.total}</p>
        </div>
        <div className={card}>
          <CalendarDays className="h-5 w-5 text-amber-500 mb-2" />
          <p className={label}>השבוע</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.week}</p>
        </div>
        <div className={card}>
          <Star className="h-5 w-5 text-yellow-500 mb-2" />
          <p className={label}>ממוצע דירוג</p>
          <p className="text-2xl font-bold text-slate-900">
            {model.rating ? model.rating.avg.toFixed(1) : '—'}
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {model.rating ? `${model.rating.count} משובים` : 'אין משובים עדיין'}
          </p>
        </div>
        <div className={card}>
          <MapIcon className="h-5 w-5 text-emerald-500 mb-2" />
          <p className={label}>האימון הקרוב</p>
          <p className="text-2xl font-bold text-slate-900">
            {model.upcoming[0]?.date ? dateIL(model.upcoming[0].date) : '—'}
          </p>
          {model.upcoming[0] &&
            model.upcoming[0].when.text !== dateIL(model.upcoming[0].date || '') && (
              <p className="text-[11px] text-slate-600 mt-0.5">{model.upcoming[0].when.text}</p>
            )}
        </div>
      </div>

      {/* 3. לתשומת לבך */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-amber-500" />
          לתשומת לבך
        </h2>
        <div className="space-y-2">
          {[
            { n: model.upcoming.filter((t) => t.when.text === 'היום').length, t: 'אימון היום — ודא שאתה מגיע', href: '/my-trainings' },
            { n: model.upcoming.filter((t) => t.when.text === 'מחר').length, t: 'אימון מחר — הכנה היום', href: '/my-trainings' },
            { n: model.openLeadCount, t: 'אימונים פתוחים בהם אתה החונך המוביל', href: '/my-trainings' },
          ].map((x) => (
            <Link
              key={x.t}
              href={x.href}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 min-h-[44px] border transition-colors ${
                x.n > 0 ? 'bg-amber-50 border-amber-200 hover:bg-amber-100' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="text-xs font-semibold text-slate-800">{x.t}</span>
              <span className="flex items-center gap-2">
                <span className={`text-sm font-bold ${x.n > 0 ? 'text-amber-700' : 'text-slate-700'}`}>{x.n}</span>
                <ArrowLeft className="h-3.5 w-3.5 text-slate-600" />
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* 4. איפה אתה מאמן */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
          <MapPin className="h-4 w-4 text-slate-600" />
          איפה אתה מאמן
        </h2>
        <p className="text-[11px] text-slate-600 mb-3">
          {model.topZone && model.topZone[1] > 0
            ? `רוב האימונים: ${model.topZone[0]} — ${model.topZone[1]}`
            : 'אין נתונים להצגה'}
        </p>
        {model.trainings.length > 0 && (
          <div className="space-y-2">
            {model.byZone.map(([loc, n]) => (
              <div key={loc} className="flex items-center gap-2">
                <span className="text-[11px] text-slate-600 w-16 shrink-0 truncate">{loc}</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${Math.round((n / Math.max(model.stats.total, 1)) * 100)}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-slate-700 w-6 text-left">{n}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. פעולות */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { href: '/my-trainings', label: 'השיבוצים שלי', icon: ClipboardCheck },
          { href: '/trainings', label: 'תפריט אימונים', icon: CalendarDays },
          { href: '/soldiers', label: 'חיילי המגמה', icon: Users },
          { href: '/lectures', label: 'לומדות', icon: BookOpen },
        ].map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl bg-white border border-slate-200 min-h-[72px] py-3 hover:bg-slate-50 transition-colors"
          >
            <a.icon className="h-5 w-5 text-slate-600" />
            <span className="text-[11px] font-bold text-slate-800">{a.label}</span>
          </Link>
        ))}
      </div>

    </div>
  )
}
