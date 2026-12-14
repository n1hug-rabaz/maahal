import { getServerUser, getServerUserId } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import BookTrainingClient from '@/components/training-form/BookTrainingClient'

// התפקיד והאם המשתמש חייל מגמה נקבעים בשרת, ולכן הדף לא מבקש נתונים מהדפדפן.
export const dynamic = 'force-dynamic'

export default async function BookTrainingPage() {
  const user = getServerUser()
  const supabase = createServerSupabase()

  const me = getServerUserId() ?? ''

  const [{ data: soldier }, { data: profile }] = await Promise.all([
    // filtered by the signed-in user: the soldiers table is readable by every
    // authenticated user (migration 022), so an unfiltered read returns the
    // whole division and makes every user look like a unit soldier.
    supabase.from('soldiers').select('id').eq('user_id', me),
    supabase.from('users').select('id,unit_symbol,full_name,military_role,phone').eq('id', me).maybeSingle(),
  ])

  const isSoldier = Boolean(me && (soldier || []).length > 0)
  return (
    <>
      <h1 className="sr-only">הזמנת אימון</h1>
      <BookTrainingClient
        role={user?.role ?? 'user'}
        isSoldier={isSoldier}
        viewer={
          profile
            ? {
                id: profile.id,
                unitSymbol: profile.unit_symbol,
                fullName: profile.full_name,
                militaryRole: profile.military_role,
                phone: profile.phone,
              }
            : null
        }
      />
    </>
  )
}
