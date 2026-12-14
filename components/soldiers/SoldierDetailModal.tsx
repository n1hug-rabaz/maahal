'use client'

import { X, Phone, IdCard, Shield, GraduationCap, Activity, BadgeCheck } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import EfficiencyRing from './EfficiencyRing'
import { ROLE_LABELS } from '@/lib/roles'
import type { SoldierNode } from './SoldierCard'

function Row({
  icon,
  label,
  value,
  ltr = false,
}: {
  icon: React.ReactNode
  label: string
  value: string
  ltr?: boolean
}) {
  return (
    <div className="flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0">
      <span className="text-slate-600 shrink-0">{icon}</span>
      <span className="text-sm text-slate-600 w-28 shrink-0">{label}</span>
      <span className="text-sm font-semibold text-slate-900 flex-1">
        {ltr ? <span dir="ltr">{value}</span> : value}
      </span>
    </div>
  )
}

export default function SoldierDetailModal({
  open,
  onClose,
  soldier,
  showEfficiency = true,
  showRating = false,
  ratingAvg = null,
  ratingCount = 0,
  relativeEfficiency,
  maxTrainingCount,
  commanderName,
}: {
  open: boolean
  onClose: () => void
  soldier: SoldierNode | null
  /** false = אין הרשאה לראות יעילות של החייל הזה — גם לא את מספר האימונים */
  showEfficiency?: boolean
  showRating?: boolean
  ratingAvg?: number | null
  ratingCount?: number
  relativeEfficiency: number
  maxTrainingCount: number
  commanderName?: string | null
}) {
  if (!soldier) return null

  return (
    <Modal open={open} onClose={onClose} label="פרטי חייל">
      <div className="bg-white w-full max-w-lg max-h-full rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="bg-[#1E293B] px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center font-bold">
              {soldier.full_name.trim().charAt(0) || '?'}
            </div>
            <div>
              <h2 className="text-white font-bold text-lg leading-tight">{soldier.full_name}</h2>
              <p className="text-slate-300 text-xs">
                {soldier.rank}
                <span className="mx-1">·</span>
                {(soldier as { military_role?: string }).military_role || '—'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירה"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-3">
          <Row icon={<IdCard size={17} />} label="שם מלא" value={soldier.full_name} />
          <Row icon={<IdCard size={17} />} label="קוד משתמש" value={soldier.personal_id || '—'} ltr />
          <Row
            icon={<BadgeCheck size={17} />}
            label="תפקיד"
            value={soldier.military_role || '—'}
          />
          <Row icon={<GraduationCap size={17} />} label="דרגה" value={soldier.rank} />
          <Row icon={<Phone size={17} />} label="טלפון" value={soldier.phone || '—'} ltr />
          {showRating && ratingAvg !== null && ratingCount >= 3 && (
            <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
              <span className="text-xs font-semibold text-amber-900">דירוג חונך</span>
              <span className="text-sm font-bold text-amber-900">
                {ratingAvg.toFixed(1)} ★ <span className="text-[11px] font-normal">({ratingCount} משובים)</span>
              </span>
            </div>
          )}

          {showEfficiency && (
            <Row
              icon={<Activity size={17} />}
              label="אימונים שביצע"
              value={String(soldier.trainingCount ?? 0)}
            />
          )}
          {commanderName && (
            <Row icon={<Shield size={17} />} label="מפקד ישיר" value={commanderName} />
          )}

          {showEfficiency && (
            <div className="mt-4 mb-2 bg-slate-50 rounded-xl p-4">
              <div className="flex items-center gap-4">
                <EfficiencyRing value={relativeEfficiency} size={62} stroke={6} />
                <div className="flex-1">
                  <p className="font-bold text-slate-900">מד יעילות</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
