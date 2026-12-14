import { createServerSupabase } from '@/lib/supabase/server'
import NotificationsClient from '@/components/notifications/NotificationsClient'
import type { AppNotification } from '@/lib/notifications'

// תיבת ההתראות נטענת בשרת — הרשימה מגיעה עם העמוד, בלי בקשה מהדפדפן.
export const dynamic = 'force-dynamic'

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined }
}) {
  const supabase = createServerSupabase()
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)

  const focusRaw = searchParams?.focus
  const focusId = typeof focusRaw === 'string' ? focusRaw : null

  return <NotificationsClient initial={(data || []) as AppNotification[]} focusId={focusId} />
}
