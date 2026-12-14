'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Phone, ShieldCheck, UserRound, Users } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import CloseButton from '@/components/ui/CloseButton'
import TrainingSummaryModal from '@/components/dashboard/TrainingSummaryModal'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import { createClient } from '@/lib/supabase/client'
import { formatDateDMY } from '@/lib/formatDate'
import { getTrainingName } from '@/lib/trainings/catalog'
import { bucketOf } from '@/lib/reports'
import type { TrainingRequestRow } from '@/lib/trainingRequests'

export interface SoldierRow {
  soldier_id: string
  user_id: string | null
  full_name: string
  military_rank: string | null
  military_role: string | null
  phone?: string | null
  as_officer: number
  as_instructor: number
  as_lead: number
  completed: number
  planned: number
}

interface Entry {
  request: TrainingRequestRow
  role: 'קצין' | 'חונך מוביל' | 'חונך'
}

/* סטטוס ביחיד, עם צבע: ירוק = נסגר, אדום = בוטל, כתום = מתוכנן */
const STATUS_STYLE: Record<string, { label: string; chip: string }> = {
  done: { label: 'נסגר', chip: 'bg-green-100 text-green-800 border border-green-200' },
  cancelled: { label: 'בוטל', chip: 'bg-red-100 text-red-800 border border-red-200' },
  rejected: { label: 'נדחה', chip: 'bg-red-100 text-red-800 border border-red-200' },
  planned: { label: 'מתוכנן', chip: 'bg-orange-100 text-orange-800 border border-orange-200' },
  pending: { label: 'ממתין', chip: 'bg-amber-100 text-amber-800 border border-amber-200' },
}

/* צבע לכל תפקיד — זהה לצבעים בדוח החיילים, כדי שהעין תזהה מיד */
const ROLE_STYLE = {
  'קצין': { chip: 'bg-slate-800 text-white' },
  'חונך מוביל': { chip: 'bg-green-100 text-green-800 border border-green-200' },
  'חונך': { chip: 'bg-blue-100 text-blue-800 border border-blue-200' },
} as const

/**
 * הכרטיס האישי של חייל — פופ אפ מתוך דוח החיילים.
 *
 * לחיצה על אימון פותחת את סיכום בקשת האימון, בלי לצאת מהדף.
 * הסגירה: כפתור ה-X בפינה השמאלית העליונה, מקש ESC, או לחיצה על הרקע.
 */
export default function SoldierDetailModal({
  soldier,
  onClose,
}: {
  soldier: SoldierRow | null
  onClose: () => void
}) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openSummary, setOpenSummary] = useState<TrainingRequestRow | null>(null)

  useEffect(() => {
    if (!soldier?.user_id) {
      setEntries([])
      setLoading(false)
      return
    }
    const supabase = createClient()
    let cancelled = false
    setLoading(true)
    setError(null)

    async function load() {
      const { data, error: e } = await supabase
        .from('training_assignments')
        .select('assignment_role, is_lead_instructor, request:training_requests(*)')
        .eq('user_id', soldier!.user_id)

      if (cancelled) return
      if (e) {
        setError(e.message)
        setLoading(false)
        return
      }

      const mapped: Entry[] = (data || [])
        .map((row) => {
          const a = row as unknown as {
            assignment_role: string
            is_lead_instructor: boolean
            request: TrainingRequestRow | null
          }
          if (!a.request) return null
          const role: Entry['role'] = a.is_lead_instructor
            ? 'חונך מוביל'
            : a.assignment_role === 'officer'
              ? 'קצין'
              : 'חונך'
          return { request: a.request, role }
        })
        .filter((x): x is Entry => x !== null)
        .sort((x, y) => {
          const dx = x.request.request_data?.times?.[0]?.date || ''
          const dy = y.request.request_data?.times?.[0]?.date || ''
          return dy.localeCompare(dx)
        })

      setEntries(mapped)
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [soldier])

  /** רק תפקידים שיש בהם אימונים — חייל שלא משבצים אותו כקצין לא יראה "קצין" */
  const roleChips = useMemo(() => {
    if (!soldier) return []
    return [
      { label: 'קצין' as const, value: soldier.as_officer, icon: ShieldCheck },
      { label: 'חונך מוביל' as const, value: soldier.as_lead, icon: UserRound },
      { label: 'חונך' as const, value: soldier.as_instructor, icon: Users },
    ].filter((r) => r.value > 0)
  }, [soldier])

  if (!soldier) return null

  const fullName = [soldier.military_rank, soldier.full_name].filter(Boolean).join(' ')

  return (
    <>
      <Modal open={!!soldier && !openSummary} onClose={onClose} label="כרטיס חייל">
        <div className="bg-slate-50 rounded-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
          {/* הדר — אותה שפה חזותית כמו סיכום האימון */}
          <div className="bg-gradient-to-r from-slate-800 to-slate-900 text-white p-5 shrink-0 relative">
            <CloseButton
              onClick={onClose}
              className="absolute left-3 top-3 z-20 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            />
            <div className="flex items-center gap-3 pl-12">
              <div className="w-12 h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                <UserRound className="h-6 w-6 text-white/90" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-bold truncate">{fullName}</h2>
                <p className="text-slate-300 text-sm mt-0.5 truncate">
                  {soldier.military_role || 'חייל במגמה'}
                </p>
              </div>
            </div>
            {soldier.phone && (
              <a
                href={`tel:${soldier.phone}`}
                dir="ltr"
                className="inline-flex items-center gap-1.5 text-sm text-slate-200 mt-3 hover:text-white"
              >
                <Phone className="h-4 w-4" />
                {soldier.phone}
              </a>
            )}
          </div>

          <div className="p-5 overflow-y-auto">
            {error && <ErrorNote message={error} />}

            {/* סיכום — סה"כ ופילוח תפקידים */}
            <div className="flex flex-wrap justify-center gap-2 mb-5">
              <div className="flex-1 min-w-[74px] rounded-xl bg-white border border-slate-200 px-2 py-3 text-center">
                <div className="text-2xl font-bold text-slate-900 tabular-nums">{entries.length}</div>
                <div className="text-xs text-slate-600 mt-0.5">אימונים</div>
              </div>
              {roleChips.map((r) => {
                const Icon = r.icon
                return (
                  <div key={r.label} className="flex-1 min-w-[74px] rounded-xl bg-white border border-slate-200 px-2 py-3 text-center">
                    <div className="text-2xl font-bold text-slate-900 tabular-nums">{r.value}</div>
                    <div className="text-xs text-slate-600 mt-0.5 flex items-center justify-center gap-1">
                      <Icon className="h-3 w-3" />
                      {r.label}
                    </div>
                  </div>
                )
              })}
            </div>

            <h3 className="text-sm font-bold text-slate-800 mb-2">האימונים שלו</h3>

            {loading ? (
              <LoadingCards count={3} height="h-20" />
            ) : entries.length === 0 ? (
              <div className="text-center py-10 text-slate-600">
                <UserRound size={36} className="mx-auto mb-2 text-slate-300" />
                <p className="text-sm">לא שובץ לאף אימון</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {entries.map((e) => {
                  const date = e.request.request_data?.times?.[0]?.date || ''
                  const names = (e.request.request_data?.trainingIds || [])
                    .map((id) => getTrainingName(id))
                    .filter(Boolean)
                    .join(', ')
                  const bucket = bucketOf(e.request)
                  return (
                    <li key={e.request.id}>
                      <button
                        type="button"
                        onClick={() => setOpenSummary(e.request)}
                        className="w-full text-right rounded-xl bg-white border border-slate-200 px-4 py-3 min-h-[64px] transition-shadow hover:shadow-sm hover:border-slate-300"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <span className="font-medium text-slate-900 text-sm leading-6">
                            {names || 'אימון'}
                          </span>
                          <span className={`shrink-0 text-[11px] px-2 py-0.5 rounded-md ${ROLE_STYLE[e.role].chip}`}>
                            {e.role}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                            <CalendarDays className="h-3.5 w-3.5" />
                            <span dir="ltr">{formatDateDMY(date)}</span>
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-md font-medium ${
                              (STATUS_STYLE[bucket] || STATUS_STYLE.pending).chip
                            }`}
                          >
                            {(STATUS_STYLE[bucket] || STATUS_STYLE.pending).label}
                          </span>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </Modal>

      <TrainingSummaryModal
        open={!!openSummary}
        onClose={() => setOpenSummary(null)}
        request={openSummary}
      />
    </>
  )
}
