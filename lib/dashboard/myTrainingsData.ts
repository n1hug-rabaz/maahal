import type { SupabaseClient } from '@supabase/supabase-js'
import type { Assignment } from '@/lib/trainingAssignments'

/** נתוני "האימונים שלי" — נשלפים בשרת, בבקשה אחת מקבילה. */

export type TrainingRequestRow = { id: string } & Record<string, unknown>

export interface MyTrainingsBundle {
  userId: string | null
  requests: TrainingRequestRow[]
  requesterNames: Record<string, string>
  /** נתוני הכרטיסים — נשלפים כאן כדי שהרשימה לא תבקש אותם בעצמה */
  assignments: Record<string, Assignment[]>
  ratings: Record<string, number>
  unread: string[]
  error: string | null
}

/**
 * מה שהיה קודם: getUser, אחריו שאילתת הבקשות, ואחריה שאילתת המשתמשים —
 * שלושה גלים בסדרה. כאן הכול יוצא יחד; שם המזמין נשלף רק למי שמורשה לראות
 * אותו (צוות), כדי שקצין לא יקבל רשימת שמות שאינו רשאי לראות.
 */
export async function loadMyTrainings(
  supabase: SupabaseClient,
  includeRequesterNames: boolean
): Promise<MyTrainingsBundle> {
  const [auth, requests, users, visible, feedback, unread] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('training_requests').select('*').neq('status', 'draft'),
    includeRequesterNames
      ? supabase.from('users').select('id, full_name, military_rank')
      : Promise.resolve({ data: [] as { id: string; full_name: string | null; military_rank: string | null }[] }),
    supabase.rpc('training_assignments_visible', { p_request_ids: null }),
    supabase.from('training_feedback').select('request_id,clarity,realism,tools,readiness,envelope'),
    supabase.from('notifications').select('request_id').is('read_at', null).not('request_id', 'is', null),
  ])

  const requesterNames: Record<string, string> = {}
  for (const u of (users?.data || []) as { id: string; full_name: string | null; military_rank: string | null }[]) {
    requesterNames[u.id] = [u.military_rank, u.full_name].filter(Boolean).join(' ') || 'משתמש'
  }

  // שיבוצים לפי בקשה
  const assignments: Record<string, Assignment[]> = {}
  for (const row of (visible?.data || []) as Assignment[]) {
    ;(assignments[row.request_id] ||= []).push(row)
  }

  // דירוג האימון — ממוצע חמשת המדדים מכל משוב שהוגש
  const acc: Record<string, number[]> = {}
  for (const f of (feedback?.data || []) as Record<string, number | string | null>[]) {
    const vals = [f.clarity, f.realism, f.tools, f.readiness, f.envelope]
      .filter((v): v is number => typeof v === 'number')
    if (vals.length === 0) continue
    const key = String(f.request_id)
    ;(acc[key] ||= []).push(vals.reduce((a, b) => a + b, 0) / vals.length)
  }
  const ratings: Record<string, number> = {}
  for (const [k, v] of Object.entries(acc)) {
    ratings[k] = Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10
  }

  return {
    userId: auth?.data?.user?.id ?? null,
    assignments,
    ratings,
    unread: ((unread?.data || []) as { request_id: string | null }[])
      .map((n) => n.request_id)
      .filter((v): v is string => Boolean(v)),
    requests: (requests?.data || []) as TrainingRequestRow[],
    requesterNames,
    error: requests?.error ? requests.error.message : null,
  }
}
