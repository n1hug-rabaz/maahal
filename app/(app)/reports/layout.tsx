import { createServerSupabase } from '@/lib/supabase/server'
import { ReportsDataProvider, type ReportsData } from '@/components/reports/ReportsDataProvider'
import type { TrainingRequestRow } from '@/lib/trainingRequests'

/**
 * כל דוחות האימון חולקים את אותו מקור נתונים.
 *
 * הטעינה יושבת כאן, ב-layout, ולא בכל דף בנפרד: היא מתבצעת פעם אחת
 * בכניסה לדוחות, וכל תשעת הדוחות קוראים ממנה. מעבר בין דוח לדוח לא מבקש
 * נתונים שוב — לא מהשרת ולא מהדפדפן.
 */
export const dynamic = 'force-dynamic'

export default async function ReportsLayout({ children }: { children: React.ReactNode }) {
  const supabase = createServerSupabase()

  const [requests, users, courses, enrollments, attempts, learningFeedback, trainingFeedback, assignments, soldierStats, soldierTrainingStats] =
    await Promise.all([
      supabase.from('training_requests').select('*').neq('status', 'draft'),
      supabase.from('users').select('id,full_name,military_rank,military_role,role,unit_symbol'),
      supabase.from('courses').select('key,title,chapters,exam_questions,is_published'),
      supabase.from('learning_enrollments').select('user_id,module_key,started_at,last_seen_at,last_unit_id,completed_at'),
      supabase.from('exam_attempts').select('user_id,module_key,score,passed,taken_at'),
      supabase.from('learning_feedback').select('user_id,module_key,rating,created_at'),
      supabase.from('training_feedback').select('*'),
      supabase.from('training_assignments').select('request_id,user_id,assignment_role,is_lead_instructor'),
      supabase.rpc('soldier_training_stats'),
      supabase.rpc('admin_soldier_training_counts'),
    ])

  const data: ReportsData = {
    requests: (requests.data || []) as TrainingRequestRow[],
    users: (users.data || []) as Record<string, unknown>[],
    courses: (courses.data || []) as Record<string, unknown>[],
    enrollments: (enrollments.data || []) as Record<string, unknown>[],
    examAttempts: (attempts.data || []) as Record<string, unknown>[],
    learningFeedback: (learningFeedback.data || []) as Record<string, unknown>[],
    trainingFeedback: (trainingFeedback.data || []) as Record<string, unknown>[],
    assignments: (assignments.data || []) as Record<string, unknown>[],
    soldierStats: (soldierStats.data || []) as Record<string, unknown>[],
    soldierTrainingStats: (soldierTrainingStats.data || []) as Record<string, unknown>[],
  }

  return <ReportsDataProvider data={data}>{children}</ReportsDataProvider>
}
