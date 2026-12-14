'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useUserData } from '@/lib/hooks/useUserData'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import MemberLoadWidget from '@/components/dashboard/MemberLoadWidget'
import GreetingBlock from '@/components/dashboard/GreetingBlock'
import UrgentReminders, { STALE_HOURS } from '@/components/dashboard/UrgentReminders'
import LiveTrainingBanner from '@/components/dashboard/LiveTrainingBanner'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import {
  ClipboardCheck, KeyRound, Users, CalendarDays, TrendingUp, ArrowLeft,
  ShieldAlert, BookOpen, Star,
} from 'lucide-react'
import { trainingHref } from '@/lib/trainingLinks'
import {
  loadRabbinateData, loadRabbinateRequests, loadRabbinateResets,
  type Attempt, type Enrollment, type Feedback, type RabbinateData,
  type RequestRow, type ResetRow, type UserRow,
} from '@/lib/dashboard/rabbinateData'

/**
 * דאשבורד מגמת הרבנות — ניהול המערכת.
 *
 * המסך הזה עונה על "מה עכשיו" בשלוש שכבות, לא על "מה היה":
 *   1. ממתין לך — כל מה שדורש החלטה שלך, מכל התחומים, בשורה אחת לכל פריט
 *      ולחיצה ישירה למקום שבו מטפלים בו. לא "עוד" ולא תיבת דואר.
 *   2. מצב המערכת — ארבעה מדדים שאינם חוזרים על עצמם באף גוש אחר.
 *   3. חריגות ולומדות — מה לא בסדר, ומה קורה עם ההדרכה.
 *
 * לקחים ממסך מפקד המגמה שיושמו כאן:
 *   · אין מדד שמופיע פעמיים (שם "ממתין" היה גם כותרת וגם קוביה)
 *   · כל קישור נבדק בלחיצה; אין קישור ל-/my-requests או לתיבת הדואר
 *   · ברכה דרך GreetingBlock, לא כותרת מאולתרת
 *   · רווח תחתון לניווט התחתון
 *   · עדכון בזמן אמת על שתי הטבלאות שמזינות את התור
 */

const STUCK_HOURS = 48
const hoursSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)
const dateIL = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}
const ZONE_HE: Record<string, string> = { south: 'דרום', north: 'צפון', center: 'מרכז', home: 'העורף' }

export default function RabbinateHome({
  fullName, militaryRank, militaryRole, initial,
}: {
  fullName?: string
  militaryRank?: string
  militaryRole?: string
  /** נתוני השרת — מגיעים יחד עם העמוד, ולכן אין סבב בקשות בטעינה ראשונה */
  initial?: RabbinateData
}) {
  const { loaded } = useUserData()
  const [requests, setRequests] = useState<RequestRow[]>(initial?.requests ?? [])
  const [resets, setResets] = useState<ResetRow[]>(initial?.resets ?? [])
  const [users, setUsers] = useState<UserRow[]>(initial?.users ?? [])
  const [enrollments, setEnrollments] = useState<Enrollment[]>(initial?.enrollments ?? [])
  const [attempts, setAttempts] = useState<Attempt[]>(initial?.attempts ?? [])
  const [feedback, setFeedback] = useState<Feedback[]>(initial?.feedback ?? [])
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(initial?.error ?? null)

  async function load() {
    const data = await loadRabbinateData(createClient())
    if (data.error) { setError(data.error); setLoading(false); return }
    setRequests(data.requests)
    setResets(data.resets)
    setUsers(data.users)
    setEnrollments(data.enrollments)
    setAttempts(data.attempts)
    setFeedback(data.feedback)
    setLoading(false)
  }

  useEffect(() => {
    if (!loaded) return
    if (initial) return // הנתונים כבר כאן — אין צורך בסבב שני
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, initial])

  // עדכון חי — כל טבלה מרעננת רק את הפרוסה שלה, ולא את המסך כולו
  useRealtimeTable('password_reset_requests', async () => {
    const slice = await loadRabbinateResets(createClient())
    if (slice.error) { setError(slice.error); return }
    setResets(slice.rows)
  })
  useRealtimeTable('training_requests', async () => {
    const slice = await loadRabbinateRequests(createClient())
    if (slice.error) { setError(slice.error); return }
    setRequests(slice.rows)
  })

  const model = useMemo(() => {
    const pendingTrainings = requests
      .filter((r) => r.status === 'pending')
      .map((r) => ({ kind: 'training' as const, id: r.id, hours: hoursSince(r.created_at), zone: ZONE_HE[String(r.request_data?.zone || '')] || 'ללא גזרה' }))
      .sort((a, b) => b.hours - a.hours)

    const pendingResets = resets
      .map((r) => ({ kind: 'reset' as const, id: r.id, hours: hoursSince(r.created_at), code: r.personal_code, created_at: r.created_at }))
      .sort((a, b) => b.hours - a.hours)

    const decided = requests.filter((r) => r.status === 'approved' || r.status === 'rejected')
    const approved = requests.filter((r) => r.status === 'approved')
    const approvalRate = decided.length ? Math.round((approved.length / decided.length) * 100) : null

    const startedSet = new Set(enrollments.map((e) => e.user_id))
    const started = startedSet.size
    const completed = new Set(enrollments.filter((e) => e.completed_at).map((e) => e.user_id)).size
    const adoption = users.length ? Math.round((started / users.length) * 100) : 0
    // דירוג וציון יכולים להיות ריקים במסד — ממוצע מחושב רק על ערכים קיימים
    const ratings = feedback.map((f) => f.rating).filter((r): r is number => typeof r === 'number')
    const avgRating = ratings.length
      ? Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10
      : 0
    const scores = attempts.map((a) => a.score).filter((v): v is number => typeof v === 'number')
    const avgScore = scores.length
      ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length)
      : 0

    const stuckTrainings = pendingTrainings.filter((x) => x.hours >= STUCK_HOURS)
    // מה שכבר מופיע ב'תזכורות דחופות' לא יוצג שוב ב'ממתין לך'
    const openPending = pendingTrainings.filter((x) => x.hours < STALE_HOURS)
    const neverStarted = users.filter((u) => !startedSet.has(u.id)).length

    return {
      pendingTrainings, openPending, pendingResets, approvalRate, stuckTrainings,
      stats: {
        users: users.length,
        trainings30: requests.length,
        adoption, completed, started,
        avgRating, avgScore,
        feedbackCount: feedback.length,
      },
      anomalies: { stuckTrainings, neverStarted, oldResets: pendingResets.filter((x) => x.hours >= STUCK_HOURS) },
      totalPending: pendingTrainings.length + pendingResets.length,
      openTotal: openPending.length + pendingResets.length,
    }
  }, [requests, resets, users, enrollments, attempts, feedback])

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

      {/* 1. ממתין לך — כל ההחלטות במקום אחד */}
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
                    <span className="block text-xs font-bold text-slate-900 truncate">בקשת אימון · {r.zone}</span>
                    <span className="block text-[11px] text-slate-600 truncate">ממתין לאישור</span>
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

      {/* 2. מצב המערכת */}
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
          <BookOpen className="h-5 w-5 text-violet-500 mb-2" />
          <p className={label}>אימוץ לומדות</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.adoption}%</p>
          <p className="text-[11px] text-slate-600 mt-0.5">{model.stats.completed} סיימו</p>
        </div>
        <div className={card}>
          <Star className="h-5 w-5 text-yellow-500 mb-2" />
          <p className={label}>דירוג ממוצע</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.avgRating ? `${model.stats.avgRating}/5` : '—'}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {model.stats.feedbackCount} דירגו{model.stats.avgScore > 0 ? ` · ציון ${model.stats.avgScore}` : ''}
          </p>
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
            { n: model.anomalies.stuckTrainings.length, t: `בקשות אימון מעל ${STUCK_HOURS} שעות`, href: '/my-trainings', bad: true },
            { n: model.anomalies.oldResets.length, t: 'בקשות איפוס מעל יומיים', href: '/password-requests', bad: true },
            { n: model.anomalies.neverStarted, t: 'משתמשים שטרם התחילו לומדה', href: '/reports/completion', bad: false },
          ].map((x) => (
            <Link
              key={x.t}
              href={x.href}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 min-h-[44px] border transition-colors ${
                x.n > 0 && x.bad
                  ? 'bg-red-50 border-red-200 hover:bg-red-100'
                  : x.n > 0
                    ? 'bg-amber-50 border-amber-200 hover:bg-amber-100'
                    : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="text-xs font-semibold text-slate-800">{x.t}</span>
              <span className="flex items-center gap-2">
                <span className={`text-sm font-bold ${x.n > 0 && x.bad ? 'text-red-700' : 'text-slate-700'}`}>{x.n}</span>
                <ArrowLeft className="h-3.5 w-3.5 text-slate-600" />
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* 3.5 עומס על חיילי המגמה — שבועי כברירת מחדל */}
      <MemberLoadWidget initial={initial?.memberLoad} />

      {/* 4. פעולות */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { href: '/my-trainings', label: 'אישור אימונים', icon: ClipboardCheck },
          { href: '/password-requests', label: 'איפוסי סיסמה', icon: KeyRound },
          { href: '/users', label: 'ניהול משתמשים', icon: Users },
          { href: '/reports/completion', label: 'דוח לומדות', icon: TrendingUp },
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
