'use client'

import Link from 'next/link'
import { BellRing, ChevronLeft } from 'lucide-react'
import { formatDateDMY } from '@/lib/formatDate'
import { trainingHref } from '@/lib/trainingLinks'

export const STALE_HOURS = 24

interface StaleRequest {
  id: string
  user_id?: string | null
  status?: string | null
  created_at?: string | null
  submitted_at?: string | null
  request_data?: {
    unitCode?: string
    times?: { date?: string }[]
  } | null
}

/**
 * בקשות שממתינות לאישור מעל 24 שעות — אותן בקשות שתזכורת הבוקר (10:00)
 * מתריעה עליהן. מוצגות בדאשבורד של מפקד המגמה ומגמת הרבנות, כי שם נמצא
 * מי שאמור לפעול.
 */
export default function UrgentReminders({
  requests,
  names,
}: {
  requests: StaleRequest[]
  names?: Map<string, string>
}) {
  const now = Date.now()
  const stale = requests
    .filter((r) => {
      if (r.status !== 'pending') return false
      const at = r.submitted_at || r.created_at
      if (!at) return false
      return now - new Date(at).getTime() >= STALE_HOURS * 3_600_000
    })
    .map((r) => {
      const at = new Date((r.submitted_at || r.created_at) as string).getTime()
      const hours = Math.floor((now - at) / 3_600_000)
      return {
        id: r.id,
        days: Math.floor(hours / 24),
        hours,
        unitCode: r.request_data?.unitCode || '—',
        date: r.request_data?.times?.[0]?.date || null,
        requester: (r.user_id && names?.get(r.user_id)) || null,
      }
    })
    .sort((a, b) => b.hours - a.hours)

  if (stale.length === 0) return null

  const shown = stale.slice(0, 5)
  const rest = stale.length - shown.length

  return (
    <section className="rounded-2xl border-2 border-rose-300 bg-rose-50/70 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
        <h2 className="text-sm font-bold text-rose-900 flex items-center gap-2">
          <BellRing className="h-4 w-4 text-rose-600" />
          תזכורות דחופות
        </h2>
        <span className="min-w-[24px] h-6 px-2 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center">
          {stale.length}
        </span>
      </div>
      <p className="px-4 text-[11px] text-rose-800/80 mb-2">
        בקשות אימון שממתינות לאישור מעל 24 שעות
      </p>

      <ul className="divide-y divide-rose-200/70 border-t border-rose-200/70">
        {shown.map((s) => {
          const urgent = s.days >= 3
          return (
            <li key={s.id}>
              <Link
                href={trainingHref(s.id)}
                prefetch={false}
                className="flex items-center gap-3 px-4 py-2.5 hover:bg-rose-100/60 transition-colors"
              >
                <span
                  className={`shrink-0 w-11 text-center rounded-lg py-1 text-[10px] font-bold leading-tight ${
                    urgent ? 'bg-red-100 text-red-700' : 'bg-amber-200 text-rose-900'
                  }`}
                >
                  {s.days === 0 ? '24ש׳' : `${s.days} ימים`}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-900 truncate">
                    {s.unitCode}
                    {s.date && (
                      <>
                        {' · '}
                        <span dir="ltr" className="inline-block font-semibold">
                          {formatDateDMY(s.date)}
                        </span>
                      </>
                    )}
                  </span>
                  {s.requester && (
                    <span className="block text-[11px] text-slate-600 truncate">
                      הוזמן ע״י {s.requester}
                    </span>
                  )}
                </span>

                <ChevronLeft className="h-4 w-4 text-rose-600 shrink-0" />
              </Link>
            </li>
          )
        })}
      </ul>

      {rest > 0 && (
        <Link
          href="/my-trainings"
          className="flex items-center px-4 py-2 min-h-[44px] text-[11px] font-bold text-rose-900 bg-rose-100/70 hover:bg-rose-100"
        >
          ועוד {rest} בקשות ממתינות
        </Link>
      )}
    </section>
  )
}
