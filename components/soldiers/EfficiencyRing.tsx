'use client'

/**
 * טבעת מד יעילות (0–100). הערך מחושב מהנתונים, לא מוזן ידנית.
 */
export default function EfficiencyRing({
  value,
  size = 44,
  stroke = 4,
  showLabel = true,
}: {
  value: number
  size?: number
  stroke?: number
  showLabel?: boolean
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value || 0)))
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (clamped / 100) * circumference

  // צבע לפי טווח — אדום / ענבר / ירוק
  const color = clamped >= 70 ? '#16a34a' : clamped >= 35 ? '#d97706' : '#dc2626'

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`מד יעילות ${clamped} אחוז`}
      title={`מד יעילות: ${clamped}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      {showLabel && (
        <span
          className="absolute font-bold"
          style={{ fontSize: size * 0.3, color }}
        >
          {clamped}
        </span>
      )}
    </div>
  )
}
