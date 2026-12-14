import { createServerSupabase } from '@/lib/supabase/server'
import DecisionsClient from '@/components/dashboard/DecisionsClient'
import { buildDecisions } from '@/lib/dashboard/decisions'

// תור ההחלטות נטען בשרת: בקשות ממתינות, איפוסי סיסמה ושמות המזמינים
// יוצאים במקביל, והדפדפן מקבל את התור מוכן.
export const dynamic = 'force-dynamic'

export default async function DecisionsPage() {
  const supabase = createServerSupabase()

  const [r, p, u] = await Promise.all([
    supabase.from('training_requests')
      .select('id,user_id,status,created_at,request_data')
      .eq('status', 'pending')
      .order('created_at', { ascending: true }),
    supabase.from('password_reset_requests')
      .select('id,status,created_at,personal_code,note')
      .eq('status', 'pending')
      .order('created_at', { ascending: true }),
    supabase.from('users').select('id,full_name'),
  ])

  const initial = buildDecisions(
    (r.data || []) as never,
    (p.data || []) as never,
    (u.data || []) as never
  )

  return <DecisionsClient initial={initial} />
}
