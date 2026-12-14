'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { fetchVisibleAssignments, type Assignment } from '@/lib/trainingAssignments'
import { getTrainingNames } from '@/lib/trainings/catalog'
import { formatDateDMY } from '@/lib/formatDate'
import { useUserData } from '@/lib/hooks/useUserData'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import GreetingBlock from '@/components/dashboard/GreetingBlock'
import LiveTrainingBanner from '@/components/dashboard/LiveTrainingBanner'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import {
  BookOpen, CalendarDays, Bell, Award, ArrowLeft,
  PlayCircle, CheckCircle2, Star, Sparkles, MessageSquare,
} from 'lucide-react'
import { trainingHref } from '@/lib/trainingLinks'
import QuickActionTile from '@/components/dashboard/QuickActionTile'
import {
  loadMemberData, loadMemberEnrollments, loadMemberProgress, type MemberData,
} from '@/lib/dashboard/roleData'

/**
 * דאשבורד משתמש רגיל.
 *
 * למשתמש אין הרשאות ניהוליות, אין שיבוצים ואין חיילים. מה שיש לו הוא
 * הלמידה שלו: איפה הוא עצר, מה כבר השלים, ומה הציון. הדאשבורד שלו
 * עונה על שאלה אחת — "מה השלב הבא שלי" — ולא מציג לו ניהול שלא שלו.
 *
 * אותו עיצוב של שאר הדאשבורדים: אייקונים צבעוניים, גוש חריגות עם
 * קישור לפעולה, ופעולות מהירות. אף נתון לא מופיע פעמיים.
 */

interface Course { key: string; title: string; chapters: number; is_published: boolean }
interface Enrollment {
  module_key: string
  last_unit_id: number | null
  last_screen_idx: number | null
  completed_at: string | null
  last_seen_at: string
}
interface ProgressRow { module_key: string; unit_id: number }
interface Attempt { module_key: string; score: number; passed: boolean; taken_at: string }
interface FeedbackRow { module_key: string; rating: number }
interface MyRequest { id: string; status: string; completed_at: string | null; closed_at: string | null; request_data: Record<string, unknown> | null }

const LOC_HE: Record<string, string> = {
  field: 'שטח', simulator: 'סימולטור', base: 'בסיס', classroom: 'כיתה',
  shooting: 'מטווח', urban: 'שטח בנוי', mal: 'מא״ל',
}
const ZONE_HE: Record<string, string> = { south: 'דרום', north: 'צפון', center: 'מרכז', home: 'העורף' }

function whenLabel(iso: string | null): { text: string; urgent: boolean; past: boolean } {
  if (!iso) return { text: 'טרם נקבע', urgent: false, past: false }
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const d = new Date(iso); d.setHours(0, 0, 0, 0)
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000)
  if (days < 0) return { text: 'הסתיים', urgent: false, past: true }
  if (days === 0) return { text: 'היום', urgent: true, past: false }
  if (days === 1) return { text: 'מחר', urgent: true, past: false }
  if (days <= 7) return { text: `בעוד ${days} ימים`, urgent: days <= 2, past: false }
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return { text: `${dd}/${mm}`, urgent: false, past: false }
}

export default function MemberHome({
  fullName, militaryRank, militaryRole, initial,
}: {
  fullName?: string
  militaryRank?: string
  militaryRole?: string
  /** נתוני השרת — מגיעים עם העמוד, ולכן אין סבב בקשות בטעינה ראשונה */
  initial?: MemberData
}) {
  const { loaded } = useUserData()
  const [uid, setUid] = useState<string | null>(initial?.uid ?? null)
  const [courses, setCourses] = useState<Course[]>((initial?.courses ?? []) as Course[])
  const [enrollments, setEnrollments] = useState<Enrollment[]>((initial?.enrollments ?? []) as Enrollment[])
  const [progress, setProgress] = useState<ProgressRow[]>((initial?.progress ?? []) as ProgressRow[])
  const [attempts, setAttempts] = useState<Attempt[]>((initial?.attempts ?? []) as Attempt[])
  const [feedback, setFeedback] = useState<FeedbackRow[]>((initial?.feedback ?? []) as FeedbackRow[])
  const [myRequests, setMyRequests] = useState<MyRequest[]>((initial?.myRequests ?? []) as MyRequest[])
  const [assignments, setAssignments] = useState<Record<string, Assignment[]>>(initial?.assignments ?? {})
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(initial?.error ?? null)

  async function load() {
    const data = await loadMemberData(createClient())
    setUid(data.uid)
    if (data.error) { setError(data.error); setLoading(false); return }
    setCourses(data.courses as Course[])
    setEnrollments(data.enrollments as Enrollment[])
    setProgress(data.progress as ProgressRow[])
    setAttempts(data.attempts as Attempt[])
    setFeedback(data.feedback as FeedbackRow[])
    setMyRequests(data.myRequests as MyRequest[])
    setAssignments(data.assignments)
    setLoading(false)
  }

  useEffect(() => {
    if (!loaded) return
    if (initial) return // הנתונים כבר כאן
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  useRealtimeTable('learning_enrollments', async () => {
    if (!uid) return
    const slice = await loadMemberEnrollments(createClient(), uid)
    if (slice.error) { setError(slice.error); return }
    setEnrollments(slice.rows as Enrollment[])
  })
  useRealtimeTable('learning_progress', async () => {
    if (!uid) return
    const slice = await loadMemberProgress(createClient(), uid)
    if (slice.error) { setError(slice.error); return }
    setProgress(slice.rows as ProgressRow[])
  })

  const model = useMemo(() => {
    const courseOf = (key: string) => courses.find((c) => c.key === key)

    // מה באמצע: נרשם, לא השלים
    const inProgress = enrollments
      .filter((e) => !e.completed_at)
      .map((e) => {
        const course = courseOf(e.module_key)
        const done = progress.filter((p) => p.module_key === e.module_key).length
        const total = course?.chapters || 0
        return {
          key: e.module_key,
          title: course?.title || e.module_key,
          done,
          total,
          pct: total > 0 ? Math.round((done / total) * 100) : 0,
          unit: e.last_unit_id ?? 1,
        }
      })
      .sort((a, b) => b.pct - a.pct)

    const finished = enrollments.filter((e) => e.completed_at)
    const chaptersDone = progress.length
    const lastAttempt = attempts[0] ?? null
    const myRating = feedback[0]?.rating ?? null

    // הלומדה הבאה שכדאי לפתוח — זו שהתחילה ולא הסתיימה, או הראשונה שלא נגע בה
    const notStarted = courses.filter((c) => !enrollments.some((e) => e.module_key === c.key))
    const next = inProgress[0] ?? null

    // האימונים שלי — בקשות שאושרו, עם התאריך המבוקש
    const myTrainings = myRequests
      .map((r) => {
        const data = r.request_data || {}
        const times = data.times as { date?: string }[] | undefined
        const date = times?.[0]?.date ?? null
        return {
          id: r.id,
          status: r.status,
          date,
          when: whenLabel(date),
          place: LOC_HE[String(data.locationType || '')] || 'לא צוין',
          zone: ZONE_HE[String(data.zone || '')] || '—',
        }
      })
      .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))

    // ממתין למשוב — אימון שהסתיים והמשתמש טרם מילא עליו
    const feedbackDue = myRequests
      .filter((r) => r.completed_at && !r.closed_at)
      .map((r) => {
        const data = r.request_data || {}
        const times = data.times as { date?: string }[] | undefined
        const date = times?.[0]?.date ?? null
        const staff = (assignments[r.id] || []).map((a) => ({
          role: a.assignment_role === 'officer' ? 'קצין' : a.is_lead_instructor ? 'חונך מוביל' : 'חונך',
          name: [a.military_rank, a.full_name].filter(Boolean).join(' ') || '—',
        }))
        return {
          id: r.id,
          title: getTrainingNames(data.trainingIds as number[] | undefined) || 'אימון',
          date,
          dateText: date ? formatDateDMY(date) : '—',
          staff,
        }
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))

    const upcoming = myTrainings.filter((t) => t.status === 'approved' && !t.when.past)
    const pending = myTrainings.filter((t) => t.status === 'pending')
    const soon = upcoming.filter((t) => t.when.urgent)

    return {
      inProgress, finished, next, notStarted, upcoming, pending, soon, myTrainings, feedbackDue,
      stats: {
        started: enrollments.length,
        chapters: chaptersDone,
        score: lastAttempt?.score ?? null,
        passed: lastAttempt?.passed ?? false,
        rating: myRating,
      },
    }
  }, [courses, enrollments, progress, attempts, feedback, myRequests, assignments])

  if (loading) return <LoadingCards />
  if (error) return <ErrorNote message={error} />

  const card = 'bg-white rounded-2xl border border-slate-200 p-4'
  const label = 'text-[11px] font-bold text-slate-600'

  return (
    <div className="max-w-4xl mx-auto space-y-4 pb-24">
      <GreetingBlock fullName={fullName} militaryRank={militaryRank} militaryRole={militaryRole} />

      <LiveTrainingBanner initial={initial?.live} />

      {/* 0. ממתין למשוב — אחרי אימון חי, לפני כל השאר */}
      {model.feedbackDue.length > 0 && (
        <div className="space-y-2">
          {model.feedbackDue.map((f) => (
            <Link
              key={f.id}
              href={`/feedback/${f.id}`}
              className="block rounded-2xl border-2 border-amber-400 bg-amber-50 p-4"
            >
              <div className="flex items-start justify-between gap-3 mb-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5">
                  <MessageSquare className="h-3 w-3" />
                  ממתין למשוב
                </span>
                <span className="text-[11px] font-bold text-amber-900">דקה אחת</span>
              </div>
              <p className="text-sm font-bold text-slate-900 leading-snug">{f.title}</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                תאריך: <span dir="ltr" className="inline-block font-semibold">{f.dateText}</span>
              </p>
              {f.staff.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 mb-3">
                  {f.staff.map((st, i) => (
                    <li key={i} className="text-[11px] text-slate-700">
                      <span className="font-bold text-slate-600">{st.role}:</span> {st.name}
                    </li>
                  ))}
                </ul>
              )}
              <p className={`text-[11px] text-slate-600 ${f.staff.length > 0 ? '' : 'mb-3'}`}>
                האימון הסתיים — נשמח לשמוע איך היה
              </p>
              <span className="inline-flex items-center justify-center w-full min-h-[44px] rounded-xl bg-slate-900 text-white font-bold text-sm">
                מלא משוב
              </span>
            </Link>
          ))}
        </div>
      )}

      {/* 1. השלב הבא שלך */}
      <div className="bg-white rounded-2xl border-2 border-violet-200 p-4">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <Sparkles className="h-4 w-4 text-violet-600" />
          השלב הבא שלך
        </h2>

        {model.next ? (
          <div>
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{model.next.title}</p>
                <p className="text-[11px] text-slate-600">
                  פרק {model.next.unit} · {model.next.done} מתוך {model.next.total} פרקים הושלמו
                </p>
              </div>
              <span className="text-sm font-bold text-violet-700 shrink-0">{model.next.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden mb-3">
              <div className="h-full bg-violet-500" style={{ width: `${model.next.pct}%` }} />
            </div>
            <Link
              href="/lectures"
              className="inline-flex items-center justify-center gap-2 w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
            >
              <PlayCircle className="h-4 w-4" />
              המשך מהמקום שעצרת
            </Link>
          </div>
        ) : model.notStarted.length > 0 ? (
          <div>
            <p className="text-sm font-bold text-slate-900 mb-1">עוד לא התחלת ללמוד</p>
            <p className="text-[11px] text-slate-600 leading-5 mb-3">
              הלומדות במערכת הן רשות — {model.notStarted.length} לומדות מחכות לך.
              כל אחת מחולקת לפרקים קצרים, ואפשר לעצור ולחזור.
            </p>
            <Link
              href="/lectures"
              className="inline-flex items-center justify-center gap-2 w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
            >
              <BookOpen className="h-4 w-4" />
              ללומדות
            </Link>
          </div>
        ) : (
          <p className="text-sm text-slate-600">סיימת את כל הלומדות הפתוחות</p>
        )}
      </div>

      {/* 2. מצב הלמידה */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={card}>
          <BookOpen className="h-5 w-5 text-violet-500 mb-2" />
          <p className={label}>לומדות שהתחלת</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.started}</p>
        </div>
        <div className={card}>
          <CheckCircle2 className="h-5 w-5 text-emerald-500 mb-2" />
          <p className={label}>פרקים שהושלמו</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.chapters}</p>
        </div>
        <div className={card}>
          <Award className="h-5 w-5 text-amber-500 mb-2" />
          <p className={label}>ציון אחרון</p>
          <p className="text-2xl font-bold text-slate-900">{model.stats.score ?? '—'}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {model.stats.score === null ? 'טרם ניגשת' : model.stats.passed ? 'עברת' : 'לא עברת'}
          </p>
        </div>
        <div className={card}>
          <CalendarDays className="h-5 w-5 text-blue-500 mb-2" />
          <p className={label}>אימונים קרובים</p>
          <p className="text-2xl font-bold text-slate-900">{model.upcoming.length}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">
            {model.soon.length > 0 ? `${model.soon.length} בשבוע הקרוב` : 'מעל שבוע'}
          </p>
        </div>
      </div>

      {/* 3. האימונים הקרובים שלי */}
      <div className={card}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-blue-600" />
            האימונים הקרובים שלי
            {model.upcoming.length > 0 && (
              <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold">
                {model.upcoming.length}
              </span>
            )}
          </h2>
          <Link href="/my-trainings" className="text-xs font-bold text-slate-700 inline-flex items-center gap-1 min-h-[44px] px-1">
            הכול <ArrowLeft className="h-3 w-3" />
          </Link>
        </div>

        {model.upcoming.length === 0 && model.pending.length === 0 ? (
          <div className="rounded-xl bg-slate-50 px-3 py-3">
            <p className="text-xs text-slate-600 mb-2">אין אימונים משובצים לפניך</p>
            <Link href="/trainings" className="text-xs font-bold text-blue-700">לקביעת אימון ←</Link>
          </div>
        ) : (
          <div className="space-y-2">
            {model.upcoming.slice(0, 4).map((t) => (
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
                    <span className="block text-xs font-bold text-slate-900 truncate">{t.place} · {t.zone}</span>
                    <span className="block text-[11px] text-slate-600 truncate">אימון מאושר</span>
                  </span>
                </span>
                <span className={`text-[11px] font-bold shrink-0 mr-2 ${t.when.urgent ? 'text-amber-700' : 'text-slate-600'}`}>
                  {t.when.text}
                </span>
              </Link>
            ))}
            {model.pending.slice(0, 2).map((t) => (
              <Link
                key={t.id}
                href={trainingHref(t.id)}
                prefetch={false}
                className="flex items-center justify-between rounded-xl bg-slate-50 border border-dashed border-slate-300 px-3 py-2.5"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <CalendarDays className="h-4 w-4 text-slate-600 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-700 truncate">{t.place} · {t.zone}</span>
                    <span className="block text-[11px] text-slate-600 truncate">ממתין לאישור</span>
                  </span>
                </span>
                <span className="text-[11px] font-bold text-slate-600 shrink-0 mr-2">{t.when.text}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* 4. הלומדות שלך */}
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-slate-600" />
          הלומדות שלך
        </h2>
        <p className="text-[11px] text-slate-600 mb-3">
          {model.inProgress.length === 0 && model.finished.length === 0
            ? 'עוד לא פתחת לומדה'
            : `${model.finished.length} הושלמו · ${model.inProgress.length} בתהליך`}
        </p>
        {model.inProgress.length === 0 && model.finished.length === 0 ? (
          <Link href="/lectures" className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
            <span className="text-xs font-semibold text-slate-800">לבחירת לומדה</span>
            <ArrowLeft className="h-3.5 w-3.5 text-slate-600" />
          </Link>
        ) : (
          <div className="space-y-2">
            {model.inProgress.map((c) => (
              <Link
                key={c.key}
                href="/lectures"
                className="flex items-center justify-between rounded-xl bg-violet-50 border border-violet-200 px-3 py-2.5"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-900 truncate">{c.title}</span>
                  <span className="block text-[11px] text-slate-600">בתהליך · {c.pct}%</span>
                </span>
                <span className="text-[11px] font-bold text-violet-700 shrink-0 mr-2">{c.done}/{c.total}</span>
              </Link>
            ))}
            {model.finished.map((e) => {
              const course = courses.find((c) => c.key === e.module_key)
              return (
                <Link
                  key={e.module_key}
                  href="/lectures"
                  className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900 truncate">{course?.title || e.module_key}</span>
                    <span className="block text-[11px] text-emerald-700">הושלמה</span>
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                </Link>
              )
            })}
          </div>
        )}
      </div>

      {/* 5. פעולות */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { href: '/lectures', label: 'לומדות', icon: BookOpen },
          { href: '/trainings', label: 'תפריט אימונים', icon: CalendarDays },
          { href: '/notifications', label: 'התראות', icon: Bell },
        ].map((a) => (
          <QuickActionTile key={a.href} {...a} />
        ))}
      </div>
    </div>
  )
}
