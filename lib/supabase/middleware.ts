import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { canAccess } from '@/lib/permissions'

/**
 * רענון ה-session בצורה נכונה בתוך middleware.
 *
 * הבעיה שהייתה: `createClient()` מ-lib/supabase/server משתמש ב-`cookies()`
 * של next/headers, ובמידלוור כתיבה לקוקיז נכשלת בשקט (נבלעת ב-catch).
 * התוצאה: הטוקן המרוענן לא נשמר בדפדפן, ובמקביל גם הדפדפן וגם השרת ניסו
 * לרענן עם אותו refresh token — Supabase מזהה "token reuse" ומבטל את
 * המשפחה כולה → המשתמש נזרק אחרי כמה שעות.
 *
 * הפתרון: קליינט שמחובר ל-request.cookies, וכל קוקי שמתעדכן נכתב חזרה
 * על ה-response כדי שיישמר בדפדפן. כך יש רק מקום אחד שמרענן.
 */
export async function updateSession(request: NextRequest) {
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
          cookies.forEach(({ name, value }) => request.cookies.set(name, value))
          cookies.forEach(({ name, value, options }) => cookiesToSet.push({ name, value, options }))
        },
      },
    }
  )

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  // מעבירים את הקוקיז המרועננים לכל תגובה (כולל redirect)
  const withCookies = (response: NextResponse) => {
    cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
    return response
  }

  return { supabase, user, error, withCookies }
}

export function isPublicPath(pathname: string) {
  return (
    pathname === '/' ||
    pathname === '/login' ||
    // הצהרת נגישות חייבת להיות נגישה בלי התחברות (תקנה 35ה)
    pathname === '/accessibility' ||
    // מדיניות פרטיות ותנאי שימוש — מסמכים שהמשתמש חייב לראות לפני כניסה
    pathname === '/privacy' ||
    pathname === '/terms' ||
    pathname === '/auth' ||
    pathname.startsWith('/auth/')
  )
}
