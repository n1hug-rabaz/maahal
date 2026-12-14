'use client'

import { createClient } from '@/lib/supabase/client'

/**
 * רישום דחיפה (Web Push) — מאפשר קבלת התראות גם כשהדפדפן סגור.
 * נקרא אחרי שהמשתמש אישר התראות, מהפרופיל או מבאנר ההרשאה.
 */

/** מפתח VAPID מהפורמט של הדפדפן למערך בתים */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/** אייפון דורש הוספה למסך הבית כדי לקבל התראות — מגבלה של אפל */
export function isIosNeedingInstall(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)
  const installed =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  return isIos && !installed
}

export async function registerPushFromClients(): Promise<boolean> {
  try {
    if (typeof window === 'undefined') return false
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false

    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    if (!key) return false

    const reg = await navigator.serviceWorker.register('/sw.js')
    const existing = await reg.pushManager.getSubscription()
    const sub = existing || (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    }))

    const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false

    const supabase = createClient()
    // אין שולחים זיהוי דפדפן: הוא לא נדרש לתפעול ההתראות, ולא היה מיודע
    const { error } = await supabase.rpc('save_push_subscription', {
      p_endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      p_auth: json.keys.auth,
    })
    return !error
  } catch {
    return false
  }
}

/** ביטול מנוי הדחיפה — כשהמשתמש מכבה התראות */
export async function unsubscribePush(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return true
    const endpoint = sub.endpoint
    await sub.unsubscribe()
    const supabase = createClient()
    await supabase.rpc('delete_push_subscription', { p_endpoint: endpoint })
    return true
  } catch {
    return false
  }
}
