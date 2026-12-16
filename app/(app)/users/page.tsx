import { createServerSupabase } from '@/lib/supabase/server'
import { getServerUser, getServerUserId } from '@/lib/serverUser'
import UsersPanel from '@/components/admin/UsersPanel'
import SignupRequestsClient from '@/components/admin/SignupRequestsClient'
import { SIGNUP_SELECT, type SignupRequest } from '@/lib/signupRequests'

// ניהול משתמשים + אישור הרשאות באותו מסך — בלי כפילות ניווט.
export const dynamic = 'force-dynamic'

export default async function UsersPage() {
  const user = getServerUser()
  const supabase = createServerSupabase()

  const me = getServerUserId()
  const [{ data: users }, { data: soldiers }, { data: signupRows }] = await Promise.all([
    supabase
      .from('users')
      .select('id, personal_id, full_name, role, military_rank, military_role, phone, unit_symbol, created_at')
      .order('unit_symbol', { ascending: true })
      .order('full_name', { ascending: true }),
    supabase.from('soldiers').select('user_id'),
    supabase
      .from('signup_requests')
      .select(SIGNUP_SELECT)
      .order('created_at', { ascending: false }),
  ])

  return (
    <div className="max-w-4xl mx-auto space-y-10 pb-24">
      <h1 className="sr-only">ניהול משתמשים</h1>
      <SignupRequestsClient
        initial={(signupRows || []) as unknown as SignupRequest[]}
      />
      <section aria-labelledby="users-list-heading" className="space-y-4">
        <h2 id="users-list-heading" className="text-xl font-bold text-slate-900">
          ניהול משתמשים
        </h2>
        <UsersPanel
          currentUserId={me}
          currentRole={user?.role}
          initial={{
            users: (users || []) as never,
            soldierUserIds: ((soldiers || []) as { user_id: string }[]).map((s) => s.user_id),
          }}
        />
      </section>
    </div>
  )
}
