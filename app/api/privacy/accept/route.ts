import { NextResponse } from 'next/server'
import { createServerSupabase } from '@/lib/supabase/server'

/**
 * תיעוד אישור מסמכי המערכת.
 *
 * למה נתיב ולא קריאה ישירה מהדפדפן: אישור הסכמה חייב להישמר עם כתובת
 * ה-IP שממנה ניתן. פונקציית מסד אינה רואה את כותרת הבקשה, ולכן הכתובת
 * נקראת כאן, בצד השרת, ומועברת לפונקציה שמעדכנת רק את שורת המשתמש המחובר.
 */
export async function POST(request: Request) {
  const supabase = createServerSupabase()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth?.user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let version: unknown = null
  try {
    const body = (await request.json()) as { version?: string }
    version = body?.version
  } catch {
    return NextResponse.json({ error: 'bad-request' }, { status: 400 })
  }
  if (typeof version !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(version)) {
    return NextResponse.json({ error: 'bad-version' }, { status: 400 })
  }

  // מאחורי Vercel הכתובת האמיתית נמצאת בכותרת הזו; אם אינה קיימת — אין רשומה
  const forwarded = request.headers.get('x-forwarded-for') || ''
  const ip = forwarded.split(',')[0].trim() || request.headers.get('x-real-ip') || ''

  const { error } = await supabase.rpc('accept_privacy', { p_version: version, p_ip: ip })
  if (error) {
    return NextResponse.json({ error: 'save-failed' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
