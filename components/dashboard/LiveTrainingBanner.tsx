'use client'

import { useEffect, useMemo, useState } from 'react'
import TrainingSummaryModal from '@/components/dashboard/TrainingSummaryModal'
import { createClient } from '@/lib/supabase/client'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { Radio, CalendarDays, MapPin, Clock, CheckCircle2, X } from 'lucide-react'
import { fetchVisibleAssignments, type Assignment } from '@/lib/trainingAssignments'

/**
 * באנר "אימון מתקיים עכשיו".
 *
 * מוצג בראש הדאשבורד של חמישה תפקידים, ורק כשיש אימון פעיל ברגע זה.
 * אם אין — הרכיב מחזיר null ולא משאיר רווח, כיוון ריק או placeholder.
 *
 * הזמן מחושב מהשדות האמיתיים בטופס הבקשה:
 * request_data.times[] = { date, startTime, endTime }.
 * אימון נחשב פעיל אם עכשיו בין startTime ל-endTime של אותו תאריך.
 *
 * לקצין ולחונך המשובצים יש כאן "סיים אימון" בשני שלבים. סגירה לא
 * מבטלת את האימון: הוא עובר ל"ממתין למשוב" עד שהמבקש ממלא.
 */

interface TimeSlot { date?: string; startTime?: string; endTime?: string }
interface RequestRow {
  id: string
  user_id: string
  status: string
  completed_at: string | null
  closed_at: string | null
  request_data: { times?: TimeSlot[]; zone?: string; locationType?: string; unitCode?: string } | null
}

const LOC_HE: Record<string, string> = {
  field: 'שטח', simulator: 'סימולטור', base: 'בסיס', classroom: 'כיתה',
  shooting: 'מטווח', urban: 'שטח בנוי', mal: 'מא״ל',
}
const ZONE_HE: Record<string, string> = { south: 'דרום', north: 'צפון', center: 'מרכז', home: 'העורף' }

/** האם האימון פעיל עכשיו, לפי התאריך והשעות */
function liveSlot(times: TimeSlot[] | undefined): TimeSlot | null {
  if (!times?.length) return null
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  for (const t of times) {
    if (!t?.date || t.date !== today) continue
    if (!t.startTime || !t.endTime) continue
    if (hhmm >= t.startTime && hhmm <= t.endTime) return t
  }
  return null
}

export default function LiveTrainingBanner({
  canClose = false,
  initial,
}: {
  /** קצין או חונך משובץ — מציג את כפתור "סיים אימון" */
  canClose?: boolean
  /** נתוני השרת — חוסכים שלוש בקשות בכל כניסה לדאשבורד */
  initial?: { rows: RequestRow[]; people: Record<string, Assignment[]>; mine: string[] }
}) {
  const [summary, setSummary] = useState<RequestRow | null>(null)
  const [uid, setUid] = useState<string | null>(null)
  const [rows, setRows] = useState<RequestRow[]>(initial?.rows ?? [])
  const [myRequestIds, setMyRequestIds] = useState<Set<string>>(new Set(initial?.mine ?? []))
  const [people, setPeople] = useState<Record<string, Assignment[]>>(initial?.people ?? {})
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)

  async function load() {
    const supabase = createClient()
    const { data: { session } } = await supabase.auth.getSession()
    const me = session?.user?.id ?? null
    setUid(me)

    // השיבוצים שלי אינם תלויים ברשימת הבקשות — יוצאים במקביל אליה
    const minePromise = me
      ? supabase.from('training_assignments').select('request_id').eq('user_id', me)
      : Promise.resolve({ data: [] as { request_id: string }[] })

    const [{ data }, mine, visible] = await Promise.all([
      supabase
        .from('training_requests')
        .select('id,user_id,status,completed_at,closed_at,request_data')
        .eq('status', 'approved'),
      minePromise,
      // בלי מזהים: הסינון בשרת, ולכן אין תלות ברשימת הבקשות
      fetchVisibleAssignments(null),
    ])
    setRows((data || []) as RequestRow[])
    setPeople(visible)


    setMyRequestIds(new Set(((mine.data || []) as { request_id: string }[]).map((a) => a.request_id)))
  }

  useEffect(() => {
    if (!initial) {
      void load()
      return
    }
    // הנתונים הגיעו עם העמוד, אבל הזהות של הצופה לא — ובלעדיה הבאנר לא יוצג
    let alive = true
    createClient().auth.getUser().then(({ data }) => {
      if (alive) setUid(data.user?.id ?? null)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // רענון כל דקה — האימון נפתח ונסגר לפי השעון, לא לפי ניווט
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 60_000)
    return () => clearInterval(t)
  }, [])

  useRealtimeTable('training_requests', () => { void load() })

  const live = useMemo(() => {
    void tick
    const items: { row: RequestRow; slot: TimeSlot }[] = []
    for (const r of rows) {
      if (r.completed_at) continue
      const slot = liveSlot(r.request_data?.times)
      if (slot) items.push({ row: r, slot })
    }
    return items
  }, [rows, tick])

  const mine = useMemo(
    () => live.filter((x) => x.row.user_id === uid || myRequestIds.has(x.row.id)),
    [live, uid, myRequestIds],
  )

  // אין אימון פעיל — אין באנר, אין רווח
  if (live.length === 0 || !uid) return null

  // קצין/חונך רואה את האימונים שלו; מנהל רואה את כולם
  const shown = mine.length > 0 ? mine : live

  async function close(requestId: string) {
    setBusy(true)
    const supabase = createClient()
    const { data, error } = await supabase.rpc('complete_training', { p_request_id: requestId })
    setBusy(false)
    const res = data as { ok: boolean } | null
    if (!error && res?.ok) {
      setRows((rs) => rs.map((r) => (r.id === requestId ? { ...r, completed_at: new Date().toISOString() } : r)))
      setConfirming(null)
    }
  }

  return (
    <div className="space-y-2">
      {shown.map(({ row, slot }) => {
        const zone = ZONE_HE[String(row.request_data?.zone || '')] || '—'
        const place = LOC_HE[String(row.request_data?.locationType || '')] || '—'
        const unit = String(row.request_data?.unitCode || '')
        const isConfirm = confirming === row.id
        const team = people[row.id] || []
        const officer = team.find((a) => a.assignment_role === 'officer')
        const lead = team.find((a) => a.is_lead_instructor && a.user_id !== officer?.user_id)
        const others = team.filter((a) => a.user_id !== officer?.user_id && a.user_id !== lead?.user_id)
        const personLabel = (a: Assignment) => [a.military_rank, a.full_name].filter(Boolean).join(' ')
        const canCloseThis = canClose && myRequestIds.has(row.id)

        return (
          <div
            key={row.id}
            onClick={() => setSummary(row)}
            className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 cursor-pointer hover:border-emerald-500 transition-colors"
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5">
                <Radio className="h-3 w-3 animate-pulse" />
                מתקיים עכשיו
              </span>
              <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                <span dir="ltr" className="inline-block">{slot.startTime}–{slot.endTime}</span>
              </span>
            </div>

            <p className="text-sm font-bold text-slate-900 mb-1">
              {place} · {zone}{unit ? ` · יחידה ${unit}` : ''}
            </p>
            <p className="text-[11px] text-slate-600 flex items-center gap-1 mb-2">
              <CalendarDays className="h-3.5 w-3.5" />
              <MapPin className="h-3.5 w-3.5" />
              האימון בעיצומו
            </p>

            {(officer || lead || others.length > 0) && (
              <div className="mb-3 rounded-xl border border-emerald-200 bg-white/70 px-3 py-2 space-y-1">
                {officer && (
                  <p className="text-xs text-slate-700">
                    <span className="font-bold">פרטי קצין:</span> {personLabel(officer)}
                  </p>
                )}
                {lead && (
                  <p className="text-xs text-slate-700">
                    <span className="font-bold">פרטי חונך:</span> {personLabel(lead)}
                  </p>
                )}
                {others.length > 0 && (
                  <p className="text-xs text-slate-700">
                    <span className="font-bold">חונכים נוספים:</span> {others.map(personLabel).join(' · ')}
                  </p>
                )}
              </div>
            )}

            {canCloseThis && !row.completed_at && (
              isConfirm ? (
                <div className="rounded-xl border-2 border-slate-800 bg-white p-3">
                  <p className="text-xs font-bold text-slate-900 mb-1">לסיים את האימון?</p>
                  <p className="text-[11px] text-slate-600 leading-5 mb-3">
                    מרגע זה המבקש יקבל בקשה למשוב. האימון יישאר פתוח עד שהמשוב ימולא.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => { e.stopPropagation(); close(row.id) }}
                      className="flex-1 min-h-[44px] rounded-xl bg-slate-900 text-white font-bold text-sm disabled:opacity-50"
                    >
                      {busy ? 'מסיים...' : 'כן, סיים אימון'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setConfirming(null) }}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm"
                    >
                      ביטול
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setConfirming(row.id) }}
                    className="flex-1 min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    סיים אימון
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setSummary(row) }}
                    className="min-h-[44px] px-4 rounded-xl bg-white border border-emerald-300 text-emerald-900 font-semibold text-sm inline-flex items-center"
                  >
                    פרטים
                  </button>
                </div>
              )
            )}
          </div>
        )
      })}
      <TrainingSummaryModal
        open={!!summary}
        onClose={() => setSummary(null)}
        request={summary as unknown as { id: string; request_data: Record<string, unknown> | null }}
        assignments={summary ? people[summary.id] : []}
      />
    </div>
  )
}
