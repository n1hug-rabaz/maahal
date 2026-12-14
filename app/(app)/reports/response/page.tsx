'use client'

import { useMemo, useState } from 'react'
import ReportTabs from '@/components/reports/ReportTabs'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import PeriodTabs from '@/components/reports/PeriodTabs'
import { useUserData } from '@/lib/hooks/useUserData'
import { useReportRequests } from '@/lib/hooks/useReportRequests'
import { averageResponseMs, formatDuration, responseHistogram, responseStats, type Period } from '@/lib/reports'

/** זמני תגובה — מהגשת הבקשה ועד ההחלטה. */
export default function ResponseReportPage() {
  const { fullName, role, militaryRank, militaryRole, loaded } = useUserData()
  const [period, setPeriod] = useState<Period>('all')
  const { requests, loading, error } = useReportRequests(loaded)

  const stats = useMemo(() => responseStats(requests, period), [requests, period])
  const avgMs = useMemo(() => averageResponseMs(requests, period), [requests, period])
  const histogram = useMemo(() => responseHistogram(requests, period), [requests, period])
  const decidedTotal = useMemo(() => histogram.reduce((sum, h) => sum + h.value, 0), [histogram])

  return (
    <>
      <ReportTabs />
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">זמני תגובה</h1>
        <p className="text-sm text-slate-600 mt-1">תוך כמה זמן מתקבלת החלטה על בקשה</p>
      </div>
      <PeriodTabs value={period} onChange={setPeriod} />
      {error && <ErrorNote message={error} />}

      {!loaded || loading ? (
        <LoadingCards count={3} height="h-24" />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 mb-5">
            <div className="rounded-2xl bg-blue-50 border border-blue-200 px-3 py-4 text-center">
              <div className="text-xl font-bold text-blue-900 leading-tight">
                {formatDuration(avgMs)}
              </div>
              <div className="text-xs text-blue-700 mt-1">זמן מענה ממוצע</div>
            </div>
            <div className="rounded-2xl bg-teal-50 border border-teal-200 px-3 py-4 text-center">
              <div className="text-2xl font-bold text-teal-800 tabular-nums">{stats.decided}</div>
              <div className="text-xs text-teal-700 mt-1">בקשות שנענו</div>
            </div>
            <div
              className={`rounded-2xl px-3 py-4 text-center border ${
                stats.slowPending > 0
                  ? 'bg-red-50 border-red-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div
                className={`text-2xl font-bold tabular-nums ${
                  stats.slowPending > 0 ? 'text-red-700' : 'text-slate-700'
                }`}
              >
                {stats.slowPending}
              </div>
              <div
                className={`text-xs mt-1 ${
                  stats.slowPending > 0 ? 'text-red-700' : 'text-slate-600'
                }`}
              >
                ממתינות מעל 48 שעות
              </div>
            </div>
          </div>

          <section className="rounded-2xl border border-slate-300 bg-white p-5 mb-5">
            <div className="flex items-baseline justify-between gap-3 mb-1">
              <h2 className="text-base font-bold text-slate-900">מהירות המענה</h2>
              <span className="text-xs text-slate-600">{decidedTotal} בקשות שנענו</span>
            </div>
            <p className="text-sm text-slate-600 mb-5">
              כמה זמן לקח להשיב לכל בקשה — מהר, סביר או איטי
            </p>

            {/* עמודות: כל טווח זמן בצבע משלו */}
            <div className="flex items-end justify-between gap-2 h-48 mb-2">
              {histogram.map((h, i) => {
                const palette = ['#16a34a', '#2563eb', '#f59e0b', '#dc2626']
                const maxVal = Math.max(1, ...histogram.map((x) => x.value))
                const heightPct = Math.round((h.value / maxVal) * 100)
                const pct = decidedTotal ? Math.round((h.value / decidedTotal) * 100) : 0
                return (
                  <div key={h.label} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
                    <span className="text-sm font-bold text-slate-800 tabular-nums">
                      {h.value > 0 ? h.value : ''}
                    </span>
                    <div
                      className="w-full max-w-[64px] rounded-t-lg transition-all"
                      style={{
                        height: `${h.value === 0 ? 3 : Math.max(10, heightPct)}%`,
                        backgroundColor: h.value === 0 ? '#e2e8f0' : palette[i],
                      }}
                      title={`${h.label}: ${h.value}`}
                    />
                    <div className="text-center">
                      <div className="text-[11px] font-medium text-slate-700 leading-tight">{h.label}</div>
                      <div className="text-[10px] text-slate-600 tabular-nums">{pct}%</div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-5 pt-4 border-t border-slate-100">
              {histogram.map((h, i) => {
                const dots = ['bg-green-700', 'bg-blue-600', 'bg-amber-500', 'bg-red-600']
                return (
                  <div key={h.label} className="flex items-center gap-1.5 text-xs text-slate-600">
                    <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${dots[i]}`} />
                    <span className="truncate">{h.label}</span>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-300 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900 mb-2">איך זה מחושב</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              הזמן נמדד מרגע הגשת הבקשה ועד קבלת ההחלטה — אישור, דחייה או ביטול.
              &quot;ממתינות מעל 48 שעות&quot; הן בקשות שעדיין מחכות להחלטה ועברו יומיים מאז
              שהוגשו — אלה שדורשות טיפול עכשיו.
            </p>
          </section>
        </>
      )}
    </>
  )
}
