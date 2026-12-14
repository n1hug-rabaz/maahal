'use client'

import { getGreetingFull, formatDateHebrew } from '@/lib/sunTimes'

/**
 * בלוק הברכה במסך הבית — לא בתוך קוביה.
 * הברכה לפי שעות שמש אמיתיות (suncalc), מחושבת בצד הלקוח בזמן הרינדור.
 */
export default function GreetingBlock({
  greeting,
  fullName,
  militaryRank,
  militaryRole,
}: {
  greeting?: string
  fullName?: string
  militaryRank?: string | null
  militaryRole?: string | null
}) {
  const greetingText = greeting ?? getGreetingFull()
  const dateLabel = formatDateHebrew()

  return (
    <div className="mb-6">
      <p className="text-2xl font-semibold text-slate-800 mb-2">{greetingText}</p>
      <h2 className="text-2xl font-semibold text-black mb-1">
        {militaryRank && militaryRank !== '—' && <span>{militaryRank} </span>}
        {fullName}
      </h2>
      <div className="text-lg text-slate-600">
        {militaryRole && militaryRole !== '—' ? `${militaryRole} • ` : ''}
        {dateLabel}
      </div>
    </div>
  )
}
