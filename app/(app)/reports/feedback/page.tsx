'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useReportsDataFromServer } from '@/components/reports/ReportsDataProvider'
import ReportTabs from '@/components/reports/ReportTabs'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import { useUserData } from '@/lib/hooks/useUserData'
import { zoneLabel, locationLabel } from '@/lib/labels'
import Modal from '@/components/ui/Modal'
import { Star, MessageSquare, Users, TrendingUp, Quote, X } from 'lucide-react'

/**
 * דוח משובים.
 *
 * שלושה מדדים נפרדים — חונך, קצין, אימון — כי הם אשמים שונים cuando
 * הציון נמוך. בנוסף: דירוג ממוצע לכל חונך (שנכנס גם לחיילי המגמה),
 * ופירוט נקודות לשימור ולשיפור.
 */

interface FeedbackRow {
  id: string
  request_id: string
  user_id: string
  clarity: number | null
  realism: number | null
  tools: number | null
  instructor_score: number | null
  readiness: number | null
  officer_score: number | null
  envelope: number | null
  keep: string | null
  improve: string | null
  created_at: string
}
interface Assignment { request_id: string; user_id: string; assignment_role: string; is_lead_instructor: boolean }
interface UserRow { id: string; full_name: string | null; military_role: string | null }
interface RequestRow { id: string; request_data: Record<string, unknown> | null; closed_at: string | null; completed_at: string | null }

const avg = (arr: (number | null)[]) => {
  const v = arr.filter((x): x is number => typeof x === 'number')
  return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null
}

const dateIL = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

/**
 * כוכבי דירוג — כולל חצי כוכב, לפי הממוצע.
 * הצביעה נעשית בגרדיאנט על הטקסט עצמו, כך שכוכב חלקי נראה חלקי.
 */
function Stars({ value }: { value: number }) {
  const v = Math.max(0, Math.min(5, value))
  return (
    <div className="flex items-center gap-0.5" dir="ltr">
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.round(Math.max(0, Math.min(1, v - i)) * 100)
        return (
          <span
            key={i}
            className="text-base leading-none"
            style={{
              background: `linear-gradient(90deg, #f59e0b ${fill}%, #e2e8f0 ${fill}%)`,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            ★
          </span>
        )
      })}
      <span className="text-[11px] font-bold text-slate-600 mr-1.5">{v.toFixed(1)}</span>
    </div>
  )
}

export default function FeedbackReportPage() {
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<(typeof model.rows)[number] | null>(null)
  const [mentor, setMentor] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const searchParams = useSearchParams()
  const focusRequestId = searchParams.get('focus')

  // כל הנתונים מגיעים מהשרת עם ה-layout של הדוחות
  const server = useReportsDataFromServer()
  const feedback = useMemo(
    () => ((server?.trainingFeedback ?? []) as unknown as FeedbackRow[])
      .slice()
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),
    [server]
  )
  const assignments = useMemo(() => (server?.assignments ?? []) as unknown as Assignment[], [server])
  const users = useMemo(
    () => ((server?.users ?? []) as { id: string; full_name: string | null; military_role: string | null }[])
      .map((u) => ({ id: u.id, full_name: u.full_name, military_role: u.military_role })) as UserRow[],
    [server]
  )
  const requests = useMemo(
    () => ((server?.requests ?? []) as unknown as RequestRow[]).map((r) => ({
      id: r.id, request_data: r.request_data, closed_at: r.closed_at, completed_at: r.completed_at,
    })),
    [server]
  )

  const model = useMemo(() => {
    const names = new Map(users.map((u) => [u.id, u.full_name || '—']))
    const roles = new Map(users.map((u) => [u.id, u.military_role || '']))
    const byRequest = new Map(requests.map((r) => [r.id, r]))

    const trainingScore = (f: FeedbackRow) =>
      avg([f.clarity, f.realism, f.tools, f.readiness, f.envelope])

    const completedCount = requests.filter((r) => r.completed_at).length
    const responseRate = completedCount
      ? Math.round((feedback.length / completedCount) * 100)
      : null

    const totals = {
      count: feedback.length,
      completedCount,
      responseRate,
      instructor: avg(feedback.map((f) => f.instructor_score)),
      officer: avg(feedback.map((f) => f.officer_score)),
      training: avg(feedback.map(trainingScore)),
    }

    // דירוג לכל איש סגל — לפי השיבוץ לאותו אימון
    const staffMap = new Map<string, { name: string; role: string; scores: number[]; lead: number }>()
    for (const f of feedback) {
      const staff = assignments.filter((a) => a.request_id === f.request_id)
      for (const a of staff) {
        // קצין נמדד בשאלת ההיערכות (officer_score), חונך בשאלת המקצועיות
        const score = a.assignment_role === 'officer' ? f.officer_score : f.instructor_score
        if (typeof score !== 'number') continue
        const key = a.user_id
        if (!staffMap.has(key)) {
          staffMap.set(key, { name: names.get(key) || '—', role: roles.get(key) || '', scores: [], lead: 0 })
        }
        staffMap.get(key)!.scores.push(score)
        if (a.is_lead_instructor) staffMap.get(key)!.lead++
      }
    }
    const staff = Array.from(staffMap.values())
      .map((s) => ({ ...s, average: avg(s.scores) ?? 0, count: s.scores.length }))
      .sort((a, b) => b.average - a.average)

    const rows = feedback.map((f) => {
      const req = f.request_id ? byRequest.get(f.request_id) : null
      const data = req?.request_data || {}
      const zone = zoneLabel(data.zone, '')
      const place = locationLabel(data.locationType, '')
      const staffNames = (assignments || [])
        .filter((a) => a.request_id === f.request_id)
        .map((a) => names.get(a.user_id) || '')
        .filter(Boolean)
      return {
        ...f,
        staffNames,
        who: names.get(f.user_id) || '—',
        place,
        zone,
        unitCode: String(data.unitCode || ''),
        training: trainingScore(f),
        date: dateIL(f.created_at),
      }
    })

    return { totals, staff, rows }
  }, [feedback, assignments, users, requests])

  // אפשרויות הסינון — חונך וקצין, לפי מי שהיה משובץ לאימון
  const staffCounts = new Map<string, number>()
  for (const r of model.rows) {
    for (const n of r.staffNames) staffCounts.set(n, (staffCounts.get(n) || 0) + 1)
  }
  const staffOptions = Array.from(staffCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
  const visibleRows = mentor ? model.rows.filter((r) => r.staffNames.includes(mentor)) : model.rows

  // התראת משוב: ?focus=<request_id> — גולל לרשומה ומדגיש אותה. בלי לפתוח
  // את הסיכום: כמו קישור לאימון, העברת הפוקוס היא כל הפעולה.
  // אותו דפוס בדיוק כמו קישור לאימון ב-/my-trainings.
  useEffect(() => {
    if (!focusRequestId || !model.rows.length) return
    const row = model.rows.find((r) => r.request_id === focusRequestId)
    if (!row) return
    setMentor(null)
    setHighlightId(row.id)
    let tries = 0
    const iv = setInterval(() => {
      const el = document.querySelector(`[data-feedback-id="${row.id}"]`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        clearInterval(iv)
        return
      }
      if (++tries > 20) clearInterval(iv)
    }, 300)
    const t = setTimeout(() => {
      setHighlightId(null)
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, '', window.location.pathname)
      }
    }, 8000)
    return () => { clearInterval(iv); clearTimeout(t) }
  }, [focusRequestId, model.rows])

  if (error) return <div className="max-w-5xl mx-auto"><ReportTabs /><ErrorNote message={error} /></div>

  const card = 'bg-white rounded-2xl border border-slate-200 p-4'
  const label = 'text-[11px] font-bold text-slate-600'

  return (
    <div className="max-w-5xl mx-auto pb-24">
      <h1 className="sr-only">דוח משובים</h1>
      <ReportTabs />

      {model.totals.count === 0 ? (
        <div className={`${card} p-10 text-center`}>
          <MessageSquare className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-900 mb-1">אין משובים עדיין</p>
          <p className="text-xs text-slate-600">הם יופיעו כאן אחרי שהמשתמשים ימלאו על אימונים שהסתיימו.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
            <div className={card}>
              <MessageSquare className="h-5 w-5 text-violet-500 mb-2" />
              <p className={label}>משובים</p>
              <p className="text-2xl font-bold text-slate-900">{model.totals.count}</p>
            </div>
            <div className={card}>
              <Star className="h-5 w-5 text-amber-500 mb-2" />
              <p className={label}>ציון חונך</p>
              <p className="text-2xl font-bold text-slate-900">{model.totals.instructor ?? '—'}</p>
            </div>
            <div className={card}>
              <Users className="h-5 w-5 text-blue-500 mb-2" />
              <p className={label}>ציון קצין</p>
              <p className="text-2xl font-bold text-slate-900">{model.totals.officer ?? '—'}</p>
            </div>
            <div className={card}>
              <TrendingUp className="h-5 w-5 text-emerald-500 mb-2" />
              <p className={label}>ציון האימון</p>
              <p className="text-2xl font-bold text-slate-900">{model.totals.training ?? '—'}</p>
            </div>
            <div className={card}>
              <Quote className="h-5 w-5 text-slate-600 mb-2" />
              <p className={label}>אחוז מענה</p>
              <p className={`text-2xl font-bold ${
                (model.totals.responseRate ?? 0) >= 70 ? 'text-emerald-700'
                : (model.totals.responseRate ?? 0) >= 40 ? 'text-amber-700' : 'text-red-700'
              }`}>
                {model.totals.responseRate === null ? '—' : `${model.totals.responseRate}%`}
              </p>
              <p className="text-[10px] text-slate-600 mt-0.5">
                {model.totals.count} מתוך {model.totals.completedCount} אימונים
              </p>
            </div>
          </div>

          {/* דירוג אנשי סגל */}
          <div className={`${card} mb-4`}>
            <h2 className="text-sm font-bold text-slate-900 mb-1">דירוג אנשי סגל</h2>
            <p className="text-[11px] text-slate-600 mb-3">חונך נמדד בשאלת המקצועיות, קצין בשאלת ההיערכות — כל אחד לפי מה שנשאל עליו</p>
            {model.staff.length === 0 ? (
              <p className="text-sm text-slate-600">אין נתונים</p>
            ) : (
              <div className="space-y-2">
                {model.staff.map((s) => (
                  <div key={s.name} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{s.name}</p>
                        <p className="text-[11px] text-slate-600 truncate">{s.role || '—'}</p>
                      </div>
                      <div className="text-left shrink-0">
                        <p className="text-lg font-bold text-slate-900">{s.average}</p>
                        <p className="text-[10px] text-slate-600">{s.count} משובים</p>
                      </div>
                    </div>
                    <Stars value={s.average} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* משובים */}
          <div className={card}>
            <h2 className="text-sm font-bold text-slate-900 mb-3">המשובים</h2>

            {/* סינון לפי חונך — כל משוב מוצג תחת מי שהעביר אותו */}
            {staffOptions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                <button
                  type="button"
                  onClick={() => setMentor(null)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold border transition-colors ${
                    mentor === null ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  כל החונכים ({model.rows.length})
                </button>
                {staffOptions.map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setMentor(m.name)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold border transition-colors ${
                      mentor === m.name ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {m.name} ({m.count})
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-3">
              {visibleRows.map((r) => (
                <div
                  key={r.id}
                  data-feedback-id={r.id}
                  onClick={() => setSelected(r)}
                  className={`rounded-xl border p-3 cursor-pointer hover:shadow-sm transition-all ${
                    highlightId === r.id
                      ? 'border-blue-400 ring-2 ring-blue-300 bg-blue-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{r.who}</p>
                      <p className="text-[11px] text-slate-600">
                        {r.zone || '—'}{r.place ? ` · ${r.place}` : ''}{r.unitCode ? ` · יחידה ${r.unitCode}` : ''} · {r.date}
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">חונך {r.instructor_score ?? '—'}</span>
                      <span className="text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5">קצין {r.officer_score ?? '—'}</span>
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">אימון {r.training ?? '—'}</span>
                    </div>
                  </div>
                  {r.keep && (
                    <p className="text-[12px] text-slate-700 leading-5 mb-1">
                      <span className="font-bold text-emerald-700">שימור: </span>{r.keep}
                    </p>
                  )}
                  {r.improve && (
                    <p className="text-[12px] text-slate-700 leading-5">
                      <span className="font-bold text-red-700">שיפור: </span>{r.improve}
                    </p>
                  )}
                  {!r.keep && !r.improve && (
                    <p className="text-[11px] text-slate-600 flex items-center gap-1">
                      <Quote className="h-3 w-3" />
                      ללא הערות טקסט
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        label="סיכום המשוב"
      >
        {selected && (
          <div className="w-full max-w-md mx-auto bg-white rounded-2xl p-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">סיכום המשוב</h2>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {selected.who} · {selected.zone || '—'}{selected.place ? ` · ${selected.place}` : ''}{selected.unitCode ? ` · יחידה ${selected.unitCode}` : ''} · {selected.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="סגירה"
                className="shrink-0 h-9 w-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4">
              {([
                ['חונך', selected.instructor_score, 'text-amber-800 bg-amber-50 border-amber-200'],
                ['קצין', selected.officer_score, 'text-blue-800 bg-blue-50 border-blue-200'],
                ['אימון', selected.training, 'text-emerald-800 bg-emerald-50 border-emerald-200'],
              ] as [string, number | null, string][]).map(([t, v, cls]) => (
                <div key={t} className={`rounded-xl border px-3 py-2.5 text-center ${cls}`}>
                  <p className="text-[10px] font-bold opacity-80">{t}</p>
                  <p className="text-xl font-bold">{v ?? '—'}</p>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 mb-4">
              {([
                ['בהירות ההעברה', selected.clarity],
                ['ריאליזם ותיאום לשטח', selected.realism],
                ['כלים מעשיים', selected.tools],
                ['מקצועיות החונך', selected.instructor_score],
                ['מוכנות מבצעית', selected.readiness],
                ['ארגון והיערכות', selected.officer_score],
                ['מעטפת האימון', selected.envelope],
              ] as [string, number | null][]).map(([t, v]) => (
                <div key={t} className="flex items-center gap-2">
                  <span className="text-[12px] text-slate-700 flex-1">{t}</span>
                  <div className="flex gap-0.5" dir="ltr">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={`h-3.5 w-3.5 ${(v || 0) >= n ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-bold text-slate-600 w-4 text-left">{v ?? '—'}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <p className="text-[11px] font-bold text-emerald-800 mb-1">נקודות לשימור</p>
                <p className="text-[12px] text-slate-800 leading-5">{selected.keep || 'לא הוזן'}</p>
              </div>
              <div className="rounded-xl bg-red-50 border border-red-200 p-3">
                <p className="text-[11px] font-bold text-red-800 mb-1">נקודות לשיפור</p>
                <p className="text-[12px] text-slate-800 leading-5">{selected.improve || 'לא הוזן'}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
