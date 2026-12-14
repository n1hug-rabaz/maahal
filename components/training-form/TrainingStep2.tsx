'use client'

import Image from 'next/image'

import { TRAININGS } from '@/components/trainings/data'
import { Check } from 'lucide-react'

interface TrainingStep2Props {
  register: any
  errors: any
  watch: any
  setValue: any
}

// "תמונות מאימונים" הוא תיעוד בלבד ואינו אימון שאפשר להזמין
const SELECTABLE_TRAININGS = TRAININGS.filter((t) => t.id !== 6)

export function TrainingStep2({ register, errors, watch, setValue }: TrainingStep2Props) {
  const selectedTrainings = watch('trainingIds') || []

  const toggleTraining = (id: number) => {
    const current = selectedTrainings || []
    if (current.includes(id)) {
      setValue('trainingIds', current.filter((i: number) => i !== id))
    } else {
      setValue('trainingIds', [...current, id])
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">בחירת אימון</h2>
        <p className="text-slate-600 text-sm">
          בחרו את אחד או יותר האימונים הרלוונטיים לכוח שלכם
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {SELECTABLE_TRAININGS.map((training) => {
          const isSelected = selectedTrainings.includes(training.id)
          return (
            <button
              key={training.id}
              type="button"
              onClick={() => toggleTraining(training.id)}
              className={`relative rounded-lg overflow-hidden border-2 transition-all duration-200 group ${
                isSelected
                  ? 'border-blue-600 shadow-lg shadow-blue-600/20 scale-[1.02]'
                  : 'border-slate-200 hover:border-slate-300 hover:shadow-md'
              }`}
            >
              {/* Image */}
              <div className="relative h-28 overflow-hidden">
                {training.image ? (
                  <Image
                    src={training.image}
                    alt={training.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-blue-950 to-slate-900"></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                
                {/* Selection indicator */}
                {isSelected && (
                  <div className="absolute top-2 left-2 bg-blue-600 text-white rounded-full p-1">
                    <Check className="w-4 h-4" />
                  </div>
                )}
              </div>
              
              {/* Content */}
              <div className="p-3 bg-white">
                <h3 className={`font-bold text-sm mb-1 ${isSelected ? 'text-blue-900' : 'text-slate-900'}`}>
                  {training.title}
                </h3>
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {training.description}
                </p>
                {training.duration && (
                  <p className="text-xs text-slate-600 mt-2">
                    ⏱ {training.duration}
                  </p>
                )}
              </div>
            </button>
          )
        })}
      </div>

      {errors.trainingIds && (
        <p className="text-red-600 text-sm mt-2">{errors.trainingIds.message}</p>
      )}
    </div>
  )
}
