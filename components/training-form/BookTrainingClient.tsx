'use client'

import { useEffect, useState } from 'react'
import { canOrderTraining } from '@/lib/permissions'
import { TrainingWizardModal } from '@/components/training-form/TrainingWizardModal'

/**
 * הזמנת אימון. התפקיד והאם המשתמש חייל מגמה מגיעים מהשרת, ולכן הטופס
 * נפתח מיד — בלי להמתין לשתי בקשות זהות.
 */
export default function BookTrainingClient({
  role, isSoldier, viewer,
}: {
  role: string
  isSoldier: boolean
  viewer?: { id: string; unitSymbol: string | null; fullName: string | null; militaryRole: string | null; phone: string | null } | null
}) {
  const canBook = canOrderTraining(role, isSoldier)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    if (canBook) setIsOpen(true)
  }, [canBook])

  if (!canBook) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white px-6">
        <p className="text-slate-600 text-center">
          הזמנת אימונים פתוחה לקצינים, למפקד המגמה ולמגמת הרבנות.
        </p>
      </div>
    )
  }

  return (
    <>
      <TrainingWizardModal isOpen={isOpen} onClose={() => setIsOpen(false)} preSelectedTrainingId={null} viewer={viewer} />
      <div className="min-h-screen flex items-center justify-center bg-white">
        <p className="text-slate-600">טוען טופס קביעת אימון...</p>
      </div>
    </>
  )
}
