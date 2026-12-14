import type { SupabaseClient } from '@supabase/supabase-js'
import { settle, type Slice } from '@/lib/dashboard/slice'

/** נתוני ווידג'ט "עומס על חיילי המגמה" — נשלפים בשרת עם שאר הדאשבורד. */

export interface MemberLoadData {
  assignments: { request_id: string; user_id: string }[]
  requests: { id: string; status: string; created_at: string; request_data: Record<string, unknown> | null }[]
  users: { id: string; full_name: string | null; role: string | null }[]
  soldiers: string[]
}

export type MemberLoadAssignment = MemberLoadData['assignments'][number]
export type MemberLoadRequest = MemberLoadData['requests'][number]
export type MemberLoadUser = MemberLoadData['users'][number]

const yearAgo = () => new Date(Date.now() - 365 * 86_400_000).toISOString()

/** פרוסות בודדות — הרענון החי של הווידג'ט שולף רק את הטבלה שהשתנתה. */
export function loadMemberLoadAssignments(supabase: SupabaseClient): Promise<Slice<MemberLoadAssignment>> {
  return settle<MemberLoadAssignment>(
    supabase.from('training_assignments').select('request_id,user_id')
  )
}

export function loadMemberLoadRequests(supabase: SupabaseClient): Promise<Slice<MemberLoadRequest>> {
  return settle<MemberLoadRequest>(
    supabase
      .from('training_requests')
      .select('id,status,created_at,request_data')
      .eq('status', 'approved')
      .gte('created_at', yearAgo())
  )
}

export function loadMemberLoadUsers(supabase: SupabaseClient): Promise<Slice<MemberLoadUser>> {
  return settle<MemberLoadUser>(supabase.from('users').select('id,full_name,role'))
}

export function loadMemberLoadSoldiers(supabase: SupabaseClient): Promise<Slice<{ user_id: string }>> {
  return settle<{ user_id: string }>(supabase.from('soldiers').select('user_id'))
}

export async function loadMemberLoadData(supabase: SupabaseClient): Promise<MemberLoadData> {
  const [a, r, u, s] = await Promise.all([
    loadMemberLoadAssignments(supabase),
    loadMemberLoadRequests(supabase),
    loadMemberLoadUsers(supabase),
    loadMemberLoadSoldiers(supabase),
  ])

  return {
    assignments: a.rows,
    requests: r.rows,
    users: u.rows,
    soldiers: s.rows.map((x) => x.user_id),
  }
}
