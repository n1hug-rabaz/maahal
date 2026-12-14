'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatDateDMY } from '@/lib/formatDate'
import { getTrainingName } from '@/lib/trainings/catalog'
import { zoneLabel, forceCounts, requestLocation } from '@/lib/labels'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { ArrowRight, Check } from 'lucide-react'

export default function TrainingSummaryPage() {
  const params = useParams()
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  // מונה גרסה — כל שינוי חי מגדיל אותו ומפעיל טעינה מחדש
  const [version, setVersion] = useState(0)

  // עדכון חי: אם הבקשה משתנה בזמן שהמסך פתוח
  useRealtimeTable('training_requests', () => setVersion((v) => v + 1))
  const [error, setError] = useState<string | null>(null)
  const [request, setRequest] = useState<any>(null)
  const [userData, setUserData] = useState<any>(null)

  useEffect(() => {
    async function fetchRequest() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }

        // Fetch the training request
        // אין סינון לפי user_id: ה-RLS כבר קובע מי רואה את האימון —
        // המזמין, המשובצים והצוות. סינון כאן חסם קצין וחונך משובצים.
        const { data: requestData, error: requestError } = await supabase
          .from('training_requests')
          .select('*')
          .eq('id', params.id)
          .maybeSingle()

        if (requestError) {
          setError('טעינת האימון נכשלה')
          setLoading(false)
          return
        }
        if (!requestData) {
          setError('אין הרשאה לצפות באימון הזה')
          setLoading(false)
          return
        }

        setRequest(requestData)

        // Fetch user data
        const { data: profileData } = await supabase
          .from('users')
          .select('full_name, military_rank, military_role')
          .eq('id', user.id)
          .maybeSingle()

        setUserData(profileData)
        setLoading(false)
      } catch (err) {
        setError('שגיאה בטעינת הנתונים')
        setLoading(false)
      }
    }

    fetchRequest()
  }, [params.id, supabase, router, version])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-600">טוען...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <div className="max-w-4xl mx-auto">
          <div className="bg-red-50 border border-red-200 rounded-xl p-6">
            <p className="text-red-600">שגיאה: {error}</p>
            <button
              onClick={() => router.push('/dashboard')}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              חזור לדשבורד
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!request) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <div className="max-w-4xl mx-auto">
          <p className="text-slate-600">לא נמצא אימון</p>
          <button
            onClick={() => router.push('/dashboard')}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            חזור לדשבורד
          </button>
        </div>
      </div>
    )
  }

  const getZoneName = (zone: string) => zoneLabel(zone, 'העורף')

  const trainingData = request.request_data
  const trainingIds = trainingData?.trainingIds || []

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-4xl mx-auto py-6 px-4">
        {/* Header */}
        <div className="mb-6">
          <button
            onClick={() => router.push('/dashboard')}
            className="text-slate-600 hover:text-slate-700 mb-4 flex items-center gap-2"
          >
            <ArrowRight className="w-4 h-4" />
            חזור לדשבורד
          </button>
          
          <div className="bg-gradient-to-r from-slate-800 to-slate-900 text-white rounded-xl p-6">
            <h1 className="text-2xl font-bold mb-2">סיכום בקשת אימון</h1>
            <p className="text-slate-300 text-sm">
              {userData?.military_rank && <span>{userData.military_rank} </span>}
              {userData?.full_name || 'משתמש'}
            </p>
            <div className="mt-2">
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                request.status === 'pending' ? 'bg-yellow-500 text-white' :
                request.status === 'approved' ? 'bg-green-500 text-white' :
                request.status === 'rejected' ? 'bg-red-500 text-white' :
                'bg-slate-500 text-white'
              }`}>
                {request.status === 'pending' && 'בהמתנה'}
                {request.status === 'approved' && 'אושר'}
                {request.status === 'rejected' && 'נדחה'}
                {request.status === 'draft' && 'טיוטה'}
              </span>
            </div>
          </div>
        </div>

        {/* פרטי הכוח */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-4">
          <h3 className="font-bold text-slate-900 mb-3">פרטי הכוח</h3>
          <div className="space-y-3">
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">סימול יחידה</p>
              <p className="font-medium text-slate-900">{trainingData?.unitCode || '--'}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">מפקד מלווה</p>
                <p className="font-medium text-slate-900">{trainingData?.commanderName || '--'}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">תפקיד</p>
                <p className="font-medium text-slate-900">{trainingData?.commanderRole || '--'}</p>
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">טלפון</p>
              <p className="font-medium text-slate-900" dir="ltr">{trainingData?.phone || '--'}</p>
            </div>
            {trainingData?.contactPerson?.name && (
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">איש קשר</p>
                <p className="font-medium text-slate-900">
                  {trainingData.contactPerson.name}
                  {trainingData.contactPerson.phone && (
                    <span className="text-slate-600"> | </span>
                  )}
                  {trainingData.contactPerson.phone && (
                    <span dir="ltr">{trainingData.contactPerson.phone}</span>
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* אימונים שנבחרו */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-4">
          <h3 className="font-bold text-slate-900 mb-3">אימונים שנבחרו</h3>
          <div className="grid grid-cols-1 gap-2">
            {trainingIds.map((id: number) => (
              <div key={id} className="flex items-center gap-2 bg-blue-50 rounded-lg p-3">
                <Check className="w-4 h-4 text-blue-600" />
                <span className="font-medium text-slate-900 text-sm">{getTrainingName(id)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* לוגיסטיקה */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-4">
          <h3 className="font-bold text-slate-900 mb-3">מנהלות</h3>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">מפקדים</p>
                <p className="font-bold text-slate-900">
                  {forceCounts(trainingData?.forceSize).commanders}
                </p>
              </div>
              <div className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-600 mb-1">חוגרים</p>
                <p className="font-bold text-slate-900">
                  {forceCounts(trainingData?.forceSize).soldiers}
                </p>
              </div>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">גזרה</p>
              <p className="font-medium text-slate-900">
                {trainingData?.zone ? getZoneName(trainingData.zone) : '--'}
              </p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">מיקום</p>
              <p className="font-medium text-slate-900">{requestLocation(trainingData, '--')}</p>
            </div>
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-xs text-slate-600 mb-1">תאריכים ושעות</p>
              <p className="font-medium text-slate-900" dir="ltr">
                {trainingData?.times && trainingData.times.length > 0 
                  ? trainingData.times.map((t: any) =>
                      `${t.date ? formatDateDMY(t.date) : 'לא נבחר'} ${t.startTime || '--:--'}-${t.endTime || '--:--'}`
                    ).join(' | ') 
                  : '--'}
              </p>
            </div>
            <div className="space-y-2">
              {trainingData?.needsFood && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-600" />
                  <span className="text-sm text-green-900">נדרש תיאום אוכל</span>
                </div>
              )}
              {trainingData?.needsSleep && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-center gap-2">
                  <Check className="w-4 h-4 text-green-600" />
                  <span className="text-sm text-green-900">נדרש תיאום שינה</span>
                </div>
              )}
              {trainingData?.additionalRequirements && (
                <div className="bg-slate-50 rounded-lg p-3">
                  <p className="text-xs text-slate-600 mb-1">דרישות נוספות</p>
                  <p className="text-sm text-slate-900">{trainingData.additionalRequirements}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* כפתור חזור */}
        <div className="mt-6">
          <button
            onClick={() => router.push('/dashboard')}
            className="w-full px-4 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-bold"
          >
            חזור לדשבורד
          </button>
        </div>
      </div>
    </div>
  )
}
