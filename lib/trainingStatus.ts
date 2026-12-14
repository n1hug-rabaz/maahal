/**
 * סטטוס לתצוגה.
 *
 * בקשה מאושרת שהאימון שלה כבר הסתיים אינה "מאושרת" מבחינת המשתמש —
 * היא נסגרה. הסטטוס במסד נשאר approved (כי ההחלטה הייתה אישור), אבל
 * מה שמוצג הוא מה שקרה בפועל.
 *
 * מקור אחד לכל המערכת: כרטיס, סיכום, ודוחות.
 */
export function displayStatus(request: {
  status?: string | null
  completed_at?: string | null
  closed_at?: string | null
}): string {
  const status = request.status || 'pending'
  if (status === 'approved' && (request.completed_at || request.closed_at)) return 'closed'
  return status
}

export const STATUS_LABELS: Record<string, string> = {
  pending: 'בהמתנה',
  approved: 'אושר',
  closed: 'נסגר',
  rejected: 'נדחה',
  cancelled: 'בוטל',
  draft: 'טיוטה',
}

/**
 * אימון שהסתיים אבל המשוב שלו טרם מולא.
 * התג הראשי נשאר "נסגר" — זה תג משני מתחתיו.
 */
export function needsFeedback(request: {
  status?: string | null
  completed_at?: string | null
  closed_at?: string | null
}): boolean {
  return request.status === 'approved' && Boolean(request.completed_at) && !request.closed_at
}
