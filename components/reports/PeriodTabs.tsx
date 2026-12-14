'use client'

import { PERIOD_LABELS, type Period } from '@/lib/reports'

/** בחירת תקופה — משותפת לכל דוחות האימון. */
export default function PeriodTabs({
  value,
  onChange,
}: {
  value: Period
  onChange: (p: Period) => void
}) {
  return (
    <div className="grid grid-cols-4 gap-2 mb-5" role="tablist" aria-label="בחירת תקופה">
      {(Object.keys(PERIOD_LABELS) as Period[]).map((key) => {
        const active = value === key
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(key)}
            className={`min-h-[44px] rounded-xl border px-2 text-sm font-bold transition-colors ${
              active
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {PERIOD_LABELS[key]}
          </button>
        )
      })}
    </div>
  )
}
