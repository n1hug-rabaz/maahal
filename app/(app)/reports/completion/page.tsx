'use client'

import { useEffect, useMemo, useState } from 'react'
import { useReportsDataFromServer } from '@/components/reports/ReportsDataProvider'
import ReportTabs from '@/components/reports/ReportTabs'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import { useUserData } from '@/lib/hooks/useUserData'
import { Users, BookOpen, CheckCircle2, Award, Star, AlertTriangle, TrendingDown } from 'lucide-react'

/**
 * דוח לומדות — מדידת אימוץ ואיכות.
 *
 * עקרונות העיצוב, ממחקרי learning-analytics dashboards:
 *  · כל התרשימים על מסך אחד, בלי גלילה בין "עמודים" של מידע.
 *  · כל תרשים עונה על שאלה אחת: השוואה (יחידות), התפלגות (ציונים, דירוג),
 *    מגמה/משפך (נשירה), ולא "עוד מספר".
 *  · המדד הקובע הוא אימוץ — לומדה היא רשות. השלמה נמדדת מתוך מי שהתחיל,
 *    מעבר מתוך מי שניגש. שלושה שברים שונים, שלוש אבחנות.
 *  · הדוח נגמר בפעולה: מי טרם התחיל, מי תקוע, מי נכשל — בשם ובסימול.
 */

interface Course { key: string; title: string; chapters: number; exam_questions: number; is_published: boolean }
interface Enrollment { user_id: string; module_key: string; started_at: string; last_seen_at: string; last_unit_id: number | null; completed_at: string | null }
interface Attempt { user_id: string; module_key: string; score: number; passed: boolean; taken_at: string }
interface Feedback { user_id: string; module_key: string; rating: number }
interface UserRow { id: string; full_name: string | null; unit_symbol: string | null }

const STUCK_DAYS = 14
const pct = (p: number, w: number) => (w > 0 ? Math.round((p / w) * 100) : 0)
const daysAgo = (iso: string | null) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : 9999)

/** פס אופקי עם תווית וערך — משמש לכל השוואה בדוח */
function Bar({ label, value, total, color = 'bg-slate-800', showPct = true }: {
  label: string; value: number; total: number; color?: string; showPct?: boolean
}) {
  const p = pct(value, total)
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] text-slate-600 w-24 shrink-0 truncate">{label}</span>
      <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full ${color} transition-all`} style={{ width: `${p}%` }} />
      </div>
      <span className="text-[11px] font-bold text-slate-700 w-12 text-left shrink-0">
        {showPct ? `${p}%` : value}
      </span>
    </div>
  )
}

export default function LearningReportPage() {
  const { loaded } = useUserData()
  // הנתונים מגיעים מהשרת עם ה-layout של הדוחות — אין בקשה מהדפדפן
  const server = useReportsDataFromServer()
  const courses = useMemo(() => (server?.courses ?? []) as unknown as Course[], [server])
  const enrollments = useMemo(() => (server?.enrollments ?? []) as unknown as Enrollment[], [server])
  const attempts = useMemo(() => (server?.examAttempts ?? []) as unknown as Attempt[], [server])
  const feedback = useMemo(() => (server?.learningFeedback ?? []) as unknown as Feedback[], [server])
  const users = useMemo(
    () => ((server?.users ?? []) as { id: string; full_name: string | null; unit_symbol: string | null }[])
      .map((u) => ({ id: u.id, full_name: u.full_name, unit_symbol: u.unit_symbol })) as UserRow[],
    [server]
  )

  const [error, setError] = useState<string | null>(null)
  const [openPanel, setOpenPanel] = useState<'none' | 'start' | 'stuck' | 'failed'>('none')

  const published = useMemo(() => courses.filter((c) => c.is_published), [courses])
  const totalUsers = users.length

  const stats = useMemo(() => {
    const started = new Set(enrollments.map((e) => e.user_id)).size
    const completed = new Set(enrollments.filter((e) => e.completed_at).map((e) => e.user_id)).size
    const takers = new Set(attempts.map((a) => a.user_id)).size
    const passed = new Set(attempts.filter((a) => a.passed).map((a) => a.user_id)).size
    const avgScore = attempts.length ? Math.round(attempts.reduce((s, a) => s + a.score, 0) / attempts.length) : 0
    const avgRating = feedback.length
      ? Math.round((feedback.reduce((s, f) => s + f.rating, 0) / feedback.length) * 10) / 10
      : 0
    return { started, completed, takers, passed, avgScore, avgRating }
  }, [enrollments, attempts, feedback])

  /** המשפך — השאלה: איפה נושרים */
  const funnel = useMemo(() => ([
    { label: 'כל המשתמשים', value: totalUsers, color: 'bg-slate-300' },
    { label: 'התחילו', value: stats.started, color: 'bg-blue-500' },
    { label: 'סיימו פרקים', value: stats.completed, color: 'bg-emerald-500' },
    { label: 'ניגשו למבחן', value: stats.takers, color: 'bg-amber-500' },
    { label: 'עברו', value: stats.passed, color: 'bg-green-700' },
  ]), [totalUsers, stats])

  /** התפלגות ציונים — ממוצע לבדו מסתיר התפלגות דו-שיאית */
  const scoreBuckets = useMemo(() => {
    const b = [0, 0, 0, 0, 0] // 0-59, 60-69, 70-79, 80-89, 90-100
    for (const a of attempts) {
      const i = a.score < 60 ? 0 : a.score < 70 ? 1 : a.score < 80 ? 2 : a.score < 90 ? 3 : 4
      b[i]++
    }
    return [
      { label: '0–59', value: b[0], color: 'bg-red-500' },
      { label: '60–69', value: b[1], color: 'bg-orange-500' },
      { label: '70–79', value: b[2], color: 'bg-amber-500' },
      { label: '80–89', value: b[3], color: 'bg-emerald-500' },
      { label: '90–100', value: b[4], color: 'bg-green-700' },
    ]
  }, [attempts])

  /** התפלגות דירוג — כמה כוכבים לכל דירוג */
  const ratingBuckets = useMemo(() => {
    const c = [0, 0, 0, 0, 0]
    for (const f of feedback) if (f.rating >= 1 && f.rating <= 5) c[f.rating - 1]++
    return [5, 4, 3, 2, 1].map((n) => ({ star: n, value: c[n - 1] }))
  }, [feedback])

  /** השוואה בין יחידות */
  const byUnit = useMemo(() => {
    const map = new Map<string, { unit: string; total: number; started: number; completed: number }>()
    for (const u of users) {
      const k = u.unit_symbol || 'ללא סימול'
      if (!map.has(k)) map.set(k, { unit: k, total: 0, started: 0, completed: 0 })
      map.get(k)!.total++
    }
    for (const e of enrollments) {
      const u = users.find((x) => x.id === e.user_id)
      if (!u) continue
      const row = map.get(u.unit_symbol || 'ללא סימול')
      if (!row) continue
      row.started++
      if (e.completed_at) row.completed++
    }
    return Array.from(map.values()).sort((a, b) => b.started - a.started)
  }, [users, enrollments])

  const attention = useMemo(() => {
    const enrolled = new Set(enrollments.map((e) => e.user_id))
    const notStarted = users.filter((u) => !enrolled.has(u.id))
    const stuck = enrollments
      .filter((e) => !e.completed_at && daysAgo(e.last_seen_at) >= STUCK_DAYS)
      .map((e) => {
        const u = users.find((x) => x.id === e.user_id)
        return { name: u?.full_name || '—', unit: u?.unit_symbol || '—', days: daysAgo(e.last_seen_at), unitId: e.last_unit_id }
      })
      .sort((a, b) => b.days - a.days)
    const byUser = new Map<string, Attempt[]>()
    for (const a of attempts) {
      const k = a.user_id
      if (!byUser.has(k)) byUser.set(k, [])
      byUser.get(k)!.push(a)
    }
    const failedTwice = Array.from(byUser.entries())
      .filter(([, list]) => list.length >= 2 && !list.some((x) => x.passed))
      .map(([uid, list]) => {
        const u = users.find((x) => x.id === uid)
        return { name: u?.full_name || '—', unit: u?.unit_symbol || '—', attempts: list.length, best: Math.max(...list.map((x) => x.score)) }
      })
    return { notStarted, stuck, failedTwice }
  }, [users, enrollments, attempts])

  if (error) return <div className="max-w-5xl mx-auto"><ReportTabs /><ErrorNote message={error} /></div>

  const card = 'bg-white rounded-2xl border border-slate-200 p-5'
  const label = 'text-[11px] font-bold text-slate-600 mb-1'
  const adoptionPct = pct(stats.started, totalUsers)
  // שיעור השלמה מחושב מכלל המשתמשים — אחרת הכרטיס מציג 100% מול
  // 17/17 בזמן שבמערכת 18 משתמשים, וזה נקרא כמו נתון שגוי.
  const completionPct = pct(stats.completed, totalUsers)
  const passPct = pct(stats.passed, stats.takers)

  return (
    <div className="max-w-5xl mx-auto">
      <ReportTabs />
      <h1 className="sr-only">דוח השלמת לומדות</h1>

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <div className={card}>
          <Users className="h-5 w-5 text-slate-600 mb-2" />
          <p className={label}>משתמשים</p>
          <p className="text-2xl font-bold text-slate-900">{totalUsers}</p>
        </div>
        <div className={card}>
          <BookOpen className="h-5 w-5 text-blue-500 mb-2" />
          <p className={label}>שיעור אימוץ</p>
          <p className="text-2xl font-bold text-slate-900">{adoptionPct}%</p>
          <p className="text-[11px] text-slate-600 mt-0.5">{stats.started} מתוך {totalUsers}</p>
        </div>
        <div className={card}>
          <CheckCircle2 className="h-5 w-5 text-emerald-500 mb-2" />
          <p className={label}>שיעור השלמה</p>
          <p className="text-2xl font-bold text-slate-900">{completionPct}%</p>
          <p className="text-[11px] text-slate-600 mt-0.5">{stats.completed} מתוך {totalUsers}</p>
        </div>
        <div className={card}>
          <Award className="h-5 w-5 text-amber-500 mb-2" />
          <p className={label}>ציון ממוצע</p>
          <p className="text-2xl font-bold text-slate-900">{stats.avgScore || '—'}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">{passPct}% עברו</p>
        </div>
        <div className={card}>
          <Star className="h-5 w-5 text-yellow-500 mb-2" />
          <p className={label}>דירוג ממוצע</p>
          <p className="text-2xl font-bold text-slate-900">{stats.avgRating ? `${stats.avgRating}/5` : '—'}</p>
          <p className="text-[11px] text-slate-600 mt-0.5">{feedback.length} דירגו</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mb-4">
        {/* משפך */}
        <div className={card}>
          <div className="flex items-center gap-2 mb-1">
            <TrendingDown className="h-4 w-4 text-slate-600" />
            <h2 className="text-base font-bold text-slate-900">המשפך</h2>
          </div>
          <p className="text-[11px] text-slate-600 mb-4">איפה הלומדים נושרים בכל שלב</p>
          <div className="space-y-3">
            {funnel.map((s, i) => {
              const drop = i > 0 ? funnel[i - 1].value - s.value : 0
              return (
                <div key={s.label}>
                  <Bar label={s.label} value={s.value} total={totalUsers} color={s.color} showPct={false} />
                  {i > 0 && drop > 0 && (
                    <p className="text-[10px] text-red-600 mr-6 mt-0.5">−{drop} נשירה</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* התפלגות ציונים */}
        <div className={card}>
          <h2 className="text-base font-bold text-slate-900 mb-1">התפלגות ציונים</h2>
          <p className="text-[11px] text-slate-600 mb-4">
            ממוצע לבדו מסתיר — 70 יכול להיות כולם באמצע או חצי 100 וחצי 40
          </p>
          {attempts.length === 0 ? (
            <p className="text-sm text-slate-600">אין ניסיונות עדיין</p>
          ) : (
            <div className="space-y-2.5">
              {scoreBuckets.map((b) => (
                <Bar key={b.label} label={b.label} value={b.value} total={attempts.length} color={b.color} showPct={false} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mb-4">
        {/* טור ימין: התפלגות דירוג ודירוג לפי לומדה */}
        <div className="space-y-4">
        {/* דירוג */}
        <div className={card}>
          <h2 className="text-base font-bold text-slate-900 mb-1">התפלגות דירוג</h2>
          <p className="text-[11px] text-slate-600 mb-4">{feedback.length} לומדים דירגו</p>
          {feedback.length === 0 ? (
            <p className="text-sm text-slate-600">אין דירוגים עדיין</p>
          ) : (
            <div className="space-y-2">
              {ratingBuckets.map((r) => (
                <div key={r.star} className="flex items-center gap-2">
                  <span className="flex items-center gap-0.5 w-16 shrink-0" dir="ltr">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={`h-3 w-3 ${i < r.star ? 'fill-yellow-400 text-yellow-400' : 'text-slate-200'}`} />
                    ))}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-yellow-400" style={{ width: `${pct(r.value, feedback.length)}%` }} />
                  </div>
                  <span className="text-[11px] font-bold text-slate-700 w-6 text-left">{r.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* דירוג לפי לומדה */}
        <div className={card}>
          <h2 className="text-base font-bold text-slate-900 mb-1">דירוג לפי לומדה</h2>
          <p className="text-[11px] text-slate-600 mb-4">הדירוג הממוצע בכל לומדה — לעומת הממוצע הכללי</p>
          {feedback.length === 0 ? (
            <p className="text-sm text-slate-600">אין דירוגים עדיין</p>
          ) : (
            <div className="space-y-2.5">
              {published
                .map((c) => {
                  const rs = feedback.filter((f) => f.module_key === c.key)
                  const avg = rs.length ? rs.reduce((a, f) => a + f.rating, 0) / rs.length : 0
                  return { title: c.title, avg, n: rs.length }
                })
                .sort((a, b) => b.avg - a.avg)
                .map((r) => (
                  <div key={r.title} className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 w-28 truncate">{r.title}</span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-yellow-400" style={{ width: `${pct(r.avg, 5)}%` }} />
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 w-16 text-left">
                      {r.n ? `${Math.round(r.avg * 10) / 10}/5 · ${r.n}` : '—'}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>

        </div>

        {/* טור שמאל: פילוח לפי יחידה */}
        <div className="space-y-4">
        {/* פילוח יחידות */}
        <div className={card}>
          <h2 className="text-base font-bold text-slate-900 mb-1">פילוח לפי יחידה</h2>
          <p className="text-[11px] text-slate-600 mb-4">כחול — התחילו · ירוק — סיימו</p>
          {byUnit.length === 0 ? (
            <p className="text-sm text-slate-600">אין נתונים</p>
          ) : (
            <div className="space-y-3">
              {byUnit.map((u) => (
                <div key={u.unit}>
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-[11px] font-semibold text-slate-800 truncate">{u.unit}</p>
                    <p className="text-[10px] text-slate-600 shrink-0 mr-2">{u.total} משתמשים</p>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden mb-1">
                    <div className="h-full bg-blue-500" style={{ width: `${pct(u.started, Math.max(u.total, 1))}%` }} />
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct(u.completed, Math.max(u.started, 1))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      </div>

      {/* פר לומדה */}
      <div className={`${card} mb-4`}>
        <h2 className="text-base font-bold text-slate-900 mb-3">פר לומדה</h2>
        <div className="space-y-2">
          {published.map((c) => {
            const enr = enrollments.filter((e) => e.module_key === c.key)
            const comp = enr.filter((e) => e.completed_at).length
            const cs = attempts.filter((a) => a.module_key === c.key)
            const passedC = new Set(cs.filter((a) => a.passed).map((a) => a.user_id)).size
            const ratings = feedback.filter((f) => f.module_key === c.key)
            const avgR = ratings.length ? Math.round((ratings.reduce((s, f) => s + f.rating, 0) / ratings.length) * 10) / 10 : 0
            const avgS = cs.length ? Math.round(cs.reduce((s, a) => s + a.score, 0) / cs.length) : 0
            const isExam = c.key === 'exam'
            return (
              <div key={c.key} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-bold text-slate-900">{c.title}</p>
                  {enr.length === 0 && c.key !== 'exam' && (
                    <span className="text-[10px] font-bold text-slate-600 bg-slate-100 rounded-full px-2 py-0.5">אין נתונים</span>
                  )}
                </div>
                {isExam ? (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div><p className={label}>ניגשו</p><p className="text-sm font-bold">{new Set(cs.map((a) => a.user_id)).size}</p></div>
                    <div><p className={label}>עברו</p><p className="text-sm font-bold">{passedC}</p></div>
                    <div><p className={label}>ציון ממוצע</p><p className="text-sm font-bold">{avgS || '—'}</p></div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    <div><p className={label}>אימוץ</p><p className="text-sm font-bold">{pct(enr.length, totalUsers)}%</p></div>
                    <div><p className={label}>השלמה</p><p className="text-sm font-bold">{pct(comp, enr.length)}%</p></div>
                    <div><p className={label}>ציון</p><p className="text-sm font-bold">{avgS || '—'}</p></div>
                    <div><p className={label}>דירוג ממוצע</p><p className="text-sm font-bold">{avgR ? `${avgR}/5` : '—'}</p></div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* דרוש טיפול */}
      <div className={card}>
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <h2 className="text-base font-bold text-slate-900">דרוש טיפול</h2>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {([
            { k: 'start' as const, n: attention.notStarted.length, t: 'טרם התחילו', c: 'border-slate-300' },
            { k: 'stuck' as const, n: attention.stuck.length, t: 'תקועים', c: 'border-amber-300' },
            { k: 'failed' as const, n: attention.failedTwice.length, t: 'נכשלו פעמיים', c: 'border-red-300' },
          ]).map((x) => (
            <button
              key={x.k}
              type="button"
              onClick={() => setOpenPanel((p) => (p === x.k ? 'none' : x.k))}
              className={`rounded-xl border-2 ${x.c} ${openPanel === x.k ? 'bg-slate-50' : 'bg-white'} py-3 transition-colors`}
            >
              <p className="text-xl font-bold text-slate-900">{x.n}</p>
              <p className="text-[11px] text-slate-600">{x.t}</p>
            </button>
          ))}
        </div>

        {openPanel === 'start' && (
          <div className="mt-3 space-y-1">
            {attention.notStarted.map((u) => (
              <div key={u.id} className="flex justify-between text-xs bg-slate-50 rounded-lg px-3 py-2">
                <span className="font-semibold">{u.full_name || '—'}</span>
                <span className="text-slate-600">{u.unit_symbol || '—'}</span>
              </div>
            ))}
          </div>
        )}
        {openPanel === 'stuck' && (
          <div className="mt-3 space-y-1">
            {attention.stuck.length === 0 ? <p className="text-xs text-slate-600">אין תקועים</p> :
              attention.stuck.map((s, i) => (
                <div key={i} className="flex justify-between text-xs bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                  <span className="font-semibold">{s.name}</span>
                  <span className="text-slate-600">פרק {s.unitId ?? '—'}</span>
                  <span className="text-amber-700 font-bold">{s.days} יום</span>
                </div>
              ))}
          </div>
        )}
        {openPanel === 'failed' && (
          <div className="mt-3 space-y-1">
            {attention.failedTwice.length === 0 ? <p className="text-xs text-slate-600">אין</p> :
              attention.failedTwice.map((f, i) => (
                <div key={i} className="flex justify-between text-xs bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                  <span className="font-semibold">{f.name}</span>
                  <span className="text-slate-600">{f.attempts} ניסיונות</span>
                  <span className="text-red-700 font-bold">שיא {f.best}</span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  )
}
