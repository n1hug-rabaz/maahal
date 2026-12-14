import { createBrowserClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * קליינט Supabase אחד לכל הדפדפן.
 *
 * למה סינגלטון ולא יצירה בכל קריאה: כל `createClient()` יוצר GoTrueClient
 * חדש עם טיימר רענון משלו. מסך אחד קורא ל-createClient בכמה קומפוננטות,
 * ולכן נוצרו כמה טיימרים על אותו refresh token. כולם ניסו לרענן יחד,
 * וסופבייס מזהה שימוש חוזר בטוקן ומבטל את כל המשפחה — המשתמש מועף.
 *
 * בנוסף, הרענון מסונכרן בין לשוניות: הראשונה שמגיעה מְרַעֲנֶנֶת תחת מנעול,
 * והשאר קוראות את העוגייה המשותפת החדשה. כך אין שני רענונים במקביל.
 */
let client: SupabaseClient | null = null

function build() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        // שמירת ה-session בקוקיז + רענון אוטומטי של הטוקן.
        // בלי זה, דפדפנים במובייל שמשעים טאבים מפסיקים לרענן והמשתמש נזרק.
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    }
  )
}

/** רענון לפני פקיעה, בתיאום בין לשוניות. */
async function refreshIfNeeded(sb: SupabaseClient) {
  const { data } = await sb.auth.getSession()
  const expiresAt = (data.session?.expires_at ?? 0) * 1000
  if (!expiresAt || expiresAt - Date.now() > 120_000) return

  const run = async () => {
    // אם לשונית אחרת כבר רעננה, העוגייה כבר מעודכנת — לא מרעננים שוב.
    const again = await sb.auth.getSession()
    if (((again.data.session?.expires_at ?? 0) * 1000) - Date.now() > 120_000) return
    await sb.auth.refreshSession()
  }

  const locks = (navigator as unknown as { locks?: LockManager }).locks
  if (locks?.request) {
    await locks.request('maal-auth-refresh', run)
  } else {
    await run()
  }
}

export function createClient(): SupabaseClient {
  if (client) return client
  client = build()

  if (typeof window !== 'undefined') {
    const onWake = () => {
      if (document.visibilityState === 'visible') void refreshIfNeeded(client!)
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
  }

  return client
}
