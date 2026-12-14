'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import TrainingRequestCard, { type TrainingRequestLike } from '@/components/dashboard/TrainingRequestCard'
import TrainingSummaryModal from '@/components/dashboard/TrainingSummaryModal'
import ApproveTrainingModal from '@/components/dashboard/ApproveTrainingModal'
import RejectTrainingModal from '@/components/dashboard/RejectTrainingModal'
import { TrainingWizardModal } from '@/components/training-form/TrainingWizardModal'
import { fetchVisibleAssignments, type Assignment } from '@/lib/trainingAssignments'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { isDivisionPlus } from '@/lib/permissions'

/**
 * רשימת בקשות אימון — הרכיב היחיד שמציג כרטיסי אימון בכל המערכת
 * (מסך הבית, אימונים שהוזמנו, האימונים שלי).
 *
 * הוא גם הבעלים של כל הפעולות על אימון: אישור ושיבוץ, דחייה עם סיבה,
 * וצפייה בסיכום. כך אין שני מקומות שמטפלים באותו אימון בדרכים שונות.
 */
export default function TrainingsList({
  requests,
  requesterNames = {},
  role,
  userId,
  onChanged,
  showRequester = false,
  emptyText = 'אין אימונים להצגה',
  highlightId = null,
  onHighlightDone,
  initialExtras,
}: {
  requests: TrainingRequestLike[]
  requesterNames?: Record<string, string>
  role?: string
  userId: string | null
  /** נקרא כשהנתונים השתנו, כדי שהמסך המארח יטען מחדש */
  onChanged: () => void
  /** האם להציג מי הזמין את האימון */
  showRequester?: boolean
  /** מזהה אימון להדגשה — כשמגיעים אליו מהתראה */
  highlightId?: string | null
  /** נקרא כשהמשתמש התייחס להדגשה */
  onHighlightDone?: () => void
  /** אימון לפתיחה אוטומטית — כשמגיעים אליו מקישור */
  openId?: string | null
  emptyText?: string
  /** נתוני השרת לכרטיסים — אם יש, הרשימה לא מבקשת אותם בעצמה */
  initialExtras?: {
    assignments: Record<string, unknown>
    ratings: Record<string, number>
    unread: string[]
  }
}) {
  const [assignments, setAssignments] = useState<Record<string, Assignment[]>>(
    (initialExtras?.assignments ?? {}) as Record<string, Assignment[]>
  )
  // הכרטיס גדל כשמגיעים פרטי השיבוץ — ולכן לא מציירים אותו לפני שהם כאן.
  // זה מה שמנע את קפיצת התוכן (CLS) במעבר לרשימת האימונים.
  const [assignmentsLoaded, setAssignmentsLoaded] = useState(Boolean(initialExtras))
  const [summary, setSummary] = useState<TrainingRequestLike | null>(null)

  // דירוג האימון — ממוצע חמשת מדדי האימון מכל המשובים שהוגשו עליו.
  // RLS מחזיר לחייל רק את המשוב שלו, ולכן הדירוג מוצג למי שמורשה לראותו.
  const [ratings, setRatings] = useState<Record<string, number>>(initialExtras?.ratings ?? {})
  const firstRatings = useRef(Boolean(initialExtras))
  useEffect(() => {
    if (firstRatings.current) { firstRatings.current = false; return }
    const ids = requests.filter((r) => r.completed_at).map((r) => r.id)
    if (ids.length === 0) { setRatings({}); return }
    let alive = true
    void (async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from('training_feedback')
        .select('request_id,clarity,realism,tools,readiness,envelope')
        .in('request_id', ids)
      const acc: Record<string, number[]> = {}
      for (const f of (data || []) as Record<string, number | string | null>[]) {
        const vals = [f.clarity, f.realism, f.tools, f.readiness, f.envelope]
          .filter((v): v is number => typeof v === 'number')
        if (vals.length === 0) continue
        const key = String(f.request_id)
        acc[key] = acc[key] || []
        acc[key].push(vals.reduce((a, b) => a + b, 0) / vals.length)
      }
      const map: Record<string, number> = {}
      for (const [k, v] of Object.entries(acc)) {
        map[k] = Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10
      }
      if (alive) setRatings(map)
    })()
    return () => { alive = false }
  }, [requests])
  const [approveFor, setApproveFor] = useState<TrainingRequestLike | null>(null)
  const [rejectFor, setRejectFor] = useState<TrainingRequestLike | null>(null)
  const [editFor, setEditFor] = useState<TrainingRequestLike | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  // אימונים שיש עליהם התראה שלא נקראה — מסומנים בנקודה
  const [unreadRequests, setUnreadRequests] = useState<Set<string>>(new Set(initialExtras?.unread ?? []))

  const canDecide = isDivisionPlus(role)
  const ids = requests.map((r) => r.id).join(',')

  const loadAssignments = useCallback(async () => {
    const list = ids ? ids.split(',') : []
    setAssignments(await fetchVisibleAssignments(list))
    setAssignmentsLoaded(true)
  }, [ids])

  const loadUnread = useCallback(async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('notifications')
      .select('request_id')
      .is('read_at', null)
      .not('request_id', 'is', null)
    setUnreadRequests(new Set((data || []).map((n: { request_id: string }) => n.request_id)))
  }, [])

  const firstLoad = useRef(Boolean(initialExtras))
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; return }
    loadAssignments()
    loadUnread()
  }, [loadAssignments, loadUnread])

  // עדכון חי: אישור, דחייה או שינוי שיבוץ מתעדכן כאן מיד
  useRealtimeTable(['training_requests', 'training_assignments', 'notifications'], () => {
    loadAssignments()
    loadUnread()
    onChanged()
  })

  async function doApprove(officerId: string, instructorIds: string[], leadId: string | null) {
    if (!approveFor) return null
    const supabase = createClient()
    const { error } = await supabase.rpc('approve_training', {
      p_request_id: approveFor.id,
      p_officer_id: officerId,
      p_instructor_ids: instructorIds,
      p_lead_instructor_id: leadId,
    })
    if (error) return error.message
    await loadAssignments()
    onChanged()
    return null
  }

  async function doReject(reason: string) {
    if (!rejectFor) return null
    const supabase = createClient()
    // אימון מאושר נסגר כביטול; בקשה בהמתנה נדחית
    const { error } = await supabase.rpc(
      rejectFor.status === 'approved' ? 'cancel_training' : 'reject_training',
      { p_request_id: rejectFor.id, p_reason: reason }
    )
    if (error) return error.message
    await loadAssignments()
    onChanged()
    return null
  }

  if (requests.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
        <p className="text-slate-600">{emptyText}</p>
      </div>
    )
  }

  return (
    <>
      {actionError && (
        <div className="mb-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {actionError}
        </div>
      )}

      <div className="space-y-4">
        {!assignmentsLoaded && (
          <div className="space-y-3 animate-pulse" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="h-[132px] rounded-xl bg-slate-200/50" />)}
          </div>
        )}
        {assignmentsLoaded && requests.map((r) => (
          <TrainingRequestCard
            key={r.id}
            training={r}
            requesterName={showRequester ? requesterNames[r.user_id || ''] : null}
            canDecide={canDecide}
            canEdit={canDecide || (r.user_id === userId && r.status === 'pending')}
            assignments={assignments[r.id] || []}
            hasUnread={unreadRequests.has(r.id)}
            highlighted={highlightId === r.id}
            onHighlightDone={onHighlightDone}
            onClick={async () => {
              setSummary(r)
              // התייחסות לאימון מורידה ממנו את הסימון (ונשארת בתיבת הדואר)
              if (unreadRequests.has(r.id)) {
                const supabase = createClient()
                await supabase.rpc('mark_notifications_read_for_request', { p_request_id: r.id })
                await loadUnread()
              }
            }}
            onApprove={() => { setActionError(null); setApproveFor(r) }}
            onReject={() => { setActionError(null); setRejectFor(r) }}
            onEdit={() => { setActionError(null); setEditFor(r) }}
            rating={ratings[r.id] ?? null}
          />
        ))}
      </div>

      <TrainingSummaryModal
        open={!!summary}
        onClose={() => setSummary(null)}
        request={summary}
      />

      <ApproveTrainingModal
        open={!!approveFor}
        onClose={() => setApproveFor(null)}
        onSubmit={doApprove}
        initialAssignments={approveFor ? assignments[approveFor.id] || [] : []}
      />

      <RejectTrainingModal
        open={!!rejectFor}
        onClose={() => setRejectFor(null)}
        onSubmit={doReject}
        mode={rejectFor?.status === 'approved' ? 'cancel' : 'reject'}
      />

      <TrainingWizardModal
        isOpen={!!editFor}
        onClose={() => setEditFor(null)}
        preSelectedTrainingId={null}
        editingRequest={
          editFor
            ? { id: editFor.id, status: editFor.status || 'pending', request_data: editFor.request_data }
            : null
        }
        onSaved={() => { loadAssignments(); onChanged() }}
      />
    </>
  )
}
