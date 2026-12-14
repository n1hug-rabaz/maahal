import { redirect } from 'next/navigation'
import { getServerUser, getServerUserId } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import type { AppNotification } from '@/lib/notifications'
import { PRIVACY_VERSION } from '@/lib/privacy'
import AppShell from '@/components/layout/AppShell'
import PageTransition from '@/components/layout/PageTransition'
import ToastHost from '@/components/ui/ToastHost'

/**
 * המעטפת של כל האפליקציה המחוברת — פעם אחת, בצד השרת.
 *
 * למה זה כאן ולא בכל דף: כל דף שהרכיב את ההדר בעצמו גרם לכך שבמעבר בין
 * דפים React פירק את כל העץ והרכיב אותו מחדש — ומכאן הפריים הלבן והריצוד.
 * המעטפת יושבת ב-layout, ולכן היא נשארת מורכבת לכל אורך הניווט ורק
 * התוכן מתחלף.
 *
 * פרטי המשתמש מגיעים מ-middleware דרך הכותרות, בלי סבב נוסף מול Supabase —
 * כך ההדר מרונדר כבר עם השם והתפקיד, ולא "מתמלא" אחרי טעינה.
 */
export const dynamic = 'force-dynamic'

/**
 * ההתראות של הפעמון נשלפות כאן, פעם אחת, ולא מהדפדפן בכל מסך.
 * מה שהיה קודם: שני סבבים (רשימה + מונה) אחרי כל טעינה של כל דף.
 */
async function loadBell() {
  const supabase = createServerSupabase()
  const me = getServerUserId()

  const [{ data: items }, { data: unread }, profile] = await Promise.all([
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.rpc('unread_notifications_count'),
    // גרסת מדיניות הפרטיות שהמשתמש אישר — לחישוב האם להציג את היידוע
    me
      ? supabase.from('users').select('privacy_accepted_version').eq('id', me).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const privacyAccepted = (profile?.data?.privacy_accepted_version as string | null) ?? null

  return {
    userId: me,
    items: (items || []) as AppNotification[],
    unread: typeof unread === 'number' ? unread : 0,
    privacyAccepted,
    privacyVersion: PRIVACY_VERSION,
  }
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = getServerUser()
  if (!user) redirect('/login')

  const bell = await loadBell()

  return (
    <AppShell user={user} bell={bell}>
      <ToastHost />
      <PageTransition>{children}</PageTransition>
    </AppShell>
  )
}
