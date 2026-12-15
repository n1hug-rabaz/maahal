import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

/**
 * החזרה מ-Google.
 *
 * Supabase מחזיר לכאן עם `code` (זרימת PKCE). מחליפים אותו ב-session,
 * כותבים את העוגיות על התגובה עצמה (ב-redirect אין דרך אחרת לשמור אותן),
 * ומפנים: מי שכבר יש לו פרופיל — למסך הבית; מי שלא — להשלמת הרשמה.
 *
 * `kind` מגיע מהכפתור שנלחץ במסך הכניסה: soldier (חייל / משתמש רגיל)
 * או staff (קצין / חונך — הרשמה שדורשת אישור).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const code = url.searchParams.get('code')
  const kind = url.searchParams.get('kind') === 'staff' ? 'staff' : 'soldier'

  const toLogin = (reason: string) =>
    NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(reason)}`, request.url))

  // המשתמש ביטל במסך של Google, או שהספק החזיר שגיאה
  if (url.searchParams.get('error') || !code) return toLogin('google_cancelled')

  const cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[] = []
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookies) {
          cookies.forEach((c) => cookiesToSet.push(c))
        },
      },
    }
  )

  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error || !data.user) return toLogin('google_failed')

  const { data: profile } = await supabase
    .from('users')
    .select('id')
    .eq('id', data.user.id)
    .maybeSingle()

  const target = profile ? '/dashboard' : `/signup?kind=${kind}`
  const response = NextResponse.redirect(new URL(target, request.url))
  cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
  return response
}
