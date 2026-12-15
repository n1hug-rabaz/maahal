import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { canAccess } from '@/lib/permissions'
import { isPublicPath, updateSession } from '@/lib/supabase/middleware'

/**
 * חוסר פעילות: 12 שעות.
 *
 * למה נאכף גם בשרת ולא רק בדפדפן: כשהאפליקציה ברקע או שהמכשיר נעול,
 * הדפדפן מקפיא טיימרים — ואז הבדיקה בצד הלקוח לא רצה והמשתמש נשאר מחובר
 * גם אחרי יממה. השרת רואה את הבקשה הבאה בכל מקרה, ולכן הוא זה שמכריע.
 *
 * כל בקשה מאריכה את הקוקי (פעילות = בקשה), ולכן "אין בקשות 12 שעות"
 * פירושו בהכרח שאין פעילות.
 */
const IDLE_MS = 12 * 60 * 60 * 1000
const ACTIVITY_COOKIE = 'maal-activity'

/** השלמת הרשמה אחרי כניסה עם Google — רק למחובר שאין לו עדיין פרופיל */
const SIGNUP_PATH = '/signup'

/**
 * חותם את זמן הפעילות בכל תגובה — **כולל דפים ציבוריים**.
 *
 * הבאג שהיה: החותם נכתב רק בדפים מוגנים. אחרי ניתוק יזום, הדפדפן נשאר עם
 * חותם ישן; מסך הכניסה לא חידש אותו, ולכן כל התחברות חדשה נחסמה מיד שוב
 * באותה בדיקה — לופ שלא מאפשר לחזור למערכת.
 */
function stampActivity(response: NextResponse): NextResponse {
  response.cookies.set(ACTIVITY_COOKIE, String(Date.now()), {
    path: '/',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
  })
  return response
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // רענון ה-session במקום אחד בלבד + שמירת הקוקיז המרועננים בדפדפן.
  // זה מה שמונע את ההתנתקות אחרי כמה שעות (token reuse race).
  let { supabase, user, error, withCookies } = await updateSession(request)

  // ניסיון חוזר אחד לפני שמעיפים לכניסה. כשל רשת זמני נראה בדיוק כמו
  // טוקן פסול, ובלי הניסיון הזה כל נפילת רשת של שנייה מנתקת משתמש.
  if (!user) {
    const retryable = !error || error.status === undefined || error.status === 0 ||
      error.status >= 500 || /fetch|network|timeout/i.test(error.message || '')
    if (retryable) {
      await new Promise((r) => setTimeout(r, 250))
      const retry = await updateSession(request)
      supabase = retry.supabase
      user = retry.user
      withCookies = retry.withCookies
    }
  }

  // דפים ציבוריים (כניסה) עוברים הלאה, אבל ה-session עדיין מרוענן
  if (!user) {
    if (isPublicPath(pathname)) return stampActivity(withCookies(NextResponse.next()))
    return withCookies(NextResponse.redirect(new URL('/login', request.url)))
  }

  // ── אכיפת חוסר פעילות ──
  if (!isPublicPath(pathname)) {
    const last = Number(request.cookies.get(ACTIVITY_COOKIE)?.value || 0)
    if (last && Date.now() - last > IDLE_MS) {
      await supabase.auth.signOut()
      const expired = NextResponse.redirect(new URL('/login', request.url))
      // מחיקה עם אותם מאפיינים שבהם העוגייה נכתבה — אחרת היא נשארת
      expired.cookies.set(ACTIVITY_COOKIE, '', { path: '/', sameSite: 'lax', maxAge: 0 })
      return withCookies(expired)
    }
  }

  const { data: userData, error: profileError } = await supabase
    .from('users')
    .select('full_name, role, military_rank, military_role')
    .eq('id', user.id)
    .maybeSingle()

  // מחובר בלי פרופיל = נרשם עם Google ועוד לא השלים הרשמה, או קצין/חונך
  // שממתין לאישור. מקומו היחיד הוא מסך ההרשמה. בודקים רק כשהשאילתה הצליחה,
  // כדי שתקלת רשת לא תזרוק משתמש קיים למסך ההרשמה.
  const hasNoProfile = !profileError && !userData
  if (hasNoProfile) {
    if (pathname === SIGNUP_PATH || isPublicPath(pathname)) {
      return stampActivity(withCookies(NextResponse.next()))
    }
    return withCookies(NextResponse.redirect(new URL(SIGNUP_PATH, request.url)))
  }
  if (userData && pathname === SIGNUP_PATH) {
    return withCookies(NextResponse.redirect(new URL('/dashboard', request.url)))
  }

  const role = userData?.role || 'user'

  // הרשאות לפי מקור האמת היחיד (lib/permissions.ts) — כולל נתיבים מקוננים
  if (!isPublicPath(pathname) && !canAccess(pathname, role)) {
    return withCookies(NextResponse.redirect(new URL('/dashboard', request.url)))
  }

  // מעבירים את פרטי המשתמש ל-root layout דרך headers, כדי ששם לא יקראו
  // שוב ל-Supabase (קריאה שנייה = סבב רענון שני = race). קריאה אחת בלבד.
  const requestHeaders = new Headers(request.headers)
  // כותרות HTTP חייבות להיות ASCII — עברית בהדר נדרסת בשקט.
  // לכן מקודדים את הערכים בעברית ומפענחים ב-root layout.
  requestHeaders.set('x-user-id', user.id)
  requestHeaders.set('x-user-role', role)
  requestHeaders.set('x-user-name', encodeURIComponent(userData?.full_name || user.email?.split('@')[0] || 'משתמש'))
  requestHeaders.set('x-user-rank', encodeURIComponent(userData?.military_rank || ''))
  requestHeaders.set('x-user-military-role', encodeURIComponent(userData?.military_role || ''))

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  return stampActivity(withCookies(response))
}

// ה-middleware רץ על **כל** הדפים. רשימה ידנית של נתיבים גרמה לכך
// שדפים חדשים (כמו /users) יצאו בלי רענון session ובלי אכיפת הרשאות.
// קבצים סטטיים ו-API לא עוברים כאן.
export const config = {
  matcher: [
    // כל נתיב שאינו API / auth gateway / rest gateway / נכס סטטי
    '/((?!api/|auth/v1/|rest/v1/|_next/|icons/|images/|.*\\.(?:png|jpg|jpeg|webp|svg|ico|gif|txt|xml|json|webmanifest|css|js|woff2?)$).*)',
  ],
}
