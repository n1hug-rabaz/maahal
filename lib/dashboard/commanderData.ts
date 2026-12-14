import type { SupabaseClient } from '@supabase/supabase-js'
import { loadMemberLoadData, type MemberLoadData } from '@/lib/dashboard/memberLoadData'
import { settle, type Slice } from '@/lib/dashboard/slice'

/** נתוני דאשבורד מפקד המגמה — נשלפים פעם אחת בשרת ומועברים ללקוח. */

export interface RequestRow {
  id: string
  user_id: string
  status: string
  created_at: string
  updated_at: string | null
  submitted_at: string | null
  decided_at: string | null
  request_data: Record<string, unknown> | null
}
export interface ResetRow { id: string; status: string; created_at: string; personal_code: string }
export interface UserRow { id: string; full_name: string | null; role: string | null }
export interface Assignment { request_id: string; user_id: string }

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

export interface CommanderData {
  requests: RequestRow[]
  resets: ResetRow[]
  users: UserRow[]
  soldierIds: string[]
  assignments: Assignment[]
  liveRows: LiveRow[]
  livePeople: Record<string, LiveAssignment[]>
  liveMine: string[]
  error: string | null
  memberLoad: MemberLoadData
}

const monthAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString()

/** פרוסת הבקשות — מה שהרענון החי שולף כש-training_requests משתנה. */
export function loadCommanderRequests(supabase: SupabaseClient): Promise<Slice<RequestRow>> {
  return settle<RequestRow>(
    supabase
      .from('training_requests')
      .select('id,user_id,status,created_at,updated_at,submitted_at,decided_at,request_data')
      .gte('created_at', monthAgo())
      .order('created_at', { ascending: false })
  )
}

/** פרוסת בקשות איפוס הסיסמה. */
export function loadCommanderResets(supabase: SupabaseClient): Promise<Slice<ResetRow>> {
  return settle<ResetRow>(
    supabase
      .from('password_reset_requests')
      .select('id,status,created_at,personal_code')
      .eq('status', 'pending')
  )
}

/**
 * השאילתות יוצאות במקביל. הפונקציה משמשת גם בשרת (טעינה ראשונית,
 * כך שהדפדפן מקבל את הנתונים יחד עם העמוד) וגם בלקוח (טעינה מלאה),
 * כדי שלא יהיו שני מקורות אמת לשני מסלולי טעינה.
 */
export async function loadCommanderData(supabase: SupabaseClient): Promise<CommanderData> {
  const [rq, rs, u, roster, asg, live, livePeople, memberLoad, liveMine] = await Promise.all([
    loadCommanderRequests(supabase),
    loadCommanderResets(supabase),
    settle<UserRow>(supabase.from('users').select('id,full_name,role')),
    settle<{ user_id: string }>(supabase.from('soldiers').select('user_id')),
    settle<Assignment>(supabase.from('training_assignments').select('request_id,user_id')),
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

  const err = rq.error || rs.error || u.error

  return {
    requests: rq.rows,
    resets: rs.rows,
    users: u.rows,
    soldierIds: roster.rows.map((x) => x.user_id),
    assignments: asg.rows,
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
