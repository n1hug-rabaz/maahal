/**
 * תרשים עוגה (טבעת) — מתאים להרכב של שלם.
 *
 * SVG טהור, בלי ספריית גרפים: קל, נגיש, ומתאים ל-RTL. במרכז מוצג
 * סה"כ, ומתחת מקרא עם ערך לכל קטגוריה — כדי שלא צריך לנחש גוונים.
 */
export interface DonutSlice {
  label: string
  value: number
  color: string // צבע hex, למשל '#16a34a'
}

export default function DonutChart({
  slices,
  centerLabel,
  centerValue,
}: {
  slices: DonutSlice[]
  centerLabel?: string
  centerValue?: string | number
}) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  const R = 42
  const C = 2 * Math.PI * R
  let offset = 0

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0">
        <svg viewBox="0 0 100 100" className="w-40 h-40 -rotate-90" role="img" aria-label="התפלגות">
          <circle cx="50" cy="50" r={R} fill="none" stroke="#e2e8f0" strokeWidth="14" />
          {total > 0 &&
            slices.map((s) => {
              if (s.value === 0) return null
              const len = (s.value / total) * C
              const el = (
                <circle
                  key={s.label}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="14"
                  strokeDasharray={`${len} ${C - len}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              )
              offset += len
              return el
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-slate-900 tabular-nums">
            {centerValue ?? total}
          </span>
          {centerLabel && <span className="text-[11px] text-slate-600">{centerLabel}</span>}
        </div>
      </div>

      <ul className="flex-1 w-full space-y-2">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2 text-sm">
            <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
            <span className="flex-1 text-slate-700">{s.label}</span>
            <span className="font-bold text-slate-900 tabular-nums">{s.value}</span>
            <span className="text-xs text-slate-600 tabular-nums w-10 text-left">
              {total ? Math.round((s.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
