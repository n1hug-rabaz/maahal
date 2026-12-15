import { createServerSupabase } from '@/lib/supabase/server'
import { SIGNUP_SELECT, type SignupRequest } from '@/lib/signupRequests'
import SignupRequestsClient from '@/components/admin/SignupRequestsClient'

// תור בקשות ההצטרפות נטען בשרת, והדפדפן מקבל אותו מוכן.
export const dynamic = 'force-dynamic'

export default async function SignupRequestsPage() {
  const supabase = createServerSupabase()
  const { data } = await supabase
    .from('signup_requests')
    .select(SIGNUP_SELECT)
    .order('created_at', { ascending: false })

  return <SignupRequestsClient initial={(data || []) as unknown as SignupRequest[]} />
}
