import { getServerUserId } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import MyRequestsClient, { type MyRequestsInitial } from '@/components/dashboard/MyRequestsClient'
import type { Assignment } from '@/lib/trainingAssignments'

// הבקשות שלי נטענות בשרת: הבקשות והשיבוצים יוצאים במקביל, והדפדפן מקבל
// אותן יחד עם העמוד — בלי getUser מקדים ובלי גל שני לשיבוצים.
export const dynamic = 'force-dynamic'

export default async function MyRequestsPage() {
  const supabase = createServerSupabase()
  const me = getServerUserId()

  let initial: MyRequestsInitial = { requests: [], assignments: {} }

  if (me) {
    const [{ data: requests }, { data: visible }] = await Promise.all([
      supabase.from('training_requests').select('*').eq('user_id', me)
        .order('created_at', { ascending: false }),
      supabase.rpc('training_assignments_visible', { p_request_ids: null }),
    ])

    const assignments: Record<string, Assignment[]> = {}
    for (const row of (visible || []) as Assignment[]) {
      ;(assignments[row.request_id] ||= []).push(row)
    }

    initial = { requests: (requests || []) as never, assignments }
  }

  return <MyRequestsClient initial={initial} />
}
