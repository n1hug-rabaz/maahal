

'use client'

import TrainingCard from '@/components/TrainingCard'
import TrainingModal from '@/components/TrainingModal'
import { TrainingWizardModal } from '@/components/training-form/TrainingWizardModal'
import { TRAININGS } from '@/components/trainings/data'
import { useState } from 'react'
import { canOrderTraining } from '@/lib/permissions'

/**
 * תפריט האימונים. הנתונים סטטיים; מה שהגיע מהשרת הוא רק התפקיד והאם
 * המשתמש הוא חייל מגמה — ולכן הדף נפתח בלי שום בקשת נתונים.
 */
export default function TrainingsPageClient({
  role, isSoldier, viewer,
}: {
  role: string
  isSoldier: boolean
  viewer?: { id: string; unitSymbol: string | null; fullName: string | null; militaryRole: string | null; phone: string | null } | null
}) {
  const canBook = canOrderTraining(role, isSoldier)
  const [modalOpen, setModalOpen] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [selectedTrainingId, setSelectedTrainingId] = useState<number | null>(null)

  const handleCardClick = (id: number) => {
    setSelectedTrainingId(id)
    setModalOpen(true)
  }

  const handleOpenWizard = () => {
    setModalOpen(false)
    setWizardOpen(true)
  }

  return (
    <>
      <div className="mb-10">

        {/* Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {TRAININGS.map((training) => (
            <TrainingCard 
              key={training.id} 
              training={training} 
              onClick={() => handleCardClick(training.id)} 
            />
          ))}
        </div>
      </div>

      {/* Training Details Modal */}
      <TrainingModal 
        isOpen={modalOpen} 
        onClose={() => setModalOpen(false)} 
        trainingId={selectedTrainingId}
        onOpenWizard={handleOpenWizard}
        canBook={canBook}
      />

      {/* Training Wizard Modal - Opens on same page */}
      <TrainingWizardModal
        isOpen={wizardOpen}
        onClose={() => {
          setWizardOpen(false)
          setSelectedTrainingId(null)
        }}
        preSelectedTrainingId={selectedTrainingId}
        viewer={viewer}
      />
    </>
  )
}
