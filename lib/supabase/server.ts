import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'

/**
 * קליינט Supabase לרינדור בצד השרת.
 *
 * קורא את ה-session מהקוקיז של הבקשה, ולכן הנתונים נשלפים בהרשאות של
 * המשתמש עצמו — בדיוק כמו בקליינט, כולל RLS. מיועד לקריאה בלבד: ברכיב
 * שרת אין אפשרות לכתוב קוקיז, ולכן setAll נשאר ריק בכוונה. רענון הטוקן
 * נעשה במקום אחד — במידלוור.
 */
export function createServerSupabase() {
  const cookieStore = cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll() {
          // אין כתיבה לקוקיז מתוך רכיב שרת; המידלוור מטפל בזה.
        },
      },
    }
  )
}
