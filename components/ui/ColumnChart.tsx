/**
 * תרשים עמודות אנכי — מתאים לסדרה לאורך זמן (למשל 12 חודשים).
 * בלי ספריית גרפים: גובה כל עמודה באחוזים מתוך המקסימום.
 */
export default function ColumnChart({
  items,
}: {
  items: { label: string; value: number; color?: string }[]
}) {
  const max = Math.max(1, ...items.map((i) => i.value))

  return (
    <div className="flex items-end justify-between gap-1.5 h-40" role="img" aria-label="אימונים לפי חודש">
      {items.map((item) => {
        const height = Math.round((item.value / max) * 100)
        return (
          <div key={item.label} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
            <span className="text-[10px] font-bold text-slate-600 tabular-nums">
              {item.value > 0 ? item.value : ''}
            </span>
            <div
              className="w-full rounded-t-md bg-blue-600/90"
              style={{
                height: `${item.value === 0 ? 2 : Math.max(6, height)}%`,
                ...(item.color ? { backgroundColor: item.color } : {}),
              }}
              title={`${item.label}: ${item.value}`}
            />
            <span className="text-[10px] text-slate-600 truncate w-full text-center">{item.label}</span>
          </div>
        )
      })}
    </div>
  )
}
