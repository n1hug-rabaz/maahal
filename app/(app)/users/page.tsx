import { createServerSupabase } from '@/lib/supabase/server'
import { getServerUser, getServerUserId } from '@/lib/serverUser'
import UsersPanel from '@/components/admin/UsersPanel'

// ניהול המשתמשים נטען בשרת: הרשימה וחיילי המגמה יוצאים במקביל,
// והדפדפן מקבל אותן יחד עם העמוד.
export const dynamic = 'force-dynamic'

export default async function UsersPage() {
  const user = getServerUser()
  const supabase = createServerSupabase()

  const me = getServerUserId()
  const [{ data: users }, { data: soldiers }] = await Promise.all([
    supabase
      .from('users')
      .select('id, personal_id, full_name, role, military_rank, military_role, phone, unit_symbol, created_at')
      .order('unit_symbol', { ascending: true })
      .order('full_name', { ascending: true }),
    supabase.from('soldiers').select('user_id'),
  ])

  return (
    <>
      <h1 className="sr-only">ניהול משתמשים</h1>
      <UsersPanel
      currentUserId={me}
      currentRole={user?.role}
      initial={{
        users: (users || []) as never,
        soldierUserIds: ((soldiers || []) as { user_id: string }[]).map((s) => s.user_id),
        }}
      />
    </>
  )
}
