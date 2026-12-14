'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useUserData } from '@/lib/hooks/useUserData'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import { trainingHref } from '@/lib/trainingLinks'
import {
  buildDecisions, hoursSince, dtIL, STUCK_HOURS,
  type Decision, type DecisionsInitial,
  type TrainingDecision, type ResetDecision,
} from '@/lib/dashboard/decisions'
import {
  ClipboardCheck, KeyRound, CalendarDays, ArrowLeft, Clock,
  Filter, Inbox,
} from 'lucide-react'

/**
 * כל ההחלטות — תור אחד מסודר לכל מה שממתין לתשובה.
 *
 * בעמוד הבית מוצגים רק הפריטים הדחופים. כאן נמצא הכול, מסונן לפי סוג
 * וממוין מהוותיק לחדש, כדי שאף בקשה לא תיפול בין הכיסאות מפני שהיא
 * לא נכנסה לחמשת המקומות הראשונים.
 */

export type { Decision, DecisionsInitial } from '@/lib/dashboard/decisions'

export default function DecisionsClient({ initial }: { initial: DecisionsInitial }) {
  const { loaded } = useUserData()
  const [trainings, setTrainings] = useState<TrainingDecision[]>(initial.trainings)
  const [resets, setResets] = useState<ResetDecision[]>(initial.resets)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'training' | 'reset'>('all')

  async function load() {
    const supabase = createClient()
    const [r, p, u] = await Promise.all([
      supabase.from('training_requests')
        .select('id,user_id,status,created_at,request_data')
        .eq('status', 'pending')
        .order('created_at', { ascending: true }),
      supabase.from('password_reset_requests')
        .select('id,status,created_at,personal_code,note')
        .eq('status', 'pending')
        .order('created_at', { ascending: true }),
      supabase.from('users').select('id,full_name'),
    ])
    const err = r.error || p.error || u.error
    if (err) { setError(err.message); setLoading(false); return }

    const built = buildDecisions(r.data || [], p.data || [], u.data || [])
    setTrainings(built.trainings)
    setResets(built.resets)
    setLoading(false)
  }

  useEffect(() => {
    if (!loaded) return
    if (initial) return // הנתונים הגיעו מהשרת
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  useRealtimeTable('training_requests', () => { void load() })
  useRealtimeTable('password_reset_requests', () => { void load() })

  const items = useMemo<Decision[]>(() => {
    const all = [...trainings, ...resets]
    const filtered = filter === 'all' ? all : all.filter((x) => x.kind === filter)
    return filtered.sort((a, b) => b.hours - a.hours)
  }, [trainings, resets, filter])

  if (loading) return <div className="max-w-3xl mx-auto"><LoadingCards /></div>
  if (error) return <div className="max-w-3xl mx-auto"><ErrorNote message={error} /></div>

  const card = 'bg-white rounded-2xl border border-slate-200'
  const stuck = items.filter((x) => x.hours >= STUCK_HOURS).length

  return (
    <div className="max-w-3xl mx-auto pb-24">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Inbox className="h-6 w-6 text-slate-700" />
            כל ההחלטות
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {items.length === 0 ? 'אין בקשות ממתינות' : `${items.length} בקשות ממתינות${stuck > 0 ? ` · ${stuck} מעל ${STUCK_HOURS} שעות` : ''}`}
          </p>
        </div>
        <Link href="/dashboard" className="text-xs font-bold text-slate-600 inline-flex items-center gap-1 shrink-0 mt-1">
          <ArrowLeft className="h-3.5 w-3.5" />
          לבית
        </Link>
      </div>

      {stuck > 0 && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3">
          <p className="text-xs font-semibold text-red-900">
            {stuck} בקשות ממתינות יותר מ-{STUCK_HOURS} שעות. ככל שהן ממתינות יותר, כך האימון עצמו נדחק.
          </p>
        </div>
      )}

      <div className="flex items-center gap-2 mb-3">
        <Filter className="h-3.5 w-3.5 text-slate-600" />
        {([
          { k: 'all' as const, t: `הכול (${trainings.length + resets.length})` },
          { k: 'training' as const, t: `בקשות אימון (${trainings.length})` },
          { k: 'reset' as const, t: `איפוסי סיסמה (${resets.length})` },
        ]).map((f) => (
          <button
            key={f.k}
            type="button"
            onClick={() => setFilter(f.k)}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold border transition-colors ${
              filter === f.k ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            {f.t}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className={`${card} p-10 text-center`}>
          <p className="text-sm text-slate-600">אין בקשות ממתינות</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((x) => {
            const isStuck = x.hours >= STUCK_HOURS
            const href = x.kind === 'training' ? trainingHref(x.id) : '/password-requests'
            return (
              <Link
                key={`${x.kind}-${x.id}`}
                href={href}
                className={`block ${card} p-4 hover:border-slate-300 transition-colors ${
                  isStuck ? 'border-red-200 bg-red-50/40' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {x.kind === 'training' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded-full px-2 py-0.5">
                          <CalendarDays className="h-3 w-3" />
                          בקשת אימון
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-800 bg-violet-50 border border-violet-200 rounded-full px-2 py-0.5">
                          <KeyRound className="h-3 w-3" />
                          איפוס סיסמה
                        </span>
                      )}
                      {isStuck && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-800 bg-red-100 border border-red-200 rounded-full px-2 py-0.5">
                          <Clock className="h-3 w-3" />
                          דחוף
                        </span>
                      )}
                    </div>

                    {x.kind === 'training' ? (
                      <>
                        <p className="text-sm font-bold text-slate-900 truncate">{x.requester} · {x.zone}</p>
                        <p className="text-[11px] text-slate-600">{x.unitCode ? `יחידה ${x.unitCode} · ` : ''}ממתין לאישור</p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-bold text-slate-900">קוד {x.code}</p>
                        <p className="text-[11px] text-slate-600 truncate">{x.note || 'בקשת איפוס סיסמה'}</p>
                      </>
                    )}
                  </div>

                  <div className="text-left shrink-0">
                    <p className={`text-[11px] font-bold ${isStuck ? 'text-red-700' : 'text-slate-700'}`}>{x.hours}ש׳</p>
                    <p className="text-[10px] text-slate-600 mt-0.5">{dtIL(x.created_at)}</p>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <div className={`${card} mt-4 p-3 flex items-center gap-2 text-[11px] text-slate-600`}>
        <ClipboardCheck className="h-3.5 w-3.5" />
        לחיצה על בקשה פותחת את המקום שבו מטפלים בה — לא תיבת דואר.
      </div>
    </div>
  )
}
