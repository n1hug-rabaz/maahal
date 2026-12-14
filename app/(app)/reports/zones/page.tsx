'use client'

import { useMemo, useState } from 'react'
import ReportTabs from '@/components/reports/ReportTabs'
import PeriodTabs from '@/components/reports/PeriodTabs'
import DonutChart from '@/components/ui/DonutChart'
import ColumnChart from '@/components/ui/ColumnChart'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import { useUserData } from '@/lib/hooks/useUserData'
import { useReportRequests } from '@/lib/hooks/useReportRequests'
import { zoneBreakdown, type Period } from '@/lib/reports'

/* צבע לכל גזרה — קבוע, כדי שאותו אזור ייראה אותו דבר בכל מקום */
const ZONE_COLORS: Record<string, string> = {
  north: '#2563eb',
  center: '#16a34a',
  south: '#f59e0b',
  home: '#7c3aed',
  unknown: '#94a3b8',
}

/**
 * דוח גזרות — איפה המגמה מאמנת.
 *
 * טבעת מציגה את ההתפלגות בין הגזרות, ועמודות מראות את אותה תמונה בהשוואה
 * ישרה. הכותרת מציינת מי הגזרה המובילה, כי זו השאלה שהדוח בא לענות עליה.
 */
export default function ZonesReportPage() {
  const { fullName, role, militaryRank, militaryRole, loaded } = useUserData()
  const [period, setPeriod] = useState<Period>('all')
  const { requests, loading, error } = useReportRequests(loaded)

  const zones = useMemo(() => zoneBreakdown(requests, period), [requests, period])
  const total = zones.reduce((s, z) => s + z.value, 0)
  const top = zones[0]

  return (
    <>
      <ReportTabs />
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">גזרות</h1>
        <p className="text-sm text-slate-600 mt-1">איפה המגמה מאמנת — לפי גזרה</p>
      </div>
      <PeriodTabs value={period} onChange={setPeriod} />
      {error && <ErrorNote message={error} />}

      {!loaded || loading ? (
        <LoadingCards count={3} height="h-24" />
      ) : total === 0 ? (
        <p className="text-sm text-slate-600">אין אימונים בתקופה הזו</p>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-300 bg-white p-5 mb-5">
            <h2 className="text-base font-bold text-slate-900 mb-4">
              התפלגות בין הגזרות
            </h2>
            <DonutChart
              centerLabel="אימונים"
              slices={zones.map((z) => ({
                label: z.label,
                value: z.value,
                color: ZONE_COLORS[z.key] || '#94a3b8',
              }))}
            />
            {top && (
              <p className="text-xs text-slate-600 mt-4 pt-3 border-t border-slate-100">
                הגזרה המובילה: <span className="font-bold text-slate-800">{top.label}</span> —{' '}
                {top.value} אימונים ({Math.round((top.value / total) * 100)}% מהפעילות)
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-300 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900 mb-1">השוואה בין הגזרות</h2>
            <p className="text-xs text-slate-600 mb-4">מספר אימונים בכל גזרה</p>
            <ColumnChart
              items={zones.map((z) => ({
                label: z.label,
                value: z.value,
                color: ZONE_COLORS[z.key] || '#94a3b8',
              }))}
            />
          </section>
        </>
      )}
    </>
  )
}
