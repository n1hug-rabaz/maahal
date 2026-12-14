'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useUserData } from '@/lib/hooks/useUserData'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import GreetingBlock from '@/components/dashboard/GreetingBlock'
import UrgentReminders, { STALE_HOURS } from '@/components/dashboard/UrgentReminders'
import LiveTrainingBanner from '@/components/dashboard/LiveTrainingBanner'
import MemberLoadWidget from '@/components/dashboard/MemberLoadWidget'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import {
  ClipboardCheck, KeyRound, Users, CalendarDays, TrendingUp, ArrowLeft,
  ShieldAlert, Clock, CheckCircle2,
} from 'lucide-react'
import { trainingHref } from '@/lib/trainingLinks'
import QuickActionTile from '@/components/dashboard/QuickActionTile'
import {
  loadCommanderData, loadCommanderRequests, loadCommanderResets,
  type Assignment, type CommanderData, type RequestRow, type ResetRow, type UserRow,
} from '@/lib/dashboard/commanderData'

/**
 * דאשבורד מפקד המגמה.
 *
 * אותו עיצוב בדיוק כמו מסך מגמת הרבנות — אייקונים צבעוניים, גוש
 * "ממתין להחלטה שלך" עם היעד של כל פריט, גוש חריגות ופעולות.
 * ההבדל היחיד הוא התוכן: מפקד מגמה לא מנהל לומדות, ולכן אין כאן
 * אימוץ לומדות או דירוג — יש עומס אימונים, זמני מענה ופיזור גזרות.
 *
 * כללים שנשמרו:
 *   · אף מדד לא מופיע פעמיים (התור הוא הגוש, לא המדד)
 *   · כל קישור מוביל למקום שבו מטפלים — לא לתיבת דואר ולא לתור כללי
 *   · ברכה דרך GreetingBlock, רווח תחתון לניווט, עדכון בזמן אמת
 */

const STUCK_HOURS = 48
const hoursSince = (iso: string | null) =>
  iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000) : 0
const dateIL = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}
const ZONE_HE: Record<string, string> = { south: 'דרום', north: 'צפון', center: 'מרכז', home: 'העורף' }

export default function CommanderHome({
  fullName, militaryRank, militaryRole, initial,
}: {
  fullName?: string
  militaryRank?: string
  militaryRole?: string
  /** נתוני השרת — מגיעים יחד עם העמוד, ולכן אין סבב בקשות בטעינה ראשונה */
  initial?: CommanderData
}) {
  const { loaded } = useUserData()
  const [requests, setRequests] = useState<RequestRow[]>(initial?.requests ?? [])
  const [resets, setResets] = useState<ResetRow[]>(initial?.resets ?? [])
  const [users, setUsers] = useState<UserRow[]>(initial?.users ?? [])
  const [soldierIds, setSoldierIds] = useState<Set<string>>(new Set(initial?.soldierIds ?? []))
  const [assignments, setAssignments] = useState<Assignment[]>(initial?.assignments ?? [])
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(initial?.error ?? null)

  async function load() {
    const data = await loadCommanderData(createClient())
    setSoldierIds(new Set(data.soldierIds))
    setAssignments(data.assignments)
    if (data.error) { setError(data.error); setLoading(false); return }
    setRequests(data.requests)
    setResets(data.resets)
    setUsers(data.users)
    setLoading(false)
  }

  useEffect(() => {
    if (!loaded) return
    if (initial) return // הנתונים כבר כאן — אין צורך בסבב שני
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, initial])

  // עדכון חי — כל טבלה מרעננת רק את הפרוסה שלה
  useRealtimeTable('training_requests', async () => {
    const slice = await loadCommanderRequests(createClient())
    if (slice.error) { setError(slice.error); return }
    setRequests(slice.rows)
  })
  useRealtimeTable('password_reset_requests', async () => {
    const slice = await loadCommanderResets(createClient())
    if (slice.error) { setError(slice.error); return }
    setResets(slice.rows)
  })

  const model = useMemo(() => {
    const names = new Map(users.map((u) => [u.id, u.full_name || '—']))

    const pendingTrainings = requests
      .filter((r) => r.status === 'pending')
      .map((r) => ({
        id: r.id,
        hours: hoursSince(r.created_at),
        zone: ZONE_HE[String(r.request_data?.zone || '')] || 'ללא גזרה',
        requester: names.get(r.user_id) || '—',
      }))
      .sort((a, b) => b.hours - a.hours)

    const pendingResets = resets
      .map((r) => ({
        id: r.id,
        hours: hoursSince(r.created_at),
        code: r.personal_code,
        created_at: r.created_at,
      }))
      .sort((a, b) => b.hours - a.hours)

    const approved = requests.filter((r) => r.status === 'approved')
    const rejected = requests.filter((r) => r.status === 'rejected')
    const decided = approved.length + rejected.length
    const approvalRate = decided ? Math.round((approved.length / decided) * 100) : null
    // זמן מענה = מהגשה ועד ההחלטה. updated_at הוא "מתי נגעו בבקשה לאחרונה",
    // ולכן הוא ממשיך לגדול לנצח ולא מודד את מה שהמדד מבטיח למדוד.
    const responseHours = requests
      .filter((r) => (r.status === 'approved' || r.status === 'rejected') && r.decided_at)
      .map((r) => (Date.parse(r.decided_at as string) - Date.parse(r.submitted_at || r.created_at)) / 3_600_000)
      .filter((h) => Number.isFinite(h) && h >= 0)
    const avgResponse = responseHours.length
      ? Math.round(responseHours.reduce((s, h) => s + h, 0) / responseHours.length)
      : 0

    const stuckTrainings = pendingTrainings.filter((x) => x.hours >= STUCK_HOURS)
    // מה שכבר מופיע ב'תזכורות דחופות' לא יוצג שוב ב'ממתין להחלטה שלך'
    const openPending = pendingTrainings.filter((x) => x.hours < STALE_HOURS)
    const oldResets = pendingResets.filter((x) => x.hours >= STUCK_HOURS)

    const zones = new Map<string, number>()
    for (const r of requests) {
      const z = ZONE_HE[String(r.request_data?.zone || '')] || 'ללא גזרה'
      zones.set(z, (zones.get(z) || 0) + 1)
    }
    const byZone = Array.from(zones.entries()).sort((a, b) => b[1] - a[1])

    return {
      pendingTrainings, openPending, pendingResets, stuckTrainings, oldResets,
      totalPending: pendingTrainings.length + pendingResets.length,
      openTotal: openPending.length + pendingResets.length,
      approvalRate, avgResponse, approved, byZone,
      topZone: byZone[0] ?? null,
      stats: { users: users.length, trainings30: requests.length },
    }
  }, [requests, resets, users])

  if (loading) return <LoadingCards />
  if (error) return <ErrorNote message={error} />

  const nameMap = new Map(users.map((u) => [u.id, u.full_name || '—']))
  const card = 'bg-white rounded-2xl border border-slate-200 p-4'
  const label = 'text-[11px] font-bold text-slate-600'

  return (
    <div className="max-w-4xl mx-auto space-y-4 pb-24">
      <GreetingBlock fullName={fullName} militaryRank={militaryRank} militaryRole={militaryRole} />

      <LiveTrainingBanner
        initial={initial ? { rows: initial.liveRows, people: initial.livePeople, mine: initial.liveMine } : undefined}
      />

      <UrgentReminders requests={requests} names={nameMap} />

      {/* 1. ממתין להחלטה שלך */}
      <div className="bg-white rounded-2xl border-2 border-amber-300 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-amber-600" />
            ממתין להחלטה שלך
            {model.openTotal > 0 && (
              <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                {model.openTotal}
              </span>
            )}
          </h2>
          <Link href="/decisions" className="text-xs font-bold text-slate-700 inline-flex items-center gap-1 shrink-0 min-h-[44px] px-1">
            כל ההחלטות <ArrowLeft className="h-3 w-3" />
          </Link>
        </div>

        {model.openTotal === 0 ? (
          <p className="text-sm text-slate-600">אין בקשות ממתינות</p>
        ) : (
          <div className="space-y-2">
            {model.pendingResets.slice(0, 2).map((r) => (
              <Link
                key={r.id}
                href="/password-requests"
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 min-h-[44px] ${
                  r.hours >= STUCK_HOURS ? 'bg-red-50 border border-red-200' : 'bg-violet-50 border border-violet-200'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <KeyRound className="h-4 w-4 text-violet-600 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900 truncate">בקשת איפוס סיסמה</span>
                    <span className="block text-[11px] text-slate-600 truncate">קוד {r.code}</span>
                  </span>
                </span>
                <span className={`text-[11px] font-bold shrink-0 mr-2 ${r.hours >= STUCK_HOURS ? 'text-red-700' : 'text-slate-600'}`}>
                  {dateIL(r.created_at)} · {r.hours}ש׳
                </span>
              </Link>
            ))}

            {model.openPending.slice(0, 3).map((r) => (
              <Link
                key={r.id}
                href={trainingHref(r.id)}
                prefetch={false}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 min-h-[44px] ${
                  r.hours >= STUCK_HOURS ? 'bg-red-50 border border-red-200' : 'bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <CalendarDays className="h-4 w-4 text-blue-500 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900 truncate">
                      {r.requester} · {r.zone}
                    </span>
                    <span className="block text-[11px] text-slate-600 truncate">בקשת אימון</span>
                  </span>
                </span>
                <span className={`text-[11px] font-bold shrink-0 mr-2 ${r.hours >= STUCK_HOURS ? 'text-red-700' : 'text-slate-600'}`}>
                  {r.hours}ש׳
                </span>
              </Link>
            ))}

            {model.openTotal > 5 && (
              <p className="text-[11px] text-slate-600 pr-1">ועוד {model.openTotal - 5} בקשות</p>
            )}
          </div>
        )}
      </div>

      {/* 2. מצב */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={card}>
          <Users className="h-5 w-5 text-slate-600 mb-2" />
          <p className={label}>משתמשים</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.users}</p>
        </div>
        <div className={card}>
          <CalendarDays className="h-5 w-5 text-blue-500 mb-2" />
          <p className={label}>אימונים ב-30 יום</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.trainings30}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {model.approvalRate === null ? 'אין הכרעות' : `${model.approvalRate}% אושרו`}
          </p>
        </div>
        <div className={card}>
          <CheckCircle2 className="h-5 w-5 text-emerald-500 mb-2" />
          <p className={label}>אושרו ב-30 יום</p>
          <p className="text-2xl font-bold text-slate-900">{model.approved.length}</p>
        </div>
        <div className={card}>
          <Clock className="h-5 w-5 text-amber-500 mb-2" />
          <p className={label}>זמן מענה ממוצע</p>
          <p className="text-2xl font-bold text-slate-900">{model.avgResponse || '—'}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">שעות</p>
        </div>
      </div>

      {/* 3. חריגות */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-amber-500" />
          חריגות
        </h2>
        <div className="space-y-2">
          {[
            { n: model.stuckTrainings.length, t: `בקשות אימון מעל ${STUCK_HOURS} שעות`, href: '/my-trainings' },
            { n: model.oldResets.length, t: 'בקשות איפוס מעל יומיים', href: '/password-requests' },
            { n: model.pendingTrainings.length, t: 'בקשות שממתינות לאישורך', href: '/my-trainings' },
          ].map((x) => (
            <Link
              key={x.t}
              href={x.href}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 min-h-[44px] border transition-colors ${
                x.n > 0 ? 'bg-red-50 border-red-200 hover:bg-red-100' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="text-xs font-semibold text-slate-800">{x.t}</span>
              <span className="flex items-center gap-2">
                <span className={`text-sm font-bold ${x.n > 0 ? 'text-red-700' : 'text-slate-700'}`}>{x.n}</span>
                <ArrowLeft className="h-3.5 w-3.5 text-slate-600" />
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* 4. עומס על חיילי המגמה — שבועי כברירת מחדל, עם סינון תקופה */}
      <MemberLoadWidget initial={initial?.memberLoad} />

      {/* 5. פיזור האימונים */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-slate-600" />
          פיזור האימונים לפי גזרה
        </h2>
        <p className="text-[11px] text-slate-600 mb-3">
          {model.topZone
            ? `הגזרה העמוסה: ${model.topZone[0]} — ${model.topZone[1]} בקשות`
            : 'אין נתונים להצגה'}
        </p>
        {model.byZone.length > 0 && (
          <div className="space-y-2">
            {model.byZone.map(([zone, n]) => (
              <div key={zone} className="flex items-center gap-2">
                <span className="text-[11px] text-slate-600 w-16 shrink-0 truncate">{zone}</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-blue-500"
                    style={{ width: `${Math.round((n / Math.max(model.stats.trainings30, 1)) * 100)}%` }}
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
          { href: '/my-trainings', label: 'אישור אימונים', icon: ClipboardCheck },
          { href: '/password-requests', label: 'איפוסי סיסמה', icon: KeyRound },
          { href: '/soldiers', label: 'חיילי המגמה', icon: Users },
          { href: '/reports/trainings', label: 'דוחות', icon: TrendingUp },
        ].map((a) => (
          <QuickActionTile key={a.href} {...a} />
        ))}
      </div>
    </div>
  )
}
