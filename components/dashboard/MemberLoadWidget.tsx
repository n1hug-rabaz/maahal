'use client'

import { useEffect, useMemo, useState } from 'react'
import { Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import {
  loadMemberLoadData, loadMemberLoadAssignments, loadMemberLoadRequests, loadMemberLoadSoldiers,
  type MemberLoadData,
} from '@/lib/dashboard/memberLoadData'

/**
 * עומס על חיילי המגמה — כמה אימונים מאושרים כל איש סגל העביר בתקופה.
 *
 * ברירת המחדל שבועית, כי זו התקופה שבה אפשר עדיין להגיב. חודש, רבעון
 * ושנה נועדו לזיהוי מגמות — מי נשחק לאורך זמן ומי לא משובץ בכלל.
 *
 * נמדד רק על חיילי המגמה: מפקד המגמה ומגמת הרבנות אינם נכללים, וגם לא
 * משתמשים רגילים שאינם ברשומה.
 */

type Period = 'week' | 'month' | 'quarter' | 'year'

const PERIODS: { key: Period; label: string; days: number }[] = [
  { key: 'week', label: 'שבועי', days: 7 },
  { key: 'month', label: 'חודשי', days: 30 },
  { key: 'quarter', label: 'רבעוני', days: 90 },
  { key: 'year', label: 'שנתי', days: 365 },
]

interface ReqRow { id: string; status: string; created_at: string; request_data: Record<string, unknown> | null }
interface AsgRow { request_id: string; user_id: string }
interface UserRow { id: string; full_name: string | null; role: string | null }

export default function MemberLoadWidget({
  className = '', initial,
}: {
  className?: string
  /** נתוני השרת — הווידג'ט לא שולח ארבע בקשות בכל כניסה לדאשבורד */
  initial?: MemberLoadData
}) {
  const [period, setPeriod] = useState<Period>('week')
  const [assignments, setAssignments] = useState<AsgRow[]>(initial?.assignments ?? [])
  const [requests, setRequests] = useState<ReqRow[]>(initial?.requests ?? [])
  const [users, setUsers] = useState<UserRow[]>(initial?.users ?? [])
  const [soldiers, setSoldiers] = useState<Set<string>>(new Set(initial?.soldiers ?? []))

  async function load() {
    const data = await loadMemberLoadData(createClient())
    setAssignments(data.assignments as AsgRow[])
    setRequests(data.requests as ReqRow[])
    setUsers(data.users as UserRow[])
    setSoldiers(new Set(data.soldiers))
  }

  useEffect(() => {
    if (initial) return // הנתונים הגיעו עם העמוד
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // עדכון חי — כל טבלה מרעננת רק את הפרוסה שלה. השאילתות עצמן יושבות
  // ב-lib/dashboard/memberLoadData.ts, כדי שלא יהיה להן עותק שני כאן.
  useRealtimeTable('training_assignments', async () => {
    const slice = await loadMemberLoadAssignments(createClient())
    setAssignments(slice.rows as AsgRow[])
  })
  useRealtimeTable('training_requests', async () => {
    const slice = await loadMemberLoadRequests(createClient())
    setRequests(slice.rows as ReqRow[])
  })
  useRealtimeTable('soldiers', async () => {
    const slice = await loadMemberLoadSoldiers(createClient())
    setSoldiers(new Set(slice.rows.map((x) => x.user_id)))
  })

  const model = useMemo(() => {
    const days = PERIODS.find((p) => p.key === period)!.days
    const from = Date.now() - days * 86_400_000

    // תאריך האימון עצמו; אם אין — תאריך פתיחת הבקשה
    const requestDate = (r: ReqRow) => {
      const times = (r.request_data?.times as { date?: string }[] | undefined) || []
      const d = times[0]?.date
      return d ? Date.parse(d) : Date.parse(r.created_at)
    }
    const inPeriod = new Map(
      requests.filter((r) => requestDate(r) >= from).map((r) => [r.id, r]),
    )

    const count = new Map<string, number>()
    for (const a of assignments) {
      if (!inPeriod.has(a.request_id)) continue
      count.set(a.user_id, (count.get(a.user_id) || 0) + 1)
    }

    const rows = users
      .filter((u) => soldiers.has(u.id) && u.role !== 'division_admin' && u.role !== 'super_admin')
      .map((u) => ({ name: u.full_name || '—', n: count.get(u.id) || 0 }))
      .filter((x) => x.name !== '—')
      .sort((a, b) => b.n - a.n)

    const max = rows[0]?.n || 0
    const idle = rows.filter((x) => x.n === 0).length
    return { rows, max, idle }
  }, [period, assignments, requests, users, soldiers])

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 p-4 ${className}`}>
      <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
        <Users className="h-4 w-4 text-slate-600" />
        עומס על חיילי המגמה
      </h2>
      <p className="text-[11px] text-slate-600 mb-3">
        {model.max > 0
          ? `העמוס ביותר: ${model.rows[0].name} — ${model.max} שיבוצים · ${model.idle} ללא שיבוץ`
          : 'אין שיבוצים בתקופה הזו'}
      </p>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            className={`rounded-full px-3 min-h-[44px] inline-flex items-center text-[11px] font-bold border transition-colors ${
              period === p.key
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {model.rows.slice(0, 8).map((x) => (
          <div key={x.name} className="flex items-center gap-2">
            <span className="text-[11px] text-slate-600 w-24 shrink-0 truncate">{x.name}</span>
            <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full ${x.n === 0 ? 'bg-slate-300' : x.n >= model.max && model.max > 1 ? 'bg-red-500' : 'bg-emerald-500'}`}
                style={{ width: `${Math.round((x.n / Math.max(model.max, 1)) * 100)}%` }}
              />
            </div>
            <span className={`text-[11px] font-bold w-6 text-left ${x.n === 0 ? 'text-slate-600' : 'text-slate-700'}`}>
              {x.n}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
