'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { isTimeInPast, trainingDateIssue } from '@/lib/constants/holidays'
import { useForm } from 'react-hook-form'
import { useUserData } from '@/lib/hooks/useUserData'
import { isStaff } from '@/lib/permissions'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { createClient } from '@/lib/supabase/client'
import { LOCATION_HE } from '@/lib/labels'
import { TrainingStep1 } from '@/components/training-form/TrainingStep1'
import { TrainingStep2 } from '@/components/training-form/TrainingStep2'
import { TrainingStep3 } from '@/components/training-form/TrainingStep3'
import { TrainingReview } from '@/components/training-form/TrainingReview'
import { TrainingRequestForm } from '@/lib/types/trainingRequest'

interface TrainingWizardModalProps {
  isOpen: boolean
  onClose: () => void
  preSelectedTrainingId: number | null
  /** כשמעבירים בקשה קיימת — האשף עורך אותה במקום ליצור חדשה */
  editingRequest?: { id: string; status: string; request_data: any } | null
  /** נקרא אחרי שמירה מוצלחת במצב עריכה */
  onSaved?: () => void
}

export function TrainingWizardModal({
  isOpen,
  onClose,
  preSelectedTrainingId,
  editingRequest = null,
  onSaved,
  viewer,
}: TrainingWizardModalProps & {
  /** פרטי המזמין מהשרת — חוסך שתי בקשות בפתיחת הטופס */
  viewer?: { id: string; unitSymbol: string | null; fullName: string | null; militaryRole: string | null; phone: string | null } | null
}) {
  const { role } = useUserData()
  // משתמש רגיל: פרטי מפקד הכוח ממולאים אוטומטית ואינם ניתנים לשינוי
  const lockStep1 = !isStaff(role)
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const [editingSection, setEditingSection] = useState<number | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  // הסבר נדרש בעריכה של אימון מאושר
  const [editReason, setEditReason] = useState('')
  const isEditing = !!editingRequest

  // מפתח יציב לבקשה הנערכת. תלות באובייקט עצמו גרמה ל-reset בכל רינדור —
  // כלומר הטופס התאפס תוך שניות אחרי שהתחלת להקליד.
  const editingKey = editingRequest
    ? `${editingRequest.id}:${editingRequest.status}:${JSON.stringify(editingRequest.request_data ?? null).length}`
    : ''
  const editingRef = useRef(editingRequest)
  useEffect(() => {
    editingRef.current = editingRequest
  }, [editingRequest])
  const formRef = useRef<HTMLDivElement>(null)
  
  const supabase = createClient()

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    watch,
    trigger,
    formState: { errors, isValid, isDirty },
  } = useForm<TrainingRequestForm>({
    defaultValues: {
      needsFood: false,
      needsSleep: false,
      contactPerson: { name: '', phone: '' },
      forceSize: { commanders: 0, soldiers: 0 },
      trainingIds: [],
      times: [],
    },
    mode: 'onChange',
  })

  const scrollToTop = useCallback(() => {
    if (formRef.current) {
      formRef.current.scrollTop = 0
    }
  }, [])

  const getProgressWidth = () => {
    if (showReview) return '100%'
    if (currentStep >= 2) return '100%'
    return `${(currentStep / 2) * 100}%`
  }
  
  // Calculate width relative to gray line width (100% - 3rem offset)
  const getProgressWidthCalc = () => {
    if (showReview) return 'calc(100% - 3rem)'
    if (currentStep >= 2) return 'calc(100% - 3rem)'
    if (currentStep === 1) return 'calc(33.33% - 1rem)'
    return '0%'
  }


  /**
   * מילוי טופס עריכה מנתוני הבקשה.
   *
   * שתי מלכודות שהיו כאן:
   *   · סדר הכוחות נשמר בשדות המוכנים (soldiers/commanders), אבל הטופס מציג
   *     רק את השדות הידניים (…Custom) — ולכן עריכה הציגה 0 במקום הכמות.
   *   · מיקום שאינו מא״ל או "אחר" (שטח, סימולטור, כיתה…) לא סומן בכלל,
   *     והמשתמש חשב שאין מיקום.
   */
  const buildEditValues = (raw: any) => {
    const data = raw || {}
    const fs = data.forceSize || {}
    const num = (v: unknown) => {
      const n = Number(v)
      return Number.isFinite(n) && n > 0 ? n : 0
    }
    const commandersCustom = num(fs.commandersCustom) || num(fs.commanders)
    const soldiersCustom = num(fs.soldiersCustom) || num(fs.soldiers)

    let locationType = String(data.locationType || '')
    let locationOther = String(data.locationOther || '')
    if (locationType && locationType !== 'mal' && locationType !== 'other') {
      locationOther = LOCATION_HE[locationType] || locationType
      locationType = 'other'
    }

    return {
      ...data,
      locationType,
      locationOther,
      forceSize: { commanders: 0, soldiers: 0, commandersCustom, soldiersCustom },
    }
  }

  useEffect(() => {
    if (!isOpen) return

    async function initialize() {
      try {
        // כשהפרטים הגיעו מהשרת — אין צורך בשאילתת פרופיל נוספת
        if (viewer) {
          if (editingRef.current) {
            reset({
              needsFood: false, needsSleep: false,
              contactPerson: { name: '', phone: '' },
              forceSize: { commanders: 0, soldiers: 0 },
              trainingIds: [], times: [],
              ...buildEditValues(editingRef.current.request_data),
            } as TrainingRequestForm)
            setEditReason('')
            setIsLoaded(true)
            return
          }
          setValue('unitCode', viewer.unitSymbol || '')
          setValue('commanderName', viewer.fullName || '')
          setValue('commanderRole', viewer.militaryRole || '')
          setValue('phone', viewer.phone || '')
          setIsLoaded(true)
          return
        }

        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return

        // מצב עריכה: טוענים את הבקשה הקיימת במקום להתחיל טופס חדש
        if (editingRef.current) {
          reset({
            needsFood: false,
            needsSleep: false,
            contactPerson: { name: '', phone: '' },
            forceSize: { commanders: 0, soldiers: 0 },
            trainingIds: [],
            times: [],
            ...buildEditValues(editingRef.current.request_data),
          } as TrainingRequestForm)
          setEditReason('')
          setIsLoaded(true)
          return
        }

        // מילוי פרטי הפרופיל
        const { data: profile } = await supabase
          .from('users')
          .select('*')
          .eq('id', user.id)
          .maybeSingle()

        if (profile) {
          setValue('unitCode', profile.unit_symbol || '')

          setValue('commanderName', profile.full_name || user.email?.split('@')[0] || '')
          setValue('commanderRole', profile.military_role || profile.military_rank || '')
          setValue('phone', profile.phone || '')
        }

        // האימון שנבחר מראש, אם הגיעו מהתפריט
        if (preSelectedTrainingId) {
          setValue('trainingIds', [preSelectedTrainingId])
        }

        setIsLoaded(true)
      } catch (error) {
        console.error('Error initializing wizard:', error)
      }
    }

    initialize()
  }, [isOpen, preSelectedTrainingId, editingKey, reset, supabase, setValue, viewer])

  // אין שמירת טיוטות. בקשה נוצרת רק בשליחה, ושינוי של בקשה קיים נשמר באימון עצמו.

  const goToStep = (step: number) => {
    setCurrentStep(step)
    setShowReview(false)
    setEditingSection(null)
    scrollToTop()
  }

  const validateStep = async (step: number): Promise<boolean> => {
    switch (step) {
      case 0: // Step 1: all fields required
        return await trigger(['unitCode', 'commanderName', 'commanderRole', 'phone', 'contactPerson.name', 'contactPerson.phone'])
      case 1: // Step 2: min 1 training
        const trainings = watch('trainingIds')
        if (!trainings || trainings.length === 0) {
          alert('יש לבחור לפחות אימון אחד')
          return false
        }
        return true
      case 2: // Step 3: ALL required - collect all missing fields into one alert
        const commandersCustom = watch('forceSize.commandersCustom')
        const soldiersCustom = watch('forceSize.soldiersCustom')
        const commandersNum = Number(commandersCustom) || 0
        const soldiersNum = Number(soldiersCustom) || 0
        const timesData = watch('times')
        const zoneVal = watch('zone')

        // Location: query checkboxes with data-location attribute for reliability
        const checkboxes = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-location]')
        let malChecked = false
        let otherChecked = false
        checkboxes.forEach(cb => {
          if (cb.dataset.location === 'mal') malChecked = cb.checked
          if (cb.dataset.location === 'other') otherChecked = cb.checked
        })

        // Build list of all missing fields for one unified alert
        const missing: string[] = []
        if (commandersNum + soldiersNum === 0) {
          missing.push('סדר כוחות')
        }
        if (!malChecked && !otherChecked) {
          missing.push('מיקום')
        }
        if (!zoneVal) {
          missing.push('גזרה')
        }
        if (!timesData || timesData.length === 0 || !timesData.some((t: any) => t.date && t.startTime && t.endTime)) {
          missing.push('תאריך ושעות')
        }
        // תאריך שעבר, שישי, שבת או חג — לא ניתן לקבוע. גם שעה שכבר עברה היום.
        const badDates = (timesData || [])
          .filter((t: any) => t?.date)
          .map((t: any) => trainingDateIssue(t.date))
          .filter((issue: string | null) => !!issue)
        if (badDates.length > 0) {
          alert('לא ניתן לקבוע אימון בתאריך הזה: ' + badDates.join(' · '))
          return false
        }
        const pastHours = (timesData || []).filter(
          (t: any) => t?.date && t?.startTime && isTimeInPast(t.date, t.startTime)
        )
        if (pastHours.length > 0) {
          alert('בתאריך של היום ניתן לבחור רק שעות שעוד לא עברו')
          return false
        }
        if (missing.length > 0) {
          alert('אחד או יותר מהפרטים לא הוזנו — אנא מלאו: ' + missing.join('، '))
          return false
        }
        return true
      default:
        return true
    }
  }

  const handleNext = async () => {
    if (currentStep === 2) {
      // Step 3 -> Review: validate first, then show review
      if (await validateStep(currentStep)) {
        setShowReview(true)
        setEditingSection(null)
        scrollToTop()
      }
      return
    }

    if (await validateStep(currentStep)) {
      goToStep(currentStep + 1)
    }
  }

  const handlePrev = () => {
    if (showReview) {
      setShowReview(false)
      setEditingSection(null)
      scrollToTop()
    } else if (currentStep > 0) {
      goToStep(currentStep - 1)
    }
  }

  const handleCancel = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await supabase
          .from('training_requests')
          .delete()
          .eq('user_id', user.id)
          .eq('status', 'draft')
      }
    } catch (error) {
      console.error('Error clearing draft:', error)
    }
    onClose()
  }

  const onSubmit = async (data: TrainingRequestForm) => {
    try {
      setIsSubmitting(true)

      // מצב עריכה — דרך פונקציה מאובטחת, כדי שההרשאה וההסבר ייאכפו בשרת
      if (editingRequest) {
        const { error: editError } = await supabase.rpc('update_training_request', {
          p_request_id: editingRequest.id,
          p_request_data: data,
          p_reason: editReason.trim() || null,
        })
        if (editError) {
          alert(editError.message)
          return
        }
        onSaved?.()
        onClose()
        return
      }

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        alert('לא מזוהה. אנא התחברו שוב.')
        return
      }

      const { data: existing } = await supabase
        .from('training_requests')
        .select('id')
        .eq('user_id', user.id)
        .eq('status', 'draft')
        .maybeSingle()

      if (existing) {
        const { error: updateError } = await supabase
          .from('training_requests')
          .update({ request_data: data, status: 'pending', submitted_at: new Date().toISOString() })
          .eq('id', existing.id)

        if (updateError) {
          console.error('Update error:', updateError)
          alert('שגיאה בשליחה. אנא נסו שוב.')
          return
        }
      } else {
        const { error: insertError } = await supabase
          .from('training_requests')
          .insert({ user_id: user.id, status: 'pending', submitted_at: new Date().toISOString(), request_data: data })

        if (insertError) {
          console.error('Insert error:', insertError)
          alert('שגיאה בשליחה. אנא נסו שוב.')
          return
        }
      }

      onClose()
      router.push('/dashboard')
    } catch (error) {
      console.error('Error in submit:', error)
      alert('שגיאה בשליחה. אנא נסו שוב.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // ESC סוגר את האשף — כמו כל מודאל במערכת
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleCancel() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflowY
    document.body.style.overflowY = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflowY = prev
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const renderStepContent = () => {
    switch (currentStep) {
      case 0: return <TrainingStep1 register={register} errors={errors} watch={watch} setValue={setValue} locked={lockStep1} />
      case 1: return <TrainingStep2 register={register} errors={errors} watch={watch} setValue={setValue} />
      case 2: return <TrainingStep3 register={register} errors={errors} watch={watch} setValue={setValue} />
      default: return null
    }
  }

  if (!isOpen) return null

  const stepLabels = ['פרטים', 'אימון', 'לוגיסטיקה', 'סיכום']
  const totalSteps = stepLabels.length - 1 // 3 (0, 1, 2, 3)

  // פורטל ל-body: ‏position:fixed בתוך עמוד עם transform/אנימציה מתמקם
  // ביחס לאותו אב ולא למסך — וזה מה שהשאיר את המודאל מחוץ לתצוגה.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm md:pt-24">
      <div 
        className="bg-white rounded-lg shadow-2xl w-full max-w-md md:max-w-xl max-h-[90vh] overflow-hidden flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="בקשת אימון"
      >
        {/* Header with progress line */}
        <div className="bg-slate-900 px-4 pt-4 pb-5 flex-shrink-0">
          <div className="flex justify-end mb-4">
            <button onClick={handleCancel} aria-label="סגירה" className="text-slate-600 hover:text-white transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* DUTYX-style Progress Line - connector between each step */}
          <div className="w-full py-2" dir="rtl">
            <div className="flex items-start justify-between min-w-0">
              {stepLabels.map((label, index) => {
                const isPast = showReview ? (index < 3) : (index < currentStep);
                const isCurrent = showReview ? (index === 3) : (index === currentStep);
                const isLast = index === stepLabels.length - 1;
                const done = isPast;
                const isClickable = isPast && !showReview;

                return (
                  <div
                    key={index}
                    className="relative flex flex-col items-center min-w-0 flex-1"
                  >
                    {/* Connector line between steps — DUTYX style */}
                    {!isLast && (
                      <div
                        className={`absolute top-3.5 h-[2px] ${
                          done
                            ? 'bg-blue-500'
                            : isCurrent
                            ? 'bg-gradient-to-l from-blue-500 to-slate-200'
                            : 'bg-slate-200'
                        }`}
                        style={{ right: 'calc(50% + 6px)', left: 'calc(-50% + 6px)' }}
                      />
                    )}

                    <button
                      onClick={() => {
                        if (!showReview && index < currentStep) {
                          goToStep(index)
                        } else if (showReview && index < 3) {
                          goToStep(index)
                        }
                      }}
                      disabled={showReview ? (index === 3 || !isPast) : (index > currentStep || !isPast)}
                      className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                        done
                          ? 'bg-white border-blue-500 text-blue-500'
                          : isCurrent
                          ? 'bg-blue-500 border-blue-500 text-white'
                          : 'bg-slate-100 border-slate-300 text-slate-600'
                      } ${isClickable ? 'cursor-pointer hover:scale-110' : 'cursor-default'}`}>
                      {done ? (
                        <svg className="w-3 h-3 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        <span className={`text-[9px] font-bold ${isCurrent ? 'text-white' : 'text-slate-400'}`}>{index + 1}</span>
                      )}
                    </button>
                    <span className={`text-[9px] mt-1.5 font-medium ${
                      isCurrent ? 'text-blue-300' : done ? 'text-blue-300' : 'text-slate-400'
                    }`}>
                      {label}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Form */}
        <div ref={formRef} className="flex-1 overflow-y-auto p-5">
          {showReview ? (
            <TrainingReview
              formData={watch() as TrainingRequestForm}
              onBack={() => { setShowReview(false); scrollToTop() }}
              onSubmit={() => handleSubmit(onSubmit)()}
              isSubmitting={isSubmitting}
              onEditSection={(section) => setEditingSection(editingSection === section ? null : section)}
              editingSection={editingSection}
              setValue={setValue}
            />
          ) : (
            renderStepContent()
          )}
        </div>

        {/* בעריכת אימון מאושר — הסבר חובה על השינוי */}
        {isEditing && showReview && editingRequest?.status === 'approved' && (
          <div className="border-t border-amber-200 bg-amber-50 p-4 flex-shrink-0">
            <label htmlFor="editReason" className="block text-sm font-bold text-amber-900 mb-1">
              הסבר לעריכה <span className="text-red-600">*</span>
            </label>
            <p className="text-xs text-amber-800 mb-2">
              האימון כבר אושר. יש להסביר למה משנים אותו.
            </p>
            <textarea
              id="editReason"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              rows={2}
              className="w-full text-sm border border-amber-300 rounded-lg px-3 py-2 bg-white text-slate-900 focus:ring-2 focus:ring-amber-500"
              placeholder="מה הסיבה לשינוי?"
            />
          </div>
        )}

        {/* Footer */}
        <div className="border-t border-slate-200 p-4 flex gap-2 bg-white flex-shrink-0">
          {currentStep > 0 || showReview ? (
            <button onClick={handlePrev} className="flex-1 px-3 py-2 border border-slate-300 text-slate-600 rounded-lg text-sm hover:bg-slate-50">
              הקודם
            </button>
          ) : null}
          <button
            onClick={
              showReview
                ? () => {
                    if (isEditing && editingRequest?.status === 'approved' && !editReason.trim()) {
                      alert('עריכת אימון מאושר מחייבת הסבר')
                      return
                    }
                    handleSubmit(onSubmit)()
                  }
                : handleNext
            }
            className={`flex-1 px-3 py-2 text-white rounded-lg hover:opacity-90 text-sm font-bold ${showReview ? 'bg-green-700 hover:bg-green-800' : 'bg-blue-600 hover:bg-blue-700'}`}
          >
            {showReview
              ? isEditing ? 'שמירת שינויים' : 'שלח בקשה'
              : currentStep === 2 ? 'סיכום' : 'הבא'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
