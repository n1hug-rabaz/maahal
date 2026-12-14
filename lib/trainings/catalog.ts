// מקור אמת יחיד לשמות האימונים — נגזר מקטלוג האימונים עצמו.
//
// כאן ישב עותק ידני של השמות, והוא נשאר עם 'תמונות מאימונים' גם אחרי
// שהקטלוג שונה ל'תרגיל מעשי (ללא שיעורים)'. התוצאה: מסך הסיכום הציג
// אימון שאינו קיים בקטלוג. עכשיו אין עותק שני שיכול לסטות.

import { TRAININGS } from '@/components/trainings/data'

export const TRAINING_TITLES: Record<number, string> = Object.fromEntries(
  TRAININGS.map((t) => [t.id, t.title]),
)

export function getTrainingName(id: number | string): string {
  const n = typeof id === 'string' ? Number(id) : id
  return TRAINING_TITLES[n] || `אימון #${id}`
}

export function getTrainingNames(ids: (number | string)[] | null | undefined): string {
  if (!ids || ids.length === 0) return ''
  return ids.map((id) => getTrainingName(id)).join(' • ')
}
