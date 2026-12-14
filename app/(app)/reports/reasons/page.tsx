'use client'

import { useMemo, useState } from 'react'
import { Ban, CalendarDays, XCircle } from 'lucide-react'
import ReportTabs from '@/components/reports/ReportTabs'
import DonutChart from '@/components/ui/DonutChart'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import PeriodTabs from '@/components/reports/PeriodTabs'
import TrainingSummaryModal from '@/components/dashboard/TrainingSummaryModal'
import { useUserData } from '@/lib/hooks/useUserData'
import { useReportRequests } from '@/lib/hooks/useReportRequests'
import { formatDateDMY } from '@/lib/formatDate'
import { getTrainingName } from '@/lib/trainings/catalog'
import { closedRequests, reasonBreakdown, type Period } from '@/lib/reports'
import type { TrainingRequestRow } from '@/lib/trainingRequests'

type Kind = 'rejected' | 'cancelled'

/* דחייה בכתום, ביטול באדום — אותו צבע לאורך כל המסך */
const KIND_STYLE: Record<
  Kind,
  {
    solid: string
    soft: string
    softText: string
    softBorder: string
    palette: string[]
  }
> = {
  rejected: {
    solid: 'bg-orange-600 text-white shadow-sm',
    soft: 'bg-orange-50',
    softText: 'text-orange-800',
    softBorder: 'border-orange-200',
    palette: ['#ea580c', '#f59e0b', '#fb923c', '#d97706', '#c2410c'],
  },
  cancelled: {
    solid: 'bg-red-600 text-white shadow-sm',
    soft: 'bg-red-50',
    softText: 'text-red-800',
    softBorder: 'border-red-200',
    palette: ['#dc2626', '#ef4444', '#b91c1c', '#f87171', '#991b1b'],
  },
}

/** סיבות דחייה וביטול — למה אימונים נופלים, וכל אימון לעצמו. */
export default function ReasonsReportPage() {
  const { fullName, role, militaryRank, militaryRole, loaded } = useUserData()
  const [period, setPeriod] = useState<Period>('all')
  const [kind, setKind] = useState<Kind>('rejected')
  const [selected, setSelected] = useState<TrainingRequestRow | null>(null)
  const { requests, loading, error } = useReportRequests(loaded)

  const rejected = useMemo(() => reasonBreakdown(requests, period, 'rejected'), [requests, period])
  const cancelled = useMemo(() => reasonBreakdown(requests, period, 'cancelled'), [requests, period])
  const closed = useMemo(() => closedRequests(requests, period), [requests, period])

  const items = kind === 'rejected' ? rejected : cancelled
  const style = KIND_STYLE[kind]
  const total = items.reduce((sum, i) => sum + i.value, 0)
  const top = items[0]

  /* האימונים של הסוג הנבחר, מהחדש לישן */
  const rows = useMemo(
    () =>
      closed
        .filter((r) => r.status === kind)
        .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),
    [closed, kind],
  )

  const tabs: { key: Kind; label: string; count: number; icon: typeof Ban }[] = [
    { key: 'rejected', label: 'סיבות דחייה', count: rejected.reduce((s, i) => s + i.value, 0), icon: XCircle },
    { key: 'cancelled', label: 'סיבות ביטול', count: cancelled.reduce((s, i) => s + i.value, 0), icon: Ban },
  ]

  return (
    <>
      <ReportTabs />
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">ביטולים</h1>
        <p className="text-sm text-slate-600 mt-1">למה אימונים נדחו או בוטלו</p>
      </div>
      <PeriodTabs value={period} onChange={setPeriod} />
      {error && <ErrorNote message={error} />}

      {!loaded || loading ? (
        <LoadingCards count={2} height="h-24" />
      ) : (
        <>
          {/* כרטיסייה לכל סוג */}
          <div className="grid grid-cols-2 gap-2 mb-4" role="tablist" aria-label="סוג הביטול">
            {tabs.map((t) => {
              const Icon = t.icon
              const active = kind === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setKind(t.key)}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 min-h-[52px] text-sm font-semibold transition-colors ${
                    active
                      ? KIND_STYLE[t.key].solid
                      : 'bg-white text-slate-600 border border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.label}</span>
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                      active ? 'bg-white/20' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              )
            })}
          </div>

          {items.length === 0 ? (
            <section className="rounded-2xl border border-slate-300 bg-white p-8 text-center">
              <p className="text-sm text-slate-600">אין נתונים בתקופה הזו</p>
            </section>
          ) : (
            <>
              {/* התפלגות הסיבות */}
              <section className="rounded-2xl border border-slate-300 bg-white p-5 mb-4">
                <div className="flex items-baseline justify-between gap-3 mb-4">
                  <h2 className="text-base font-bold text-slate-900">
                    {kind === 'rejected' ? 'התפלגות סיבות הדחייה' : 'התפלגות סיבות הביטול'}
                  </h2>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-lg shrink-0 font-medium border ${style.soft} ${style.softText} ${style.softBorder}`}
                  >
                    {total} אימונים
                  </span>
                </div>

                <DonutChart
                  centerLabel="אימונים"
                  slices={items.map((i, idx) => ({
                    label: i.label,
                    value: i.value,
                    color: style.palette[idx % style.palette.length],
                  }))}
                />

                {/* כל סיבה — מילוי בהיר כמו תג התפקיד, לא צבע מלא */}
                <div className="space-y-2 mt-4 pt-4 border-t border-slate-100">
                  {items.map((item, idx) => {
                    const color = style.palette[idx % style.palette.length]
                    const pct = total ? Math.round((item.value / total) * 100) : 0
                    return (
                      <div
                        key={item.label}
                        className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 ${style.soft} ${style.softBorder}`}
                      >
                        <span
                          className="w-1 h-8 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className={`text-sm font-medium flex-1 min-w-0 truncate ${style.softText}`}>
                          {item.label}
                        </span>
                        <span className={`text-xs font-bold tabular-nums shrink-0 ${style.softText}`}>
                          {item.value} · {pct}%
                        </span>
                      </div>
                    )
                  })}
                </div>

                {top && (
                  <p className="text-xs text-slate-600 mt-3">
                    הסיבה השכיחה: <span className="font-bold text-slate-800">{top.label}</span>
                  </p>
                )}
              </section>

              {/* כל אימון — כרטיסייה משלו, לחיצה פותחת את הסיכום */}
              <h2 className="text-sm font-bold text-slate-800 mb-2">
                {kind === 'rejected' ? 'האימונים שנדחו' : 'האימונים שבוטלו'}
              </h2>
              {rows.length === 0 ? (
                <p className="text-sm text-slate-600">אין אימונים בתקופה הזו</p>
              ) : (
                <ul className="space-y-2">
                  {rows.map((r) => {
                    const date = r.request_data?.times?.[0]?.date || ''
                    const names = (r.request_data?.trainingIds || [])
                      .map((id) => getTrainingName(id))
                      .filter(Boolean)
                      .join(', ')
                    const reason =
                      (kind === 'rejected' ? r.rejection_reason : r.cancellation_reason) ||
                      'לא צוינה סיבה'
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => setSelected(r)}
                          className={`w-full text-right rounded-xl border px-4 py-3 min-h-[64px] transition-shadow hover:shadow-sm ${style.soft} ${style.softBorder}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className={`font-medium text-sm leading-6 ${style.softText}`}>
                              {names || 'אימון'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs text-slate-600 shrink-0 mt-0.5">
                              <CalendarDays className="h-3.5 w-3.5" />
                              <span dir="ltr">{formatDateDMY(date)}</span>
                            </span>
                          </div>
                          <div className={`text-xs mt-1 truncate ${style.softText} opacity-80`}>
                            {reason}
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}

          <TrainingSummaryModal
            open={!!selected}
            onClose={() => setSelected(null)}
            request={selected}
          />
        </>
      )}
    </>
  )
}
