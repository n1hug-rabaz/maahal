import type { SupabaseClient } from '@supabase/supabase-js'
import type { SoldierNode } from '@/components/soldiers/SoldierCard'

/** שורת רשומת חייל כפי שהיא מגיעה מ-soldiers_roster */
export interface RosterRow {
  soldier_id: string
  user_id: string
  rank: string
  commander_id: string | null
  photo_url: string | null
  full_name: string | null
  personal_id: string | null
  phone: string | null
  role: string | null
  military_role: string | null
}

export interface TrainingCount { personal_id: string; training_count: number | string }
export interface FeedbackRow { request_id: string; instructor_score: number | null; officer_score: number | null }
export interface AssignmentRow { request_id: string; user_id: string; assignment_role: string }

export interface RosterBundle {
  meId: string | null
  roster: RosterRow[]
  counts: TrainingCount[]
  feedback: FeedbackRow[]
  assignments: AssignmentRow[]
  error: string | null
}

/**
 * טעינת מסך חיילי המגמה — כל השאילתות במקביל.
 *
 * מה שהיה קודם: getUser, אחריו שני RPC, ואחריהם עוד שתי שאילתות לדירוג —
 * שלושה גלים בסדרה שהוסיפו כחצי שנייה לכל כניסה למסך. כאן הכול יוצא יחד,
 * ובדירוג נטען רק למי שמורשה לראות יעילות (קצין לא מקבל את הנתונים כלל).
 */
export async function loadRoster(supabase: SupabaseClient, withRatings: boolean): Promise<RosterBundle> {
  const [auth, roster, counts, feedback, assignments] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc('soldiers_roster'),
    supabase.rpc('admin_soldier_training_counts'),
    withRatings
      ? supabase.from('training_feedback').select('request_id,instructor_score,officer_score')
      : Promise.resolve({ data: [] as FeedbackRow[] }),
    withRatings
      ? supabase.from('training_assignments').select('request_id,user_id,assignment_role')
      : Promise.resolve({ data: [] as AssignmentRow[] }),
  ])

  return {
    meId: auth?.data?.user?.id ?? null,
    roster: (roster?.data || []) as RosterRow[],
    counts: (counts?.data || []) as TrainingCount[],
    feedback: (feedback?.data || []) as FeedbackRow[],
    assignments: (assignments?.data || []) as AssignmentRow[],
    error: roster?.error ? 'טעינת חיילי המגמה נכשלה: ' + roster.error.message : null,
  }
}

/** הפיכת הנתונים הגולמיים לרשימת חיילים — אותו חישוב בשרת ובלקוח. */
export function buildSoldierNodes(bundle: RosterBundle): SoldierNode[] {
  const countMap: Record<string, number> = Object.fromEntries(
    bundle.counts.map((c) => [c.personal_id, Number(c.training_count) || 0])
  )

  // דירוג אנשי סגל: קצין נמדד בשאלת ההיערכות, חונך בשאלת המקצועיות
  const byReq: Record<string, { user_id: string; assignment_role: string }[]> = {}
  for (const a of bundle.assignments) {
    ;(byReq[a.request_id] ||= []).push(a)
  }
  const acc: Record<string, { sum: number; count: number }> = {}
  for (const f of bundle.feedback) {
    for (const a of byReq[f.request_id] || []) {
      const score = a.assignment_role === 'officer' ? f.officer_score : f.instructor_score
      if (typeof score !== 'number') continue
      const cell = (acc[a.user_id] ||= { sum: 0, count: 0 })
      cell.sum += score
      cell.count += 1
    }
  }
  const ratingMap: Record<string, { avg: number; count: number }> = {}
  for (const [uid, a] of Object.entries(acc)) {
    ratingMap[uid] = { avg: Math.round((a.sum / a.count) * 10) / 10, count: a.count }
  }

  return bundle.roster.map((r) => ({
    id: r.soldier_id,
    user_id: r.user_id,
    rank: r.rank,
    commander_id: r.commander_id,
    photo_url: r.photo_url,
    full_name: r.full_name || '—',
    personal_id: r.personal_id || '',
    phone: r.phone || null,
    role: r.role || 'instructor',
    military_role: r.military_role || null,
    trainingCount: countMap[r.personal_id || ''] || 0,
    ratingAvg: ratingMap[r.user_id]?.avg ?? null,
    ratingCount: ratingMap[r.user_id]?.count ?? 0,
  }))
}
