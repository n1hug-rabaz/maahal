'use client'

import { getTrainingNames } from '@/lib/trainings/catalog'
import { formatDateDMY, waitingLabel } from '@/lib/formatDate'
import { STATUS_LABELS, displayStatus, needsFeedback } from '@/lib/trainingStatus'
import type { Assignment } from '@/lib/trainingAssignments'

function Stars({ value }: { value: number }) {
  const v = Math.max(0, Math.min(5, value))
  return (
    <span className="flex items-center gap-0.5" dir="ltr">
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.round(Math.max(0, Math.min(1, v - i)) * 100)
        return (
          <span
            key={i}
            className="text-[13px] leading-none"
            style={{
              background: `linear-gradient(90deg, #f59e0b ${fill}%, #e2e8f0 ${fill}%)`,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            ★
          </span>
        )
      })}
    </span>
  )
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  closed: 'bg-blue-100 text-blue-800',
  awaiting_feedback: 'bg-orange-100 text-orange-800',
  cancelled: 'bg-slate-200 text-slate-700',
  draft: 'bg-slate-100 text-slate-700',
}


export interface TrainingRequestLike {
  id: string
  status?: string | null
  user_id?: string | null
  request_data?: any
  rejection_reason?: string | null
  cancellation_reason?: string | null
  created_at?: string | null
  completed_at?: string | null
  closed_at?: string | null
}

/**
 * כרטיס בקשת אימון — אותו כרטיס בדיוק בכל המסכים: הבית, אימונים שהוזמנו
 * והאימונים שלי. מי רואה מה נקבע בשכבת הנתונים, וכאן רק מציגים.
 *
 * `assignments` מכיל את מי שמותר *למשתמש הזה* לראות: מי שהזמין את האימון
 * מקבל רק את הקצין והחונך המוביל (אלה שאיתם הוא מתאם); הצוות והמשובצים
 * מקבלים את כולם.
 */
export default function TrainingRequestCard({
  training,
  onClick,
  requesterName,
  assignments = [],
  canDecide = false,
  canEdit = false,
  hasUnread = false,
  highlighted = false,
  onHighlightDone,
  onApprove,
  onReject,
  onEdit,
  rating = null,
}: {
  training: TrainingRequestLike
  onClick?: () => void
  requesterName?: string | null
  assignments?: Assignment[]
  /** האם להציג את כפתורי האישור והדחייה */
  canDecide?: boolean
  /** האם להציג את כפתור העריכה */
  canEdit?: boolean
  /** האם יש התראה שלא נקראה על האימון הזה */
  hasUnread?: boolean
  /** האם להדגיש את הכרטיס (הגיעו אליו מהתראה) */
  highlighted?: boolean
  /** נקרא כשהמשתמש התייחס להדגשה */
  onHighlightDone?: () => void
  onApprove?: () => void
  onReject?: () => void
  onEdit?: () => void
  /** דירוג האימון (1–5) — מוצג על אימון שהסתיים */
  rating?: number | null
}) {
  const trainingIds: number[] = training.request_data?.trainingIds || []
  const trainingNames = getTrainingNames(trainingIds)
  const status = displayStatus(training)

  const officer = assignments.find((a) => a.assignment_role === 'officer')
  const instructors = assignments.filter((a) => a.assignment_role === 'instructor')
  const lead = instructors.find((i) => i.is_lead_instructor)
  const others = instructors.filter((i) => !i.is_lead_instructor)

  // איש הקשר נשמר בשני מבנים לאורך ההיסטוריה: contactPerson {name, phone}
  // או requesterName/contactPhone. הכרטיס מציג את שניהם.
  // אימון עם יותר ממועד אחד הוא אימון רב-יומי: מתאריך הראשון ועד האחרון
  const slots = ((training.request_data?.times as { date?: string; startTime?: string; endTime?: string }[]) || [])
    .filter((t) => t?.date)
  const multiDay = slots.length > 1 && slots[0].date !== slots[slots.length - 1].date

  const contact = {
    name: (training.request_data?.contactPerson?.name || training.request_data?.requesterName || '') as string,
    phone: (training.request_data?.contactPerson?.phone || training.request_data?.contactPhone || '') as string,
  }

  // אימון שהסתיים אינו ניתן לאישור, דחייה, שיבוץ או עריכה — הוא היסטוריה לבקרה
  const finished = Boolean(training.completed_at)
  const isClosed = status === 'rejected' || status === 'cancelled' || finished
  const awaitingFeedback = needsFeedback(training)
  const showActions = !isClosed && (canDecide || canEdit)

  return (
    <div
      data-request-id={training.id}
      onClick={() => { if (highlighted) onHighlightDone?.(); onClick?.() }}
      className={`bg-white rounded-xl border shadow-sm p-5 transition-all ${
        onClick ? 'hover:shadow-md hover:border-blue-500 cursor-pointer' : ''
      } ${highlighted ? 'border-blue-500 ring-2 ring-blue-300' : 'border-slate-300'}`}
    >
      <div className="flex items-start justify-between mb-3 gap-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold text-slate-900 mb-1 flex items-center gap-2">
            {hasUnread && (
              <span
                className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0"
                title="יש התראה שלא נקראה על האימון"
              />
            )}
            {trainingNames || 'אימון'}
          </h2>
          {training.request_data?.lessonNames && (
            <p className="text-sm text-slate-600 mb-2">
              שיעורים: {training.request_data.lessonNames}
            </p>
          )}
          {slots.length > 0 && (
            <p className="text-sm text-slate-600 mb-1">
              תאריך:{' '}
              <span dir="ltr" className="inline-block">
                {multiDay
                  ? `${formatDateDMY(slots[0].date)} - ${formatDateDMY(slots[slots.length - 1].date)}`
                  : formatDateDMY(slots[0].date)}
              </span>
            </p>
          )}
          {slots.length > 0 && slots[0].startTime && (
            <p className="text-sm text-slate-600">
              שעה:{' '}
              <span dir="ltr" className="inline-block">
                {slots[0].startTime} - {slots[slots.length - 1].endTime}
              </span>
            </p>
          )}
          {contact.name || contact.phone ? (
            <p className="text-sm text-slate-600 mt-1">
              <span className="text-slate-600">איש קשר: </span>
              <span className="font-medium text-slate-800">{contact.name || '—'}</span>
              {contact.phone && (
                <>
                  <span className="text-slate-600"> · טלפון: </span>
                  <span className="font-medium text-slate-800" dir="ltr">{contact.phone}</span>
                </>
              )}
            </p>
          ) : null}

        </div>
        <div className="shrink-0 flex flex-col items-center gap-1">
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${STATUS_STYLES[status] || STATUS_STYLES.pending}`}>
              {STATUS_LABELS[status] || status}
            </span>
            {awaitingFeedback && (
              <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-[11px] font-bold text-orange-700">
                ממתין למשוב
              </span>
            )}
            {finished && typeof rating === 'number' && (
              <span className="flex items-center gap-1" title={`דירוג האימון ${rating.toFixed(1)} מתוך 5`}>
                <Stars value={rating} />
                <span className="text-[10px] font-bold text-slate-600">{rating.toFixed(1)}</span>
              </span>
            )}
          </div>
          {status === 'pending' && waitingLabel(training.created_at) && (
            <span className="text-[10px] font-semibold text-amber-700 text-center">{waitingLabel(training.created_at)}</span>
          )}
        </div>
      </div>

      {/* סיבת הסגירה — מתחת לתגית הסטטוס */}
      {status === 'rejected' && training.rejection_reason && (
        <div className="mb-3 bg-red-50 border border-red-100 rounded-lg px-3 py-2 text-sm">
          <span className="font-bold text-red-800">סיבת הדחייה: </span>
          <span className="text-red-700">{training.rejection_reason}</span>
        </div>
      )}
      {status === 'cancelled' && training.cancellation_reason && (
        <div className="mb-3 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm">
          <span className="font-bold text-slate-700">סיבת הביטול: </span>
          <span className="text-slate-600">{training.cancellation_reason}</span>
        </div>
      )}

      {/* למנהל: מי הזמין את האימון */}
      {requesterName && (
        <div className="flex items-center gap-1 text-sm text-slate-600 border-t border-slate-100 pt-3">
          <span className="text-slate-600">{'הוזמן ע"י:'}</span>
          <span className="font-medium text-slate-800">{requesterName}</span>
        </div>
      )}

      {/* קצין שהוא גם המוביל — מוצג כפרטי קצין, פעם אחת, בלי כפילות */}
      {officer?.is_lead_instructor && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-600 pt-3 mt-3 border-t border-slate-100">
          <span className="font-bold text-slate-700">פרטי קצין:</span>
          <div className="flex items-center gap-1">
            <span className="text-slate-600">שם:</span>
            <span className="font-medium text-slate-800">{officer.full_name || '—'}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-slate-600">טלפון:</span>
            <span className="font-medium text-slate-800" dir="ltr">{officer.phone || '—'}</span>
          </div>
        </div>
      )}

      {/* פרטי קצין — הקצין ששובץ לאימון */}
      {officer && !officer.is_lead_instructor && (
        <div className={`flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-600 pt-3 ${
          requesterName ? 'border-t border-slate-100 mt-3' : 'border-t border-slate-100'
        }`}>
          <span className="font-bold text-slate-700">פרטי קצין:</span>
          <div className="flex items-center gap-1">
            <span className="text-slate-600">שם:</span>
            <span className="font-medium text-slate-800">{officer.full_name || '—'}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-slate-600">טלפון:</span>
            <span className="font-medium text-slate-800" dir="ltr">{officer.phone || '—'}</span>
          </div>
        </div>
      )}

      {/* פרטי חונך — החונך המוביל, שאיתו יוצרים קשר */}
      {lead && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-600 pt-3 mt-3 border-t border-slate-100">
          <span className="font-bold text-slate-700">פרטי חונך:</span>
          <div className="flex items-center gap-1">
            <span className="text-slate-600">שם:</span>
            <span className="font-medium text-slate-800">{lead.full_name || '—'}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-slate-600">טלפון:</span>
            <span className="font-medium text-slate-800" dir="ltr">{lead.phone || '—'}</span>
          </div>
        </div>
      )}

      {/* שאר החונכים — גלויים לצוות ולמשובצים בלבד */}
      {others.length > 0 && (
        <p className="text-sm text-slate-600 pt-3 mt-3 border-t border-slate-100">
          <span className="text-slate-600">חונכים נוספים: </span>
          <span className="font-medium text-slate-800">
            {others.map((o) => o.full_name).filter(Boolean).join(', ')}
          </span>
        </p>
      )}

      {/* פעולות — שלושתם באותה שורה, בלי אייקונים מיותרים, כדי לחסוך מקום */}
      {showActions && (
        <div className="flex flex-nowrap gap-2 pt-4 mt-3 border-t border-slate-100">
          {canDecide && !isClosed && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onApprove?.() }}
              className={`flex-1 min-w-0 min-h-[44px] px-2 rounded-lg text-white text-[13px] font-bold transition-colors ${
                status === 'approved' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-green-700 hover:bg-green-800'
              }`}
            >
              {status === 'approved' ? 'עדכון שיבוץ' : 'אישור ושיבוץ'}
            </button>
          )}
          {canDecide && !isClosed && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onReject?.() }}
              className="flex-1 min-w-0 min-h-[44px] px-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[13px] font-bold transition-colors"
            >
              {status === 'approved' ? 'ביטול' : 'דחייה'}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onEdit?.() }}
              className="flex-1 min-w-0 min-h-[44px] px-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 text-[13px] font-bold transition-colors"
            >
              עריכה
            </button>
          )}
        </div>
      )}
    </div>
  )
}
