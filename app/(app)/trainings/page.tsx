import { getServerUser, getServerUserId } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import TrainingsPageClient from '@/components/trainings/TrainingsPageClient'

// הדף עצמו סטטי; השרת מוסיף רק שניים שהדפדפן היה מבקש בעצמו: התפקיד
// והאם המשתמש הוא חייל במגמה. כך התפריט נפתח בלי המתנה לנתונים.
export const dynamic = 'force-dynamic'

export default async function TrainingsPage() {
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

  // soldiers מסונן לפי המשתמש המחובר; רשומה קיימת = חייל מגמה
  const isSoldier = Boolean(me && (soldier || []).length > 0)

  return (
    <>
      <h1 className="sr-only">תפריט אימונים</h1>
      <TrainingsPageClient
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
