import { NextRequest, NextResponse } from 'next/server'
import webpush from 'web-push'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * שולח התראת דחיפה לכל המכשירים של משתמש.
 *
 * נקרא מהמסד ברגע שנוצרת התראה (pg_net), כדי שההתראה תגיע לטלפון גם
 * כשהדפדפן סגור. מוגן בסוד משותף, ולכן אינו פתוח לשימוש חופשי.
 */
export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-push-secret')
  if (!secret || secret !== process.env.PUSH_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!publicKey || !privateKey || !serviceKey) {
    return NextResponse.json({ error: 'push not configured', sent: 0 }, { status: 503 })
  }

  const payload = await req.json().catch(() => null)
  const userId = payload?.user_id
  const title = payload?.title
  if (!userId || !title) {
    return NextResponse.json({ error: 'bad request' }, { status: 400 })
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:smcs.projects.x@gmail.com',
    publicKey,
    privateKey,
  )

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey)
  const { data: subs } = await supabase
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .eq('user_id', userId)

  let sent = 0
  let dropped = 0

  for (const s of subs || []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ id: payload.id, title, body: payload.body || '' }),
      )
      sent++
    } catch (e) {
      const status = (e as { statusCode?: number })?.statusCode
      // מנוי שבוטל בדפדפן — מסירים כדי לא לנסות שוב
      if (status === 404 || status === 410) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        dropped++
      }
    }
  }

  return NextResponse.json({ sent, dropped })
}
