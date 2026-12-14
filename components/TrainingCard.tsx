'use client'
import Image from 'next/image'

import { TRAININGS } from './trainings/data'

interface TrainingCardProps {
  training: typeof TRAININGS[0]
  onClick: () => void
}

export default function TrainingCard({ training, onClick }: TrainingCardProps) {
  return (
    <div 
      onClick={onClick}
      className="relative group overflow-hidden rounded-xl bg-slate-900 shadow-lg transition-all duration-300 hover:scale-[1.02] hover:shadow-yellow-500/20 cursor-pointer border border-transparent hover:border-yellow-500 min-h-[320px]"
    >
      {/* Image Background */}
      {training.image ? (
        <div className="absolute inset-0 w-full h-full">
          <Image
            src={training.image}
            alt={training.title}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover opacity-40 group-hover:opacity-60 transition-opacity duration-500"
          />
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-blue-950 to-slate-900"></div>
      )}
      
      {/* Overlay Gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-blue-950/90 via-blue-950/40 to-transparent"></div>
      
      {/* Content */}
      <div className="relative z-10 flex flex-col justify-end h-full p-6">
        <h3 className="text-2xl font-bold text-white mb-2 group-hover:text-yellow-400 transition-colors">
          {training.title}
        </h3>
        <p className="text-slate-300 text-sm line-clamp-3 leading-relaxed">
          {training.description}
        </p>
        
        <div className="mt-4 flex items-center gap-2 text-yellow-500 text-sm font-bold opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 transition-all">
          <span>פרטים נוספים</span>
          <span>←</span>
        </div>
      </div>
    </div>
  )
}
