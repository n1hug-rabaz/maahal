'use client'

import { Pencil, Trash2 } from 'lucide-react'
import EfficiencyRing from './EfficiencyRing'
import { ROLE_LABELS } from '@/lib/roles'

export interface SoldierNode {
  id: string
  user_id: string
  rank: string
  commander_id: string | null
  photo_url: string | null
  full_name: string
  personal_id: string
  phone: string | null
  role: string
  military_role: string | null
  trainingCount: number
  ratingAvg: number | null
  ratingCount: number
}

function initials(fullName: string): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].charAt(0)
  return parts[0].charAt(0) + parts[parts.length - 1].charAt(0)
}

/**
 * כרטיס חייל — ריבוע (aspect-square), לא מלבן.
 * תוכן: עיגול עם אות ראשונית · דרגה ושם מלא באותה שורה · תפקיד · מד יעילות.
 * מפקד המגמה אינו מקבל מד יעילות (אין מול מי להשוות).
 * הגדלים כווננו כך שאף פרט לא נחתך גם בריבוע הקטן (שתיים בשורה במובייל).
 */
export default function SoldierCard({
  soldier,
  efficiency,
  variant = 'soldier',
  canManage = true,
  showEfficiency = true,
  showRating = false,
  onOpen,
  onEdit,
  onDelete,
}: {
  soldier: SoldierNode
  efficiency: number
  variant?: 'commander' | 'officer' | 'soldier'
  /** false = אין הרשאה לפעול על החייל הזה — כפתורי עריכה ומחיקה לא יוצגו */
  canManage?: boolean
  /** false = אין הרשאה לראות מדדי יעילות של החייל הזה (למשל חייל שרואה את הסגל) */
  showEfficiency?: boolean
  showRating?: boolean
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const ring =
    variant === 'commander'
      ? 'ring-2 ring-amber-400/70'
      : variant === 'officer'
        ? 'ring-2 ring-slate-300'
        : 'ring-1 ring-slate-200'

  const circle =
    variant === 'commander'
      ? 'bg-amber-100 text-amber-800'
      : variant === 'officer'
        ? 'bg-[#1E293B] text-white'
        : 'bg-slate-100 text-slate-700'

  const iconBtn =
    'p-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors'

  return (
    <div
      className={`relative bg-white rounded-2xl shadow-sm border border-slate-200 ${ring} hover:shadow-md transition-shadow aspect-square flex flex-col overflow-hidden`}
    >
      {/* דירוג — רק למי שרואה יעילות. הסתרה ≠ אבטחה, אבל הנתון לא נטען עבורם */}
      {showRating && soldier.ratingAvg !== null && soldier.ratingCount >= 3 && (
        <span className="absolute top-1 right-1 z-10 inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
          {soldier.ratingAvg.toFixed(1)} ★
        </span>
      )}

      {/* פעולות — לא מפעילות את פתיחת הכרטיס. אין הרשאה = אין כפתור בכלל. */}
      {canManage && (
        <div className="absolute top-1 left-1 flex items-center gap-0.5 z-10">
          <button
            type="button"
            className={`${iconBtn} min-h-[44px] min-w-[44px] -m-2 flex items-center justify-center`}
            title="עריכה"
            aria-label="עריכה"
            onClick={(e) => {
              e.stopPropagation()
              onEdit()
            }}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="min-h-[44px] min-w-[44px] -m-2 flex items-center justify-center rounded-md text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors"
            title="מחיקה"
            aria-label="מחיקה"
            onClick={(e) => {
              e.stopPropagation()
              onDelete()
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onOpen}
        className="flex-1 flex flex-col items-center justify-center gap-0.5 px-2 pt-3 pb-1 min-h-0 text-center"
      >
        <div
          className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${circle}`}
        >
          {initials(soldier.full_name)}
        </div>

        {/* דרגה ושם מלא — באותה שורה */}
        <p className="text-[11px] leading-tight text-slate-900 break-words">
          <span className="text-slate-600">{soldier.rank}</span>{' '}
          <span className="font-bold">{soldier.full_name}</span>
        </p>

        <p className="text-[10px] text-slate-600 leading-tight">
          {(soldier as { military_role?: string }).military_role || '—'}
        </p>
      </button>

      {showEfficiency && (
        <div className="shrink-0 pb-1 flex items-center justify-center gap-1">
          <EfficiencyRing value={efficiency} size={28} stroke={3.5} />
          <span className="text-[9px] text-slate-600 leading-tight">יעילות</span>
        </div>
      )}
    </div>
  )
}
