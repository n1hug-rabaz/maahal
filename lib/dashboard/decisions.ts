/**
 * תור ההחלטות — טיפוסים ומיפוי, בלי תלות בדפדפן.
 *
 * למה זה כאן ולא ברכיב: הדף `/decisions` הוא רכיב שרת שצריך להריץ את
 * המיפוי לפני שהוא שולח את העמוד. כשהפונקציה ישבה ברכיב `'use client'`,
 * ייבוא שלה לשרת נראה תקין בקומפילציה אבל קרס בזמן ריצה (השרת מקבל
 * הפניה לרכיב לקוח ולא את הפונקציה). קובץ ניטרלי פותר את זה פעם אחת.
 */

export interface TrainingDecision {
  kind: 'training'
  id: string
  created_at: string
  hours: number
  requester: string
  zone: string
  unitCode: string
}

export interface ResetDecision {
  kind: 'reset'
  id: string
  created_at: string
  hours: number
  code: string
  note: string | null
}

export type Decision = TrainingDecision | ResetDecision

export interface DecisionsInitial {
  trainings: TrainingDecision[]
  resets: ResetDecision[]
}

export const STUCK_HOURS = 48

const ZONE_HE: Record<string, string> = { south: 'דרום', north: 'צפון', center: 'מרכז', home: 'העורף' }

/** שעות מאז מועד נתון — לחישוב "כמה זמן זה ממתין" */
export const hoursSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)

/** הפיכת השורות הגולמיות לפריטי החלטה — מקום אחד לכל מסלולי הטעינה. */
export function buildDecisions(
  requests: { id: string; user_id: string; created_at: string; request_data: Record<string, unknown> | null }[],
  resets: { id: string; created_at: string; personal_code: string; note: string | null }[],
  users: { id: string; full_name: string | null }[],
): DecisionsInitial {
  const names = new Map(users.map((x) => [x.id, x.full_name || '—']))
  return {
    trainings: requests.map((x) => ({
      kind: 'training' as const,
      id: x.id,
      created_at: x.created_at,
      hours: hoursSince(x.created_at),
      requester: names.get(x.user_id) || '—',
      zone: ZONE_HE[String(x.request_data?.zone || '')] || '—',
      unitCode: String(x.request_data?.unitCode || ''),
    })),
    resets: resets.map((x) => ({
      kind: 'reset' as const,
      id: x.id,
      created_at: x.created_at,
      hours: hoursSince(x.created_at),
      code: x.personal_code,
      note: x.note,
    })),
  }
}

/** תאריך ושעה בפורמט מקומי קצר: dd/mm hh:mm */
export function dtIL(iso: string): string {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${dd}/${mm} ${hh}:${mi}`
}
