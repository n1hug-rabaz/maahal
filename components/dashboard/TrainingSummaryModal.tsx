'use client'

import { forceCounts, requestLocation } from '@/lib/labels'

import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import CloseButton from '@/components/ui/CloseButton'
import { getTrainingName } from '@/lib/trainings/catalog'
import { formatDateDMY } from '@/lib/formatDate'
import { displayStatus } from '@/lib/trainingStatus'
import { fetchVisibleAssignments, type Assignment } from '@/lib/trainingAssignments'

interface TrainingSummaryModalProps {
  open: boolean
  onClose: () => void
  request: any
  /** מי שובץ לאימון — מסונן כבר לפי מי שמסתכל */
  assignments?: Assignment[]
}

const ZONE_NAMES: Record<string, string> = {
  north: 'צפון',
  center: 'מרכז',
  south: 'דרום',
  home: 'העורף',
}

export default function TrainingSummaryModal({ open, onClose, request, assignments = [] }: TrainingSummaryModalProps) {
  const [assigned, setAssigned] = useState<Assignment[]>(assignments)

  // השיבוץ נטען דרך הפונקציה שמסננת לפי מי שמסתכל, לא בקוד המסך
  useEffect(() => {
    if (!open || !request?.id) return
    if (assignments.length > 0) {
      setAssigned(assignments)
      return
    }
    let cancelled = false
    fetchVisibleAssignments([request.id]).then((map) => {
      if (!cancelled) setAssigned(map[request.id] || [])
    })
    return () => {
      cancelled = true
    }
  }, [open, request?.id, assignments])

  if (!request) return null

  const trainingData = request.request_data || {}
  const trainingIds: number[] = trainingData.trainingIds || []

  const counts = forceCounts(trainingData.forceSize)
  const forceCommanders = counts.commanders
  const forceSoldiers = counts.soldiers

  return (
    <Modal open={open} onClose={onClose} label="סיכום אימון">
      <div className="bg-slate-50 rounded-xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto relative shadow-2xl border border-slate-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-800 to-slate-900 text-white rounded-t-xl p-6 sticky top-0 z-10 relative">
          {/* כפתור סגירה בתוך ההדר ה-sticky — נשאר גלוי גם בגלילה */}
          <CloseButton
            onClick={onClose}
            className="absolute left-3 top-3 z-20 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          />
          <h2 className="text-2xl font-bold mb-1">סיכום בקשת אימון</h2>
          {/* תת הכותרת: סימול היחידה של הבקשה (למשל תוכי 98) */}
          <p className="text-slate-300 text-sm">{trainingData.unitCode || '—'}</p>
          {/* איש הקשר לאימון — שם וטלפון */}
          {(trainingData.contactPerson?.name || trainingData.contactPerson?.phone) && (
            <p className="text-slate-200 text-sm mt-1">
              <span className="text-slate-600">איש קשר: </span>
              <span className="font-medium">{trainingData.contactPerson.name || '—'}</span>
              {trainingData.contactPerson.phone && (
                <>
                  <span className="text-slate-600"> · טלפון: </span>
                  <span className="font-medium" dir="ltr">{trainingData.contactPerson.phone}</span>
                </>
              )}
            </p>
          )}
          <div className="mt-3">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
              request.status === 'pending'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : request.status === 'approved'
                  ? 'bg-green-50 text-green-800 border-green-200'
                  : request.status === 'rejected'
                    ? 'bg-orange-50 text-orange-800 border-orange-200'
                    : request.status === 'cancelled'
                      ? 'bg-red-50 text-red-800 border-red-200'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${
                request.status === 'pending' ? 'bg-amber-500'
                : request.status === 'approved' ? 'bg-green-700'
                : request.status === 'rejected' ? 'bg-orange-500'
                : request.status === 'cancelled' ? 'bg-red-600'
                : 'bg-slate-400'
              }`} />
              {displayStatus(request) === 'pending' && 'בהמתנה'}
              {displayStatus(request) === 'approved' && 'אושר'}
              {displayStatus(request) === 'closed' && 'נסגר'}
              {request.status === 'rejected' && 'נדחה'}
              {request.status === 'cancelled' && 'בוטל'}
              {request.status === 'draft' && 'טיוטה'}
            </span>
          </div>
          {request.status === 'cancelled' && request.cancellation_reason && (
            <div className="mt-3 bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800">
              <span className="font-bold">סיבת הביטול: </span>
              <span>{request.cancellation_reason}</span>
            </div>
          )}
          {request.status === 'rejected' && request.rejection_reason && (
            <div className="mt-3 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2 text-sm text-orange-800">
              <span className="font-bold">סיבת הדחייה: </span>
              <span>{request.rejection_reason}</span>
            </div>
          )}
        </div>

        <div className="p-6 space-y-4">
          {/* מי שובץ לאימון */}
          {assigned.length > 0 && (() => {
            const officer = assigned.find((a) => a.assignment_role === 'officer')
            // אם הקצין הוא המוביל — הוא מוצג פעם אחת, ובתור 'קצין מוביל'
            const officerLeads = Boolean(officer?.is_lead_instructor)
            const lead = officerLeads ? undefined : assigned.find((a) => a.is_lead_instructor)
            const others = assigned.filter((a) => a.assignment_role === 'instructor' && !a.is_lead_instructor)
            return (
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
                <h3 className="font-bold text-slate-900 mb-3">שיבוץ האימון</h3>
                <div className="space-y-3 text-sm">
                  {officer && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="font-bold text-slate-700">
                        קצין:
                      </span>
                      <span className="text-slate-900">{officer.full_name || '—'}</span>
                      <span className="text-slate-600">טלפון:</span>
                      <span className="text-slate-900" dir="ltr">{officer.phone || '—'}</span>
                    </div>
                  )}
                  {lead && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="font-bold text-slate-700">חונך מוביל:</span>
                      <span className="text-slate-900">{lead.full_name || '—'}</span>
                      <span className="text-slate-600">טלפון:</span>
                      <span className="text-slate-900" dir="ltr">{lead.phone || '—'}</span>
                    </div>
                  )}
                  {others.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="font-bold text-slate-700">חונכים נוספים:</span>
                      <span className="text-slate-900">
                        {others.map((o) => o.full_name).filter(Boolean).join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )
          })()}

          {/* אימונים שנבחרו */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 className="font-bold text-slate-900 mb-3">אימונים שנבחרו</h3>
            <div className="grid grid-cols-1 gap-2">
              {trainingIds.length > 0 ? trainingIds.map((id: number) => (
                <div key={id} className="flex items-center gap-2 bg-blue-50 rounded-lg p-3">
                  <Check className="w-4 h-4 text-blue-600" />
                  <span className="font-medium text-slate-900 text-sm">
                    {getTrainingName(id)}
                  </span>
                </div>
              )) : (
                <p className="text-sm text-slate-600">לא נבחרו אימונים</p>
              )}
            </div>
          </div>

          {/* פרטי הכוח */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 className="font-bold text-slate-900 mb-3">פרטי הכוח</h3>
            <div className="space-y-3">
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">סימול יחידה</p>
                <p className="font-medium text-slate-900">{trainingData.unitCode || '--'}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-600 mb-1">מפקד מלווה</p>
                  <p className="font-medium text-slate-900">
                    {trainingData.commanderName || '--'}
                    {trainingData.phone && (
                      <>
                        <span className="text-slate-600"> · טלפון: </span>
                        <span dir="ltr">{trainingData.phone}</span>
                      </>
                    )}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-600 mb-1">תפקיד</p>
                  <p className="font-medium text-slate-900">{trainingData.commanderRole || '--'}</p>
                </div>
              </div>
              {trainingData.contactPerson?.name && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-600 mb-1">איש קשר</p>
                  <p className="font-medium text-slate-900">
                    {trainingData.contactPerson.name}
                    {trainingData.contactPerson.phone && <span className="text-slate-600"> | </span>}
                    {trainingData.contactPerson.phone && <span dir="ltr">{trainingData.contactPerson.phone}</span>}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* מנהלות */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 className="font-bold text-slate-900 mb-3">מנהלות</h3>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-600 mb-1">מפקדים</p>
                  <p className="font-bold text-slate-900">{forceCommanders}</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-600 mb-1">חוגרים</p>
                  <p className="font-bold text-slate-900">{forceSoldiers}</p>
                </div>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">גזרה</p>
                <p className="font-medium text-slate-900">
                  {trainingData.zone ? (ZONE_NAMES[trainingData.zone] || trainingData.zone) : '--'}
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">מיקום</p>
                <p className="font-medium text-slate-900">
                  {requestLocation(trainingData, '--')}
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-2">תאריכים ושעות</p>
                <div className="space-y-2">
                  {trainingData.times && trainingData.times.length > 0 ? (
                    trainingData.times.map((t: any, i: number) => (
                      <div key={i} className="flex items-center justify-between gap-3">
                        <span className="font-medium text-slate-900" dir="ltr">
                          {t.date ? formatDateDMY(t.date) : 'לא נבחר'}
                        </span>
                        <span className="font-medium text-slate-900" dir="ltr">
                          {t.startTime || '--:--'} - {t.endTime || '--:--'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="font-medium text-slate-900">--</p>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                {trainingData.needsFood && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2">
                    <Check className="w-4 h-4 text-green-600" />
                    <span className="text-sm text-green-900">נדרש תיאום אוכל</span>
                  </div>
                )}
                {trainingData.needsSleep && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2">
                    <Check className="w-4 h-4 text-green-600" />
                    <span className="text-sm text-green-900">נדרש תיאום שינה</span>
                  </div>
                )}
                {trainingData.additionalRequirements && (
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-600 mb-1">דרישות נוספות</p>
                    <p className="text-sm text-slate-900">{trainingData.additionalRequirements}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
