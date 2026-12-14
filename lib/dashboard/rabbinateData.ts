import type { SupabaseClient } from '@supabase/supabase-js'
import { loadMemberLoadData, type MemberLoadData } from '@/lib/dashboard/memberLoadData'
import { settle, type Slice } from '@/lib/dashboard/slice'

/** נתוני דאשבורד מגמת הרבנות — נשלפים פעם אחת בשרת ומועברים ללקוח. */

export interface RequestRow {
  id: string
  user_id: string
  status: string
  created_at: string
  submitted_at: string | null
  request_data: Record<string, unknown> | null
}
export interface ResetRow { id: string; user_id: string; status: string; created_at: string; personal_code: string }
export interface UserRow { id: string; full_name: string | null; unit_symbol: string | null; role: string | null }
export interface Enrollment { user_id: string; module_key: string; completed_at: string | null }
export interface Attempt { user_id: string; score: number | null; passed: boolean | null }
export interface Feedback { user_id: string; module_key: string; rating: number | null }

export interface LiveRow {
  id: string
  user_id: string
  status: string
  completed_at: string | null
  closed_at: string | null
  request_data: Record<string, unknown> | null
}
export interface LiveAssignment {
  request_id: string
  user_id: string
  assignment_role: 'officer' | 'instructor'
  is_lead_instructor: boolean
  full_name: string | null
  personal_id: string | null
  phone: string | null
  military_rank: string | null
  military_role: string | null
}

export interface RabbinateData {
  requests: RequestRow[]
  resets: ResetRow[]
  users: UserRow[]
  enrollments: Enrollment[]
  attempts: Attempt[]
  feedback: Feedback[]
  /** נתוני באנר "אימון מתקיים עכשיו" — נשלפים כאן כדי שלא יבקש אותם שוב */
  liveRows: LiveRow[]
  livePeople: Record<string, LiveAssignment[]>
  liveMine: string[]
  error: string | null
  memberLoad: MemberLoadData
}

const monthAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString()

/**
 * פרוסת הבקשות — הרענון החי של הדאשבורד שולף רק אותה כש-training_requests משתנה.
 */
export function loadRabbinateRequests(supabase: SupabaseClient): Promise<Slice<RequestRow>> {
  return settle<RequestRow>(
    supabase
      .from('training_requests')
      .select('id,user_id,status,created_at,submitted_at,request_data')
      .gte('created_at', monthAgo())
  )
}

/**
 * פרוסת בקשות איפוס הסיסמה — הרענון החי שולף רק אותה.
 */
export function loadRabbinateResets(supabase: SupabaseClient): Promise<Slice<ResetRow>> {
  return settle<ResetRow>(
    supabase
      .from('password_reset_requests')
      .select('id,user_id,status,created_at,personal_code')
      .eq('status', 'pending')
  )
}

/**
 * השאילתות יוצאות במקביל. אותה פונקציה משמשת בשרת (טעינה ראשונית)
 * ובלקוח (טעינה מלאה) — מקור אמת אחד לשני המסלולים.
 * הרענון החי לא קורא לה: הוא שולף פרוסה בודדת דרך הפונקציות שלמעלה.
 */
export async function loadRabbinateData(supabase: SupabaseClient): Promise<RabbinateData> {
  const [rq, rs, u, e, a, f, live, livePeople, memberLoad, liveMine] = await Promise.all([
    loadRabbinateRequests(supabase),
    loadRabbinateResets(supabase),
    settle<UserRow>(supabase.from('users').select('id,full_name,unit_symbol,role')),
    settle<Enrollment>(supabase.from('learning_enrollments').select('user_id,module_key,completed_at')),
    settle<Attempt>(supabase.from('exam_attempts').select('user_id,score,passed')),
    settle<Feedback>(supabase.from('learning_feedback').select('user_id,module_key,rating')),
    settle<LiveRow>(
      supabase
        .from('training_requests')
        .select('id,user_id,status,completed_at,closed_at,request_data')
        .eq('status', 'approved')
    ),
    settle<LiveAssignment>(supabase.rpc('training_assignments_visible', { p_request_ids: null })),
    loadMemberLoadData(supabase),
    (async (): Promise<string[]> => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) return []
      const { data } = await supabase
        .from('training_assignments').select('request_id').eq('user_id', auth.user.id)
      return ((data || []) as { request_id: string }[]).map((x) => x.request_id)
    })(),
  ])

  const err = rq.error || rs.error || u.error || e.error || a.error || f.error

  return {
    requests: rq.rows,
    resets: rs.rows,
    users: u.rows,
    enrollments: e.rows,
    attempts: a.rows,
    feedback: f.rows,
    liveRows: live.rows,
    livePeople: livePeople.rows.reduce<Record<string, LiveAssignment[]>>((acc, row) => {
      ;(acc[row.request_id] ||= []).push(row)
      return acc
    }, {}),
    liveMine,
    memberLoad,
    error: err || null,
  }
}
