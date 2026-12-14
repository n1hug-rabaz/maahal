import type { SupabaseClient } from '@supabase/supabase-js'
import type { Assignment } from '@/lib/trainingAssignments'
import { settle, type Slice } from '@/lib/dashboard/slice'

/**
 * נתוני שלושת התפקידים האחרים — קצין, חונך וחייל.
 *
 * אותה גישה כמו בדאשבורד הניהול: השאילתות יוצאות במקביל בשרת, והדפדפן
 * מקבל אותן יחד עם העמוד. הפונקציות משמשות גם את הלקוח (טעינה מלאה),
 * כדי שלא יהיו שני מסלולי טעינה שונים לאותו מסך.
 *
 * הרענון החי לא טוען את המסך כולו: לכל טבלה יש פרוסה משל עצמה,
 * והוא שולף רק את הפרוסה שהשתנתה.
 */

/** נתוני באנר "אימון מתקיים" — משותפים לכל התפקידים */
export interface LiveBannerData {
  rows: {
    id: string
    user_id: string
    status: string
    completed_at: string | null
    closed_at: string | null
    request_data: Record<string, unknown> | null
  }[]
  people: Record<string, Assignment[]>
  mine: string[]
}

type LiveRow = LiveBannerData['rows'][number]

export async function loadLiveBannerData(supabase: SupabaseClient): Promise<LiveBannerData> {
  const [rows, visible, mine] = await Promise.all([
    settle<LiveRow>(
      supabase.from('training_requests')
        .select('id,user_id,status,completed_at,closed_at,request_data')
        .eq('status', 'approved')
    ),
    settle<Assignment>(supabase.rpc('training_assignments_visible', { p_request_ids: null })),
    (async (): Promise<string[]> => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) return []
      const { data } = await supabase
        .from('training_assignments').select('request_id').eq('user_id', auth.user.id)
      return ((data || []) as { request_id: string }[]).map((x) => x.request_id)
    })(),
  ])

  const people: Record<string, Assignment[]> = {}
  for (const row of visible.rows) {
    ;(people[row.request_id] ||= []).push(row)
  }

  return { rows: rows.rows, people, mine }
}

const uidOf = async (supabase: SupabaseClient): Promise<string | null> => {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

/* ---------- קצין ---------- */

export interface OfficerRequestRow {
  id: string
  status: string
  created_at: string
  request_data: Record<string, unknown> | null
}
export interface OfficerUserRow { id: string; full_name: string | null; unit_symbol: string | null }
export interface OfficerAsgRow {
  id: string
  request_id: string
  user_id: string
  assignment_role: 'officer' | 'instructor'
}

export interface OfficerData {
  uid: string | null
  assignments: OfficerAsgRow[]
  requests: OfficerRequestRow[]
  users: OfficerUserRow[]
  live: LiveBannerData
  error: string | null
}

/** פרוסת השיבוצים של הקצין — מה שהרענון החי שולף. */
export function loadOfficerAssignments(supabase: SupabaseClient): Promise<Slice<OfficerAsgRow>> {
  return settle<OfficerAsgRow>(
    supabase.from('training_assignments').select('id,request_id,user_id,assignment_role')
  )
}

/** פרוסת הבקשות המאושרות של הקצין. */
export function loadOfficerRequests(supabase: SupabaseClient): Promise<Slice<OfficerRequestRow>> {
  return settle<OfficerRequestRow>(
    supabase.from('training_requests')
      .select('id,status,created_at,request_data')
      .eq('status', 'approved')
  )
}

export async function loadOfficerData(supabase: SupabaseClient): Promise<OfficerData> {
  const [uid, a, r, u, live] = await Promise.all([
    uidOf(supabase),
    loadOfficerAssignments(supabase),
    loadOfficerRequests(supabase),
    settle<OfficerUserRow>(supabase.from('users').select('id,full_name,unit_symbol')),
    loadLiveBannerData(supabase),
  ])

  return {
    uid,
    assignments: a.rows,
    requests: r.rows,
    users: u.rows,
    live,
    error: a.error || r.error || u.error || null,
  }
}

/* ---------- חונך ---------- */

export interface InstructorAsgRow {
  id: string
  request_id: string
  user_id: string
  assignment_role: 'officer' | 'instructor'
  is_lead_instructor: boolean
}
export interface InstructorRequestRow {
  id: string
  status: string
  created_at: string
  completed_at: string | null
  closed_at: string | null
  request_data: Record<string, unknown> | null
}
export interface InstructorUserRow { id: string; full_name: string | null }

export interface InstructorData {
  uid: string | null
  assignments: InstructorAsgRow[]
  requests: InstructorRequestRow[]
  users: InstructorUserRow[]
  feedback: { request_id: string; instructor_score: number | null }[]
  live: LiveBannerData
  error: string | null
}

/** פרוסת השיבוצים של החונך — מה שהרענון החי שולף. */
export function loadInstructorAssignments(supabase: SupabaseClient): Promise<Slice<InstructorAsgRow>> {
  return settle<InstructorAsgRow>(
    supabase.from('training_assignments').select('id,request_id,user_id,assignment_role,is_lead_instructor')
  )
}

/** פרוסת הבקשות המאושרות של החונך. */
export function loadInstructorRequests(supabase: SupabaseClient): Promise<Slice<InstructorRequestRow>> {
  return settle<InstructorRequestRow>(
    supabase.from('training_requests')
      .select('id,status,created_at,completed_at,closed_at,request_data')
      .eq('status', 'approved')
  )
}

export async function loadInstructorData(supabase: SupabaseClient): Promise<InstructorData> {
  const [uid, a, r, u, f, live] = await Promise.all([
    uidOf(supabase),
    loadInstructorAssignments(supabase),
    loadInstructorRequests(supabase),
    settle<InstructorUserRow>(supabase.from('users').select('id,full_name')),
    settle<{ request_id: string; instructor_score: number | null }>(
      supabase.from('training_feedback').select('request_id,instructor_score')
    ),
    loadLiveBannerData(supabase),
  ])

  return {
    uid,
    assignments: a.rows,
    requests: r.rows,
    users: u.rows,
    feedback: f.rows,
    live,
    error: a.error || r.error || u.error || null,
  }
}

/* ---------- חייל ---------- */

export interface CourseRow { key: string; title: string; chapters: number; is_published: boolean }
export interface MemberEnrollment {
  module_key: string
  last_unit_id: number | null
  last_screen_idx: number | null
  completed_at: string | null
  last_seen_at: string | null
}
export interface MemberProgress { module_key: string; unit_id: number }
export interface MemberAttempt { module_key: string; score: number | null; passed: boolean | null; taken_at: string }
export interface MemberFeedback { module_key: string; rating: number | null }
export interface MemberRequest {
  id: string
  status: string
  completed_at: string | null
  closed_at: string | null
  request_data: Record<string, unknown> | null
}

export interface MemberData {
  uid: string | null
  courses: CourseRow[]
  enrollments: MemberEnrollment[]
  progress: MemberProgress[]
  attempts: MemberAttempt[]
  feedback: MemberFeedback[]
  myRequests: MemberRequest[]
  assignments: Record<string, Assignment[]>
  live: LiveBannerData
  error: string | null
}

/** פרוסת ההרשמות ללומדות של החייל. */
export function loadMemberEnrollments(
  supabase: SupabaseClient, uid: string
): Promise<Slice<MemberEnrollment>> {
  return settle<MemberEnrollment>(
    supabase.from('learning_enrollments')
      .select('module_key,last_unit_id,last_screen_idx,completed_at,last_seen_at')
      .eq('user_id', uid)
  )
}

/** פרוסת ההתקדמות בלומדות של החייל. */
export function loadMemberProgress(
  supabase: SupabaseClient, uid: string
): Promise<Slice<MemberProgress>> {
  return settle<MemberProgress>(
    supabase.from('learning_progress').select('module_key,unit_id').eq('user_id', uid)
  )
}

export async function loadMemberData(supabase: SupabaseClient): Promise<MemberData> {
  const uid = await uidOf(supabase)

  if (!uid) {
    return {
      uid: null, courses: [], enrollments: [], progress: [],
      attempts: [], feedback: [], myRequests: [], assignments: {},
      live: { rows: [], people: {}, mine: [] }, error: null,
    }
  }

  const [c, e, p, a, f, t, visible] = await Promise.all([
    settle<CourseRow>(supabase.from('courses').select('key,title,chapters,is_published').eq('is_published', true)),
    loadMemberEnrollments(supabase, uid),
    loadMemberProgress(supabase, uid),
    settle<MemberAttempt>(
      supabase.from('exam_attempts').select('module_key,score,passed,taken_at').eq('user_id', uid)
        .order('taken_at', { ascending: false })
    ),
    settle<MemberFeedback>(supabase.from('learning_feedback').select('module_key,rating').eq('user_id', uid)),
    settle<MemberRequest>(
      supabase.from('training_requests')
        .select('id,status,completed_at,closed_at,request_data').eq('user_id', uid)
    ),
    settle<Assignment>(supabase.rpc('training_assignments_visible', { p_request_ids: null })),
  ])

  const assignments: Record<string, Assignment[]> = {}
  for (const row of visible.rows) {
    ;(assignments[row.request_id] ||= []).push(row)
  }

  const myRequestIds = t.rows.map((r) => r.id)
  const live: LiveBannerData = {
    rows: t.rows.map((r) => ({
      id: r.id, user_id: uid, status: r.status,
      completed_at: r.completed_at, closed_at: r.closed_at, request_data: r.request_data,
    })),
    people: assignments,
    mine: myRequestIds,
  }

  return {
    uid,
    courses: c.rows,
    enrollments: e.rows,
    progress: p.rows,
    attempts: a.rows,
    feedback: f.rows,
    myRequests: t.rows,
    assignments,
    live,
    error: c.error || e.error || p.error || a.error || f.error || null,
  }
}
