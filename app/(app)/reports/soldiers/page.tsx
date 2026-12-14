'use client'

import { useEffect, useMemo, useState } from 'react'
import { useReportsDataFromServer } from '@/components/reports/ReportsDataProvider'
import ReportTabs from '@/components/reports/ReportTabs'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import SoldierDetailModal, { type SoldierRow } from '@/components/reports/SoldierDetailModal'
import { useUserData } from '@/lib/hooks/useUserData'

interface SoldierStat {
  soldier_id: string
  user_id: string | null
  full_name: string
  military_rank: string | null
  military_role: string | null
  as_officer: number
  as_instructor: number
  as_lead: number
  completed: number
  planned: number
  last_training: string | null
}

/**
 * דוח חיילים — כמה אימונים לכל חייל.
 *
 * הסיכום מחושב במסד (soldier_training_stats) ולא בדפדפן: הצלבת כל השיבוצים
 * עם כל הבקשות גדלה מהר, והמסד עושה את זה טוב יותר.
 */
export default function SoldiersReportPage() {
  const { fullName, role, militaryRank, militaryRole, loaded } = useUserData()


  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<SoldierRow | null>(null)

  // הדוח מגיע מהשרת עם ה-layout של הדוחות — אין בקשה מהדפדפן
  const server = useReportsDataFromServer()
  const rows = useMemo(() => {
    // מפקד המגמה אינו נכלל בדוח חיילים — הוא מפקד, לא נמדד
    const skip = new Set(
      ((server?.users ?? []) as { id: string; role: string | null }[])
        .filter((u) => u.role === 'division_admin' || u.role === 'super_admin')
        .map((u) => u.id)
    )
    return ((server?.soldierStats ?? []) as unknown as SoldierStat[])
      .filter((r) => !r.user_id || !skip.has(r.user_id))
  }, [server])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (r) =>
        (r.full_name || '').toLowerCase().includes(q) ||
        (r.military_rank || '').toLowerCase().includes(q) ||
        (r.military_role || '').toLowerCase().includes(q),
    )
  }, [rows, query])

  return (
    <>
      <ReportTabs />
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">חיילים</h1>
        <p className="text-sm text-slate-600 mt-1">כל חייל במגמה — כמה אימונים, ובאיזה תפקיד</p>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="חיפוש לפי שם, דרגה או תפקיד"
        aria-label="חיפוש חייל"
        className="w-full min-h-[44px] mb-4 px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-right"
      />

      {error && <ErrorNote message={error} />}

      {visible.length === 0 ? (
        <p className="text-sm text-slate-600">לא נמצאו חיילים</p>
      ) : (
        <>
        {/* מקרא צבעים — שהמספרים בתחתית הכרטיס יהיו מובנים */}
        <div className="flex items-center gap-3 mb-2 px-1 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-slate-800" />קצין</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-green-700" />חונך מוביל</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-blue-600" />חונך</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {visible.map((soldier) => {
            const total = soldier.as_officer + soldier.as_instructor + soldier.as_lead
            const parts = [
              { label: 'קצין', value: soldier.as_officer, dot: 'bg-slate-800' },
              { label: 'מוביל', value: soldier.as_lead, dot: 'bg-green-700' },
              { label: 'חונך', value: soldier.as_instructor, dot: 'bg-blue-600' },
            ].filter((p) => p.value > 0)

            return (
              <button
                key={soldier.soldier_id}
                type="button"
                onClick={() => setSelected(soldier as SoldierRow)}
                className="rounded-2xl border border-slate-300 bg-white p-3 min-h-[112px] flex flex-col justify-between text-right transition-shadow hover:shadow-sm hover:border-slate-400"
              >
                <span className="font-bold text-sm text-slate-900 leading-5 line-clamp-2">
                  {[soldier.military_rank, soldier.full_name].filter(Boolean).join(' ')}
                </span>

                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                      {total}
                    </span>
                    <span className="text-[11px] text-slate-600">אימונים</span>
                  </div>

                  {total > 0 && (
                    <>
                      <div className="flex h-1.5 w-full rounded-full overflow-hidden bg-slate-100 mt-2">
                        {parts.map((part) => (
                          <div
                            key={part.label}
                            className={part.dot}
                            style={{ width: `${(part.value / total) * 100}%` }}
                          />
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-1.5">
                        {parts.map((part) => (
                          <span key={part.label} className="inline-flex items-center gap-1 text-[10px] text-slate-600">
                            <span className={`w-1.5 h-1.5 rounded-sm ${part.dot}`} />
                            {part.value}
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        </>
      )}
      <SoldierDetailModal soldier={selected} onClose={() => setSelected(null)} />
    </>
  )
}
