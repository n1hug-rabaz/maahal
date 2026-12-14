import { todayLocalISO } from '@/lib/formatDate'

/**
 * כללי התצוגה של בקשות אימון במסך הבית ובמסך המלא.
 * מקום אחד, כדי שכל המסכים יראו את אותו סדר ואותם סינונים.
 */

/** שעת אימון בטופס */
export interface TrainingTime {
  date: string
  startTime?: string
  endTime?: string
}

/** תוכן הבקשה כפי שנשמר ב-request_data */
export interface TrainingRequestData {
  trainingIds?: number[]
  times?: TrainingTime[]
  locationType?: string
  locationOther?: string
  unitCode?: string
  commanderName?: string
  commanderRole?: string
  phone?: string
  contactPerson?: { name?: string; phone?: string }
  forceSize?: { commandersCustom?: number | string; soldiersCustom?: number | string }
  zone?: string
  editReason?: string
}

/** בקשת אימון כפי שהיא נשמרת במסד */
export interface TrainingRequestRow {
  id: string
  status?: string
  created_at?: string
  request_data?: TrainingRequestData | null
  rejection_reason?: string | null
  cancellation_reason?: string | null
  decided_at?: string | null
  [key: string]: unknown
}

/** תאריך האימון כפי שנשמר בטופס — YYYY-MM-DD */
export function requestDate(r: Pick<TrainingRequestRow, 'request_data'>): string {
  return r?.request_data?.times?.[0]?.date || ''
}

const STATUS_ORDER: Record<string, number> = {
  pending: 0,
  approved: 1,
  rejected: 2,
  cancelled: 2,
  draft: 3,
}

/** קטגוריית התצוגה של בקשה. כל בקשה נכנסת בדיוק לאחת מהשלוש. */
export type RequestCategory = 'open' | 'upcoming' | 'past' | 'closed'

export const CATEGORY_LABELS: Record<RequestCategory | 'all', string> = {
  all: 'הכל',
  open: 'ממתינים',
  upcoming: 'קרובים',
  past: 'נסגרו',
  closed: 'בוטלו',
}

/**
 * לאיזו קטגוריה הבקשה שייכת.
 * - קרובים: בקשה פתוחה שתאריכה היום או בעתיד
 * - נסגרו: בקשה שתאריכה עבר (האימון התקיים)
 * - בוטלו: נדחתה או בוטלה
 */
export function requestCategory(r: TrainingRequestRow): RequestCategory {
  const status = r.status ?? ''
  if (status === 'rejected' || status === 'cancelled') return 'closed'
  // אימון שהסתיים שייך ל"נסגרו" גם אם התאריך שלו עוד לפנינו בלוח
  if (r.completed_at || r.closed_at) return 'past'
  // בקשה שטרם אושרה — פתוחה, גם אם תאריך האימון שלה עתידי
  if (status === 'pending' || status === 'draft') return 'open'
  const d = requestDate(r)
  if (!d) return 'upcoming'
  return d >= todayLocalISO() ? 'upcoming' : 'past'
}

/**
 * סדר התצוגה ברשימה:
 * ממתינים קודם — וביניהם האימון הקרוב ביותר למעלה, כי הוא זה שדורש החלטה
 * עכשיו; אחריהם אימונים קרובים לפי תאריך, אחר כך מה שעבר, ובתחתית מה שנדחה.
 */
export function sortRequestsForList(rows: TrainingRequestRow[]): TrainingRequestRow[] {
  const rank: Record<RequestCategory, number> = { open: 0, upcoming: 1, past: 2, closed: 3 }
  return [...rows].sort((a, b) => {
    const ca = requestCategory(a)
    const cb = requestCategory(b)
    if (ca !== cb) return rank[ca] - rank[cb]

    const da = requestDate(a)
    const db = requestDate(b)
    if (ca === 'open') {
      // ממתינים: קודם כל מי שהאימון שלו קרוב — התאריך הוא הקובע,
      // ולא מועד פתיחת הבקשה. בלי תאריך — לפי סדר הפתיחה.
      if (da && db && da !== db) return da.localeCompare(db)
      if (da && !db) return -1
      if (!da && db) return 1
      return (b.created_at || '').localeCompare(a.created_at || '')
    }
    if (ca === 'upcoming') return da.localeCompare(db)
    if (ca === 'past' || ca === 'closed') {
      // "נסגרו": מה שממתין למשוב קודם — הוא דורש פעולה
      const awaitingA = a.completed_at && !a.closed_at ? 0 : 1
      const awaitingB = b.completed_at && !b.closed_at ? 0 : 1
      if (awaitingA !== awaitingB) return awaitingA - awaitingB
    }
    if (ca === 'past') return db.localeCompare(da)
    return (b.created_at || '').localeCompare(a.created_at || '')
  })
}
