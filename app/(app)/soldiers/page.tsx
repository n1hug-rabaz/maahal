import { getServerUser } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import { loadRoster } from '@/lib/soldiers/rosterData'
import SoldiersClient from '@/components/soldiers/SoldiersClient'

// המסך נטען בשרת: ארבע השאילתות יוצאות במקביל, והדפדפן מקבל אותן יחד עם
// העמוד. מה שהיה קודם — שלושה גלים בסדרה, כחצי שנייה בכל כניסה למסך.
export const dynamic = 'force-dynamic'

export default async function SoldiersPage() {
  const user = getServerUser()
  const role = user?.role ?? 'user'
  const withRatings = role === 'division_admin' || role === 'super_admin'
  const initial = await loadRoster(createServerSupabase(), withRatings)

  return (
    <>
      <SoldiersClient role={role} roleLoaded initial={initial} />
      <h1 className="sr-only">חיילים</h1>
    </>
  )
}
