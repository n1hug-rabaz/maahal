import { getServerUser } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import { loadMyTrainings } from '@/lib/dashboard/myTrainingsData'
import MyTrainingsClient from '@/components/dashboard/MyTrainingsClient'

// הנתונים נשלפים בשרת בבקשה מקבילה אחת, ונשלחים עם העמוד.
// מה שהיה קודם: getUser → בקשות → שמות, שלושה גלים בסדרה.
export const dynamic = 'force-dynamic'

export default async function MyTrainingsPage() {
  const user = getServerUser()
  const role = user?.role ?? 'user'
  const includeNames = role === 'super_admin' || role === 'division_admin'
  const initial = await loadMyTrainings(createServerSupabase(), includeNames)

  return (
    <>
      <h1 className="sr-only">האימונים שלי</h1>
      <MyTrainingsClient role={role} roleLoaded initial={initial} />
    </>
  )
}
