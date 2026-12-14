/**
 * תרשים עמודות אופקי.
 *
 * בלי ספריית גרפים: עמודות הן אלמנטים עם רוחב באחוזים, ולכן קל לשלוט
 * בהן ב-RTL, הן נגישות, והן מתאימות בדיוק לעיצוב המערכת.
 */
export interface BarItem {
  label: string
  value: number
  tone?: 'green' | 'blue' | 'amber' | 'red' | 'slate' | 'purple' | 'teal' | 'pink' | 'indigo'
}

const TONES: Record<NonNullable<BarItem['tone']>, string> = {
  green: 'bg-green-700',
  blue: 'bg-blue-600',
  amber: 'bg-amber-500',
  red: 'bg-red-600',
  slate: 'bg-slate-400',
  purple: 'bg-purple-600',
  teal: 'bg-teal-600',
  pink: 'bg-pink-600',
  indigo: 'bg-indigo-600',
}

export default function BarChart({
  items,
  unit = '',
  onSelect,
}: {
  items: BarItem[]
  unit?: string
  /** אם מועבר — כל שורה הופכת ללחיצה (למשל לפתיחת הפירוט שלה) */
  onSelect?: (item: BarItem, index: number) => void
}) {
  const max = Math.max(1, ...items.map((i) => i.value))

  return (
    <ul className="space-y-3">
      {items.map((item, index) => {
        const width = Math.round((item.value / max) * 100)
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3 mb-1">
              <span className="text-sm font-medium text-slate-700">{item.label}</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {item.value}
                {unit ? ` ${unit}` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${TONES[item.tone || 'slate']}`}
                style={{ width: `${item.value === 0 ? 0 : Math.max(4, width)}%` }}
                role="presentation"
              />
            </div>
          </>
        )
        return (
          <li key={item.label}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(item, index)}
                className="w-full text-right -mx-2 px-2 py-1.5 rounded-lg transition-colors hover:bg-slate-50 active:bg-slate-100"
              >
                {body}
              </button>
            ) : (
              body
            )}
          </li>
        )
      })}
    </ul>
  )
}
