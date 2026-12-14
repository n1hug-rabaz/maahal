'use client'
import Image from 'next/image'

import { X, MapPin, Clock, Target } from 'lucide-react'
import { createPortal } from 'react-dom'
import { TRAININGS } from './trainings/data'

interface TrainingModalProps {
  isOpen: boolean
  onClose: () => void
  trainingId: number | null
  onOpenWizard: () => void
  /** האם התפקיד הזה רשאי לפתוח בקשת אימון */
  canBook?: boolean
}

export default function TrainingModal({ isOpen, onClose, trainingId, onOpenWizard, canBook = true }: TrainingModalProps) {
  const training = TRAININGS.find(t => t.id === trainingId)
  
  if (!isOpen || !training) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in duration-200">
      <div 
        className="bg-white rounded-2xl shadow-2xl animate-zoom-in duration-200"
        style={{ 
          width: 'min(600px, 95vw)', 
          height: 'min(800px, 90vh)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Hero Image - grows to fill remaining space */}
        <div className="relative flex-1 overflow-hidden rounded-t-2xl">
          {training.image && (
            <Image
              src={training.image}
              alt={training.title}
              fill
              sizes="600px"
              className="object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/30 to-transparent rounded-t-2xl"></div>
          <div className="absolute inset-0 flex flex-col justify-end p-6">
            <h2 className="text-3xl font-bold text-white mb-1">{training.title}</h2>
          </div>
          <button 
            onClick={onClose}
            className="absolute top-4 left-4 text-slate-600 hover:text-white transition-colors bg-black/40 hover:bg-black/60 rounded-full p-2"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Fixed bottom section - no scroll */}
        <div className="flex-shrink-0 p-6 space-y-6">
          
          {/* Meta Info */}
          <div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-5">
            <div className="text-center">
              <Clock className="w-5 h-5 text-blue-600 mx-auto mb-1" />
              <p className="text-[10px] text-slate-600 font-bold uppercase tracking-wider">משך</p>
              <p className="text-sm font-bold text-slate-900">{training.duration || '45-90 דקות'}</p>
            </div>
            <div className="text-center">
              <Target className="w-5 h-5 text-blue-600 mx-auto mb-1" />
              <p className="text-[10px] text-slate-600 font-bold uppercase tracking-wider">סוג</p>
              <p className="text-sm font-bold text-slate-900">{training.type || 'תיאוריה + מעשי'}</p>
            </div>
            <div className="text-center">
              <MapPin className="w-5 h-5 text-blue-600 mx-auto mb-1" />
              <p className="text-[10px] text-slate-600 font-bold uppercase tracking-wider">מיקום</p>
              <p className="text-sm font-bold text-slate-900">{training.location || 'שטח פתוח / מבנה'}</p>
            </div>
          </div>

          {/* Details */}
          <div className="space-y-3">
            <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <span className="w-1 h-6 bg-yellow-500 rounded-full"></span>
              פירוט האימון
            </h3>
            <p className="text-slate-600 leading-relaxed whitespace-pre-line">
              {training.details}
            </p>
          </div>

          {/* CTA Button - Book Training */}
          {!canBook && (
            <p className="w-full text-center text-sm text-slate-600 bg-slate-100 rounded-xl py-3">
              הזמנת אימונים פתוחה לקצינים, למפקד המגמה ולמגמת הרבנות
            </p>
          )}
          <button 
            onClick={onOpenWizard}
            hidden={!canBook}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-4 px-6 rounded-xl transition-colors text-lg"
          >
            קביעת אימון
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}