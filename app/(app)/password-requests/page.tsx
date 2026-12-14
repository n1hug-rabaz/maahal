import { createServerSupabase } from '@/lib/supabase/server'
import PasswordResetsClient, { type PasswordResetsInitial } from '@/components/admin/PasswordResetsClient'

// תור איפוסי הסיסמה נטען בשרת: הבקשות והפרופילים יוצאים במקביל, והדפדפן
// מקבל את התור מוכן. מה שהיה קודם: getUser → בקשות → פרופילים, בשלושה גלים.
export const dynamic = 'force-dynamic'

export default async function PasswordResetsPage() {
  const supabase = createServerSupabase()

  const { data: requests } = await supabase
    .from('password_reset_requests')
    .select('id,user_id,phone,personal_code,status,note,created_at,handled_at')
    .order('created_at', { ascending: false })

  const rows = (requests || []) as PasswordResetsInitial['rows']
  const ids = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean))) as string[]

  let profiles: PasswordResetsInitial['profiles'] = {}
  if (ids.length) {
    const { data } = await supabase
      .from('users')
      .select('id,full_name,personal_id,phone,military_rank,military_role,unit_symbol,role')
      .in('id', ids)
    profiles = Object.fromEntries(
      ((data || []) as PasswordResetsInitial['profiles'][string][]).map((p) => [p.id, p])
    )
  }

  return <PasswordResetsClient initial={{ rows, profiles }} />
}
