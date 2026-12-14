'use client'

import { useMemo, useState } from 'react'
import ReportTabs from '@/components/reports/ReportTabs'
import BarChart from '@/components/ui/BarChart'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import PeriodTabs from '@/components/reports/PeriodTabs'
import { useUserData } from '@/lib/hooks/useUserData'
import { useReportRequests } from '@/lib/hooks/useReportRequests'
import { unitBreakdown, type Period } from '@/lib/reports'

/** פילוח יחידות — מי מבקש אימונים. */
export default function UnitsReportPage() {
  const { fullName, role, militaryRank, militaryRole, loaded } = useUserData()
  const [period, setPeriod] = useState<Period>('all')
  const { requests, loading, error } = useReportRequests(loaded)

  const units = useMemo(() => unitBreakdown(requests, period), [requests, period])

  return (
    <>
      <ReportTabs />
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">יחידות</h1>
        <p className="text-sm text-slate-600 mt-1">מי מבקש אימונים — לפי סימול יחידה</p>
      </div>
      <PeriodTabs value={period} onChange={setPeriod} />
      {error && <ErrorNote message={error} />}

      {!loaded || loading ? (
        <LoadingCards count={3} height="h-24" />
      ) : (
        <section className="rounded-2xl border border-slate-300 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900 mb-1">בקשות לפי סימול יחידה</h2>
          <p className="text-xs text-slate-600 mb-4">10 היחידות המובילות בתקופה</p>
          {units.length === 0 ? (
            <p className="text-sm text-slate-600">אין בקשות בתקופה הזו</p>
          ) : (
            <BarChart
              items={units.map((u, i) => ({
                ...u,
                tone: (['blue', 'teal', 'indigo', 'purple', 'pink', 'green'] as const)[i % 6],
              }))}
              unit="בקשות"
            />
          )}
        </section>
      )}
    </>
  )
}
