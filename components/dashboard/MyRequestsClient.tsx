'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { trainingHref } from '@/lib/trainingLinks'
import { createClient } from '@/lib/supabase/client'
import { formatDateDMY } from '@/lib/formatDate'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { fetchVisibleAssignments, type Assignment } from '@/lib/trainingAssignments'
import { getTrainingNames } from '@/lib/trainings/catalog'

interface TrainingRequest {
  id: string
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'cancelled'
  submitted_at: string | null
  reviewed_at: string | null
  admin_notes: string | null
  rejection_reason: string | null
  request_data: any
  created_at: string
}

export interface MyRequestsInitial {
  requests: TrainingRequest[]
  assignments: Record<string, Assignment[]>
}

export default function MyRequestsClient({ initial }: { initial: MyRequestsInitial }) {
  const router = useRouter()
  const [requests, setRequests] = useState<TrainingRequest[]>(initial.requests)
  const [assignments, setAssignments] = useState<Record<string, Assignment[]>>(initial.assignments)
  const [loading, setLoading] = useState(false)
  // מונה גרסה — כל שינוי חי מגדיל אותו ומפעיל טעינה מחדש
  const [version, setVersion] = useState(0)

  // עדכון חי: סטטוס הבקשה מתעדכן כאן מיד
  useRealtimeTable('training_requests', () => setVersion((v) => v + 1))

  const firstVersion = useRef(0)
  useEffect(() => {
    if (version === firstVersion.current && initial) return
    async function fetchRequests() {
      try {
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return

        const { data, error } = await supabase
          .from('training_requests')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })

        if (error) {
          console.error('Error fetching requests:', error)
        } else {
          const rows = data || []
          setRequests(rows)
          // השיבוץ שמשתמש קצה רשאי לראות: קצין וחונך מוביל בלבד, מסונן בשרת
          setAssignments(await fetchVisibleAssignments(rows.map((r) => r.id)))
        }
      } catch (error) {
        console.error('Error:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchRequests()
  }, [version, initial])

  const getStatusInfo = (status: string) => {
    switch (status) {
      case 'draft':
        return { label: 'טיוטה', color: 'bg-slate-100 text-slate-700 border-slate-200' }
      case 'pending':
        return { label: 'ממתינה לאישור', color: 'bg-amber-100 text-amber-700 border-amber-200' }
      case 'approved':
        return { label: 'מאושרת', color: 'bg-green-100 text-green-700 border-green-200' }
      case 'rejected':
        return { label: 'נדחתה', color: 'bg-red-100 text-red-700 border-red-200' }
      default:
        return { label: status, color: 'bg-gray-100 text-gray-700 border-gray-200' }
    }
  }

  const trainingDate = (data: any) => {
    const iso = data?.times?.[0]?.date
    return iso ? formatDateDMY(iso) : null
  }

  const officerOf = (requestId: string) =>
    (assignments[requestId] || []).find((a) => a.assignment_role === 'officer')

  const leadOf = (requestId: string) =>
    (assignments[requestId] || []).find((a) => a.is_lead_instructor)

  const personLabel = (a: Assignment) =>
    [a.military_rank, a.full_name].filter(Boolean).join(' ')

  if (loading && requests.length === 0) {
    return (
      <>
        <div className="flex justify-center items-center h-64">
          <p className="text-slate-600">טוען...</p>
        </div>
      </>
    )
  }

  return (
    <>
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-slate-900">הבקשות שלי</h1>
          <button
            onClick={() => router.push('/book-training')}
            className="inline-flex items-center min-h-[44px] px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            בקשה חדשה
          </button>
        </div>

        {requests.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
            <p className="text-slate-600 mb-4">אין עדיין בקשות אימון</p>
            <button
              onClick={() => router.push('/book-training')}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              צור בקשה ראשונה
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((request) => {
              const statusInfo = getStatusInfo(request.status)
              return (
                <Link
                  key={request.id}
                  href={trainingHref(request.id)}
                  className="block bg-white rounded-xl border border-slate-200 p-6 hover:border-blue-400 hover:shadow-sm transition-colors"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h2 className="font-bold text-lg text-slate-900">
                        בקשה #{request.id.substring(0, 8)}
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        תאריך הגשה:{" "}
                        <span dir="ltr" className="inline-block">{formatDateDMY(request.submitted_at || request.created_at)}</span>
                      </p>
                      {trainingDate(request.request_data) && (
                        <p className="text-sm text-slate-700 mt-1">
                          תאריך האימון:{" "}
                          <span dir="ltr" className="inline-block font-medium">{trainingDate(request.request_data)}</span>
                        </p>
                      )}
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm font-medium border ${statusInfo.color}`}>
                      {statusInfo.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-slate-600">אימון:</span>
                      <p className="text-slate-900 font-medium mt-1">
                        {getTrainingNames(request.request_data?.trainingIds) || '-'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-600">מיקום:</span>
                      <p className="text-slate-900 font-medium mt-1">
                        {request.request_data?.locationType === 'mal' ? 'מא״ל' : request.request_data?.locationOther || '-'}
                      </p>
                    </div>
                  </div>

                  {(officerOf(request.id) || leadOf(request.id)) && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                      {officerOf(request.id) && (
                        <p className="text-sm text-slate-700">
                          <span className="font-bold">פרטי קצין:</span> {personLabel(officerOf(request.id)!)}
                        </p>
                      )}
                      {leadOf(request.id) && (
                        <p className="text-sm text-slate-700">
                          <span className="font-bold">פרטי חונך:</span> {personLabel(leadOf(request.id)!)}
                        </p>
                      )}
                    </div>
                  )}

                  {request.status === 'rejected' && request.rejection_reason && (
                    <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm font-medium text-red-900 mb-1">סיבת הדחייה:</p>
                      <p className="text-sm text-red-700">{request.rejection_reason}</p>
                    </div>
                  )}
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
