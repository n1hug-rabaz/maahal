'use client'

import { createClient } from '@/lib/supabase/client'

export interface AppNotification {
  id: string
  type: string
  request_id: string | null
  title: string
  body: string | null
  data: { trainingIds?: number[]; date?: string; reason?: string; names?: string } | null
  read_at: string | null
  created_at: string
}

/**
 * מראה לפי סוג ההתראה — צבע ואייקון.
 * מקום אחד, כדי שכל המסכים יציגו אותו דבר.
 */
export const NOTIFICATION_STYLES: Record<string, { label: string; tone: string; accent: string }> = {
  // מילויים בהירים עם מסגרת — באותו סגנון כמו תג התפקיד בהדר
  training_approved: { label: 'אושר', tone: 'bg-green-50 text-green-700 border border-green-200', accent: 'border-r-green-400' },
  training_cancelled: { label: 'בוטל', tone: 'bg-red-50 text-red-700 border border-red-200', accent: 'border-r-red-400' },
  training_rejected: { label: 'נדחה', tone: 'bg-rose-50 text-rose-700 border border-rose-200', accent: 'border-r-rose-300' },
  training_updated: { label: 'עודכן', tone: 'bg-orange-50 text-orange-700 border border-orange-200', accent: 'border-r-orange-300' },
  training_assigned: { label: 'שיבוץ', tone: 'bg-sky-50 text-sky-700 border border-sky-200', accent: 'border-r-sky-300' },
  training_lead_assigned: { label: 'חונך מוביל', tone: 'bg-sky-100 text-sky-800 border border-sky-300', accent: 'border-r-sky-400' },
  training_unassigned: { label: 'הוסרת', tone: 'bg-slate-100 text-slate-600 border border-slate-200', accent: 'border-r-slate-300' },
  training_created: { label: 'בקשה חדשה', tone: 'bg-yellow-50 text-yellow-700 border border-yellow-200', accent: 'border-r-yellow-300' },
  request_stale: { label: 'ממתין לאישור', tone: 'bg-yellow-100 text-yellow-800 border border-yellow-300', accent: 'border-r-yellow-400' },
  training_reminder: { label: 'תזכורת', tone: 'bg-amber-50 text-amber-700 border border-amber-200', accent: 'border-r-amber-300' },
  signup_request: { label: 'הצטרפות', tone: 'bg-indigo-50 text-indigo-700 border border-indigo-200', accent: 'border-r-indigo-400' },
  signup_approved: { label: 'ברוך הבא', tone: 'bg-green-50 text-green-700 border border-green-200', accent: 'border-r-green-400' },
  password_reset: { label: 'איפוס סיסמה', tone: 'bg-violet-50 text-violet-700 border border-violet-200', accent: 'border-r-violet-400' },
  training_completed: { label: 'הסתיים', tone: 'bg-blue-50 text-blue-700 border border-blue-200', accent: 'border-r-blue-400' },
  feedback_received: { label: 'משוב', tone: 'bg-violet-50 text-violet-700 border border-violet-200', accent: 'border-r-violet-400' },
  test: { label: 'בדיקה', tone: 'bg-slate-100 text-slate-700 border border-slate-300', accent: 'border-r-slate-400' },
}

/** צבע ההדגשה של סוג ההתראה, כברירת מחדל אפור */
export function notificationAccent(type: string): string {
  return NOTIFICATION_STYLES[type]?.accent || 'border-r-slate-300'
}

export async function fetchNotifications(limit = 50): Promise<AppNotification[]> {
  const supabase = createClient()
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data as AppNotification[]) || []
}

export async function fetchUnreadCount(): Promise<number> {
  const supabase = createClient()
  const { data } = await supabase.rpc('unread_notifications_count')
  return typeof data === 'number' ? data : 0
}

export async function markNotificationRead(id: string): Promise<void> {
  const supabase = createClient()
  await supabase.rpc('mark_notification_read', { p_id: id })
}

/** סימון כל ההתראות של אימון מסוים כנקראו */
export async function markNotificationsReadForRequest(requestId: string): Promise<void> {
  const supabase = createClient()
  await supabase.rpc('mark_notifications_read_for_request', { p_request_id: requestId })
}

export async function markAllNotificationsRead(): Promise<void> {
  const supabase = createClient()
  await supabase.rpc('mark_all_notifications_read')
}

/** מתי ההתראה נוצרה — זמן קצר בעברית */
export function notificationTime(iso: string): string {
  const then = new Date(iso).getTime()
  const diff = Date.now() - then
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'עכשיו'
  if (min < 60) return `לפני ${min} דק׳`
  const hours = Math.floor(min / 60)
  if (hours < 24) return `לפני ${hours} שע׳`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'אתמול'
  return `לפני ${days} ימים`
}


/**
 * היעד של כל התראה — כל סוג הולך למקום שבו מטפלים בו.
 * לפני זה כל התראה נשלחה לתיבת הדואר או לאימונים, גם כשלא היה להן
 * קשר לאימון בכלל (למשל בקשת איפוס סיסמה).
 */
export function notificationHref(n: {
  id?: string
  type: string
  request_id: string | null
  data?: Record<string, unknown> | null
}): string {
  switch (n.type) {
    // התראת בדיקה אינה קשורה לאימון — היא נפתחת בתיבת ההתראות, על ההתראה עצמה
    case 'test':
      return n.id ? `/notifications?focus=${n.id}` : '/notifications'
    case 'training_completed':
      return n.request_id ? `/feedback/${n.request_id}` : '/my-trainings'
    case 'feedback_received':
      return n.request_id ? `/reports/feedback?focus=${n.request_id}` : '/reports/feedback'
    case 'signup_request': {
      const sid = typeof n.data?.signup_id === 'string' ? n.data.signup_id : null
      // אישור הרשאות מאוחד תחת ניהול משתמשים
      return sid ? `/users?focus=${sid}` : '/users'
    }
    case 'signup_approved':
      return '/dashboard'
    case 'password_reset': {
      const rid = typeof n.data?.request_id === 'string' ? n.data.request_id : null
      return rid ? `/password-requests?focus=${rid}` : '/password-requests'
    }
    case 'training_created':
    case 'request_stale':
    case 'training_approved':
    case 'training_rejected':
    case 'training_cancelled':
    case 'training_updated':
      return n.request_id ? `/my-trainings?focus=${n.request_id}` : '/my-trainings'
    case 'training_assigned':
    case 'training_lead_assigned':
    case 'training_unassigned':
    case 'training_reminder':
      return n.request_id ? `/my-trainings?focus=${n.request_id}` : '/my-trainings'
    default:
      return n.request_id ? `/my-trainings?focus=${n.request_id}` : '/my-trainings'
  }
}
