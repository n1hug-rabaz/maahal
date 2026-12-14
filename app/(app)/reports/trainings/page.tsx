'use client'

import { useMemo, useState } from 'react'
import ReportTabs from '@/components/reports/ReportTabs'
import DonutChart from '@/components/ui/DonutChart'
import ColumnChart from '@/components/ui/ColumnChart'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import PeriodTabs from '@/components/reports/PeriodTabs'
import { useUserData } from '@/lib/hooks/useUserData'
import { useReportRequests } from '@/lib/hooks/useReportRequests'
import { completionRate, countByBucket, monthlySeries, type Period } from '@/lib/reports'

export default function TrainingsReportPage() {
  const { fullName, role, militaryRank, militaryRole, loaded } = useUserData()
  const [period, setPeriod] = useState<Period>('all')
  const { requests, loading, error } = useReportRequests(loaded)

  const counts = useMemo(() => countByBucket(requests, period), [requests, period])
  const series = useMemo(() => monthlySeries(requests), [requests])
  const total = useMemo(() => Object.values(counts).reduce((s, n) => s + n, 0), [counts])

  return (
    <>
      <ReportTabs />
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">דוח אימונים</h1>
        <p className="text-sm text-slate-600 mt-1">כמה אימונים בוצעו, ומה קרה לכל בקשה</p>
      </div>
      <PeriodTabs value={period} onChange={setPeriod} />
      {error && <ErrorNote message={error} />}
      {!loaded || loading ? (
        <LoadingCards count={3} height="h-28" />
      ) : (
        <>
          <section className="rounded-2xl border border-slate-300 bg-white p-5 mb-5">
            <h2 className="text-base font-bold text-slate-900 mb-4">תוצאות האימונים</h2>
            {total === 0 ? (
              <p className="text-sm text-slate-600">אין אימונים בתקופה הזו</p>
            ) : (
              <>
                <DonutChart
                  centerLabel="אימונים"
                  slices={[
                    { label: 'הושלמו', value: counts.done, color: '#16a34a' },
                    { label: 'מתוכננים', value: counts.planned, color: '#2563eb' },
                    { label: 'ממתינים', value: counts.pending, color: '#f59e0b' },
                    { label: 'נדחו', value: counts.rejected, color: '#dc2626' },
                    { label: 'בוטלו', value: counts.cancelled, color: '#94a3b8' },
                  ]}
                />
                <p className="text-xs text-slate-600 mt-4 pt-3 border-t border-slate-100">
                  אחוז השלמה:{' '}
                  <span className="font-bold text-green-700">{completionRate(counts)}%</span> — מתוך
                  האימונים שאושרו
                </p>
              </>
            )}
          </section>
          <section className="rounded-2xl border border-slate-300 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900 mb-1">אימונים לפי חודש</h2>
            <p className="text-xs text-slate-600 mb-4">12 החודשים האחרונים</p>
            <ColumnChart items={series} />
          </section>
        </>
      )}
    </>
  )
}
