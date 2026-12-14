/**
 * חישובי דוחות האימונים.
 *
 * כל החישוב במקום אחד, כדי שהמסך רק יציג — וכך אפשר לבדוק את המספרים
 * בלי דפדפן. הכל לפי התאריך של האימון עצמו, לא לפי תאריך היצירה.
 */

import { todayLocalISO } from '@/lib/formatDate'
import type { TrainingRequestRow } from '@/lib/trainingRequests'

export type Period = 'month' | 'quarter' | 'year' | 'all'

/** הסדר קובע את סדר הכרטיסיות במסך: הכל → חודש → רבעון → שנה */
export const PERIOD_LABELS: Record<Period, string> = {
  all: 'הכל',
  month: 'חודש',
  quarter: 'רבעון',
  year: 'שנה',
}

export type Bucket = 'done' | 'planned' | 'pending' | 'rejected' | 'cancelled'

/** תאריך האימון, או null אם אין */
function trainingDate(r: TrainingRequestRow): string | null {
  return r.request_data?.times?.[0]?.date || null
}

/**
 * לאיזו תוצאה האימון נכנס.
 * הושלמו ומתוכננים נגזרים מהתאריך: אימון מאושר שתאריכו עבר — הושלם.
 */
export function bucketOf(r: TrainingRequestRow): Bucket {
  const status = r.status ?? ''
  if (status === 'rejected') return 'rejected'
  if (status === 'cancelled') return 'cancelled'
  if (status === 'pending') return 'pending'

  const d = trainingDate(r)
  if (!d) return 'planned'
  return d < todayLocalISO() ? 'done' : 'planned'
}

/** האם התאריך של האימון נופל בתקופה המבוקשת */
export function inPeriod(r: TrainingRequestRow, period: Period): boolean {
  if (period === 'all') return true
  const d = trainingDate(r)
  if (!d) return false

  const today = todayLocalISO()
  const [ty, tm] = today.split('-').map(Number)
  const [y, m] = d.split('-').map(Number)
  if (!y || !m) return false

  if (period === 'year') return y === ty
  if (period === 'month') return y === ty && m === tm
  // רבעון: אותו רבעון של השנה הנוכחית
  return y === ty && Math.floor((m - 1) / 3) === Math.floor((tm - 1) / 3)
}

/** ספירה לכל תוצאה, בתקופה מבוקשת */
export function countByBucket(rows: TrainingRequestRow[], period: Period): Record<Bucket, number> {
  const out: Record<Bucket, number> = { done: 0, planned: 0, pending: 0, rejected: 0, cancelled: 0 }
  for (const r of rows) {
    if (!inPeriod(r, period)) continue
    out[bucketOf(r)] += 1
  }
  return out
}

/**
 * סדרה חודשית ל-12 החודשים האחרונים, מהחודש הנוכחי אחורה.
 * משמשת לתרשים העמודות שמראה את המגמה לאורך זמן.
 */
export function monthlySeries(
  rows: TrainingRequestRow[],
  months = 12,
): { label: string; value: number }[] {
  const now = new Date()
  const buckets: { key: string; label: string; value: number }[] = []

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    buckets.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: new Intl.DateTimeFormat('he-IL', { month: 'short' }).format(d),
      value: 0,
    })
  }

  const index = new Map(buckets.map((b) => [b.key, b]))
  for (const r of rows) {
    const d = trainingDate(r)
    if (!d) continue
    const bucket = index.get(d.slice(0, 7))
    if (bucket) bucket.value += 1
  }

  return buckets.map(({ label, value }) => ({ label, value }))
}

/** אחוז ההשלמה מתוך האימונים שאושרו (הושלמו + מתוכננים) */
export function completionRate(counts: Record<Bucket, number>): number {
  const approved = counts.done + counts.planned
  if (approved === 0) return 0
  return Math.round((counts.done / approved) * 100)
}


/** התפלגות סיבות דחייה וביטול, בנפרד. הסיבה היא טקסט חופשי. */
export function reasonBreakdown(
  rows: TrainingRequestRow[],
  period: Period,
  kind: 'rejected' | 'cancelled',
): { label: string; value: number }[] {
  const counter = new Map<string, number>()
  for (const r of rows) {
    if ((r.status ?? '') !== kind) continue
    if (!inPeriod(r, period)) continue
    const raw = (kind === 'rejected' ? r.rejection_reason : r.cancellation_reason) || ''
    const label = raw.trim() || 'לא צוינה סיבה'
    counter.set(label, (counter.get(label) || 0) + 1)
  }
  return Array.from(counter, ([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)
}

/**
 * זמני תגובה: מהגשת הבקשה ועד ההחלטה.
 * מחזיר חציון וממוצע בימים, ומספר בקשות שממתינות מעל 48 שעות.
 */
export function responseStats(
  rows: TrainingRequestRow[],
  period: Period,
): { medianDays: number; avgDays: number; slowPending: number; decided: number } {
  const days: number[] = []
  let slowPending = 0
  const now = Date.now()

  for (const r of rows) {
    if (!inPeriod(r, period)) continue
    const created = r.created_at ? Date.parse(r.created_at) : NaN

    if ((r.status ?? '') === 'pending') {
      if (!Number.isNaN(created) && now - created > 48 * 3600 * 1000) slowPending += 1
      continue
    }
    const decided = r.decided_at ? Date.parse(r.decided_at) : NaN
    if (Number.isNaN(created) || Number.isNaN(decided)) continue
    days.push((decided - created) / (24 * 3600 * 1000))
  }

  if (days.length === 0) return { medianDays: 0, avgDays: 0, slowPending, decided: 0 }
  const sorted = [...days].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length

  return {
    medianDays: Math.round(median * 10) / 10,
    avgDays: Math.round(avg * 10) / 10,
    slowPending,
    decided: sorted.length,
  }
}

/** פילוח הבקשות לפי סימול יחידה. */
export function unitBreakdown(
  rows: TrainingRequestRow[],
  period: Period,
): { label: string; value: number }[] {
  const counter = new Map<string, number>()
  for (const r of rows) {
    if (!inPeriod(r, period)) continue
    const label = (r.request_data?.unitCode || 'לא צוין').trim()
    counter.set(label, (counter.get(label) || 0) + 1)
  }
  return Array.from(counter, ([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10)
}


/** שמות הגזרות כפי שמופיעים בטופס */
export const ZONE_LABELS: Record<string, string> = {
  north: 'צפון',
  center: 'מרכז',
  south: 'דרום',
  home: 'העורף',
}

/** פילוח האימונים לפי גזרה */
export function zoneBreakdown(
  rows: TrainingRequestRow[],
  period: Period,
): { key: string; label: string; value: number }[] {
  const counter = new Map<string, number>()
  for (const r of rows) {
    if (!inPeriod(r, period)) continue
    const zone = (r.request_data?.zone || '').trim() || 'unknown'
    counter.set(zone, (counter.get(zone) || 0) + 1)
  }
  return Array.from(counter, ([key, value]) => ({
    key,
    label: ZONE_LABELS[key] || (key === 'unknown' ? 'לא צוין' : key),
    value,
  })).sort((a, b) => b.value - a.value)
}

/**
 * התפלגות זמני התגובה בדקות/ימים — מה שמראה באמת איך המגמה מגיבה.
 * חציון וממוצע לבדם מסתירים את התמונה: בקשה שנסגרת ביום וביקשה שלוקחת
 * שבוע נראות אותו דבר.
 */
export function responseHistogram(
  rows: TrainingRequestRow[],
  period: Period,
): { label: string; value: number }[] {
  const buckets = [
    { label: 'פחות מיום', min: -1, max: 1, value: 0 },
    { label: '1–2 ימים', min: 1, max: 2, value: 0 },
    { label: '3–7 ימים', min: 2, max: 7, value: 0 },
    { label: 'מעל שבוע', min: 7, max: Infinity, value: 0 },
  ]

  for (const r of rows) {
    if (!inPeriod(r, period)) continue
    if ((r.status ?? '') === 'pending') continue
    const created = r.created_at ? Date.parse(r.created_at) : NaN
    const decided = r.decided_at ? Date.parse(r.decided_at) : NaN
    if (Number.isNaN(created) || Number.isNaN(decided)) continue
    const days = (decided - created) / (24 * 3600 * 1000)
    const bucket = buckets.find((b) => days >= b.min && days < b.max) || buckets[buckets.length - 1]
    bucket.value += 1
  }

  return buckets.map(({ label, value }) => ({ label, value }))
}

/** הבקשות שנדחו או בוטלו בתקופה — לפירוט underneath התרשים */
export function closedRequests(
  rows: TrainingRequestRow[],
  period: Period,
): TrainingRequestRow[] {
  return rows
    .filter((r) => (r.status ?? '') === 'rejected' || (r.status ?? '') === 'cancelled')
    .filter((r) => inPeriod(r, period))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
}


/**
 * זמן קריא לאדם — דקות, שעות או ימים.
 * "2.3 ימים" לא אומר כלום; "55 שעות" או "2 ימים ו-7 שעות" אומר.
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 דקות'
  const minutes = Math.round(ms / 60000)
  if (minutes < 60) return `${minutes} דקות`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const restMin = minutes % 60
    return restMin > 0 ? `${hours} שעות ו-${restMin} דקות` : `${hours} שעות`
  }
  const days = Math.floor(hours / 24)
  const restHours = hours % 24
  return restHours > 0 ? `${days} ימים ו-${restHours} שעות` : `${days} ימים`
}

/** זמן מענה ממוצע במילישניות — לחישוב תצוגה */
export function averageResponseMs(rows: TrainingRequestRow[], period: Period): number {
  let total = 0
  let count = 0
  for (const r of rows) {
    if (!inPeriod(r, period)) continue
    if ((r.status ?? '') === 'pending') continue
    const created = r.created_at ? Date.parse(r.created_at) : NaN
    const decided = r.decided_at ? Date.parse(r.decided_at) : NaN
    if (Number.isNaN(created) || Number.isNaN(decided)) continue
    total += decided - created
    count += 1
  }
  return count === 0 ? 0 : total / count
}
