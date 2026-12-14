'use client'

import { useEffect, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { registerPushFromClients, unsubscribePush, isIosNeedingInstall } from '@/lib/pushClient'

/**
 * הגדרות ההתראות של המשתמש: מתג ראשי, ומצב הרשאת הדפדפן.
 * מוצג בפרופיל ובמסך ההרשאות — אותו רכיב, כדי שלא יהיו שני מקומות שונים.
 */
/** ההוראות המדויקות לדפדפן הזה, כדי לאשר התראות כשהוא חסם אותן */
function deniedHint(): string {
  if (typeof navigator === 'undefined') return ''
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)
  const android = /Android/.test(ua)
  const edge = /Edg\//.test(ua)
  const firefox = /Firefox\//.test(ua)
  const safari = /Safari\//.test(ua) && !/Chrome|CriOS|Edg/.test(ua)

  if (ios) {
    const installed = window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true
    return installed
      ? 'באייפון: הגדרות → האפליקציה הזו → התראות → אפשר.'
      : 'באייפון: הוסף את האתר למסך הבית, ואז הגדרות → האפליקציה → התראות → אפשר.'
  }
  if (firefox) return 'בפיירפוקס: לחץ על סמל המנעול ליד הכתובת → הרשאות נוספות → התראות → אפשר.'
  if (edge) return 'ב-Edge: לחץ על סמל המנעול ליד הכתובת → הרשאות לאתר → התראות → אפשר.'
  if (android) return 'באנדרואיד: לחץ על סמל המנעול ליד הכתובת → הרשאות → התראות → אפשר.'
  if (safari) return 'בספארי: תפריט Safari → הגדרות לאתר זה → התראות → אפשר.'
  return 'בכרום: לחץ על סמל המנעול (או ⓘ) ליד הכתובת → התראות → אפשר.'
}

export default function NotificationSettings() {
  const [enabled, setEnabled] = useState(true)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default')
  const [saving, setSaving] = useState(false)
  // מה קרה בפועל: הרשמה הצליחה, נכשלה, או שההרשאה חסומה
  const [pushState, setPushState] = useState<'unknown' | 'registered' | 'failed' | 'off'>('unknown')
  const [subscriptions, setSubscriptions] = useState(0)
  const [testSent, setTestSent] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data } = await supabase
        .from('users')
        .select('notifications_enabled')
        .eq('id', user.id)
        .maybeSingle()
      if (data) setEnabled(data.notifications_enabled !== false)
    })

    if (typeof Notification === 'undefined') {
      setPermission('unsupported')
      return
    }
    setPermission(Notification.permission)
    checkRegistration()
  }, [])

  /**
   * האם המכשיר באמת רשום — שאילתה אמיתית למסד, לא מצב בדפדפן.
   * כך מה שמוצג למשתמש הוא עובדה, ולא הצגה.
   */
  async function checkRegistration() {
    try {
      const supabase = createClient()
      const { data } = await supabase.rpc('my_push_subscription_count')
      const count = typeof data === 'number' ? data : 0
      setSubscriptions(count)
      if (count > 0) setPushState('registered')
      else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') setPushState('unknown')
      else setPushState('unknown')
    } catch {
      setPushState('unknown')
    }
  }

  /**
   * הדפדפן מודיע כשהמשתמש משנה את ההרשאה בהגדרות שלו — ואז אנחנו נרשמים מיד,
   * בלי שהוא יצטרך לחזור ולנסות שוב.
   */
  useEffect(() => {
    let status: PermissionStatus | null = null
    let cancelled = false

    const watch = async () => {
      try {
        if (!navigator.permissions?.query) return
        status = await navigator.permissions.query({ name: 'notifications' as PermissionName })
        status.onchange = async () => {
          if (cancelled) return
          const now = Notification.permission
          setPermission(now)
          if (now === 'granted') {
            const ok = await registerPushFromClients()
            setPushState(ok ? 'registered' : 'failed')
            await checkRegistration()
          }
        }
      } catch {
        // דפדפן בלי Permissions API — ממשיכים בלי המעקב
      }
    }

    watch()
    return () => {
      cancelled = true
      if (status) status.onchange = null
    }
  }, [])

  async function toggleEnabled() {
    const next = !enabled
    setEnabled(next)
    setSaving(true)
    const supabase = createClient()

    if (next) {
      // הדלקה: מבקשים הרשאה אם צריך (הבקשה חייבת לצאת מתוך הלחיצה), ואז נרשמים בפועל
      let perm: NotificationPermission | 'unsupported' = 'unsupported'
      if (typeof Notification !== 'undefined') {
        perm = Notification.permission === 'default'
          ? await Notification.requestPermission()
          : Notification.permission
        setPermission(perm)
      }
      if (perm === 'granted') {
        const ok = await registerPushFromClients()
        setPushState(ok ? 'registered' : 'failed')
      }
    } else {
      // כיבוי: מבטלים את המנוי, כך שלא יגיעו התראות למכשיר
      const ok = await unsubscribePush()
      setPushState(ok ? 'off' : 'failed')
    }

    // שמירת ההעדפה, ואימות שהיא באמת נשמרה — לא רק במסך
    const { error: saveError } = await supabase.rpc('set_notifications_enabled', {
      p_enabled: next,
    })
    if (saveError) {
      setEnabled(!next) // מחזירים את המתג למצב האמיתי
      setSaving(false)
      return
    }
    const { data: saved } = await supabase
      .from('users')
      .select('notifications_enabled')
      .eq('id', (await supabase.auth.getUser()).data.user?.id ?? '')
      .maybeSingle()
    if (saved) setEnabled(saved.notifications_enabled !== false)
    setSaving(false)
  }

  /** שולחת התראה אמיתית למכשיר הזה, כדי שהמשתמש יראה בעיניים שזה עובד */
  async function sendTest() {
    const supabase = createClient()
    await supabase.rpc('send_test_notification')
    setTestSent(true)
    setTimeout(() => setTestSent(false), 6000)
  }

  async function askPermission() {
    const result = await Notification.requestPermission()
    setPermission(result)
    if (result !== 'granted') return
    const ok = await registerPushFromClients()
    setPushState(ok ? 'registered' : 'failed')
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          {enabled ? (
            <Bell className="w-5 h-5 text-blue-600" />
          ) : (
            <BellOff className="w-5 h-5 text-slate-600" />
          )}
          <h3 className="font-bold text-slate-900 dark:text-slate-100">התראות</h3>
        </div>
        <button
          type="button"
          onClick={toggleEnabled}
          disabled={saving}
          role="switch"
          aria-checked={enabled}
          aria-label="קבלת התראות"
          className={`relative w-12 h-7 rounded-full transition-colors disabled:opacity-60 ${
            enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        >
          <span
            className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all ${
              enabled ? 'right-0.5' : 'right-[22px]'
            }`}
          />
        </button>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-600 mb-3 leading-relaxed">
        תיבת הדואר שבתוך המערכת תמיד מלאה. המתג הזה שולט בהתראות שיגיעו למכשיר עצמו —
        כיבוי מבטל את הרישום, והדלקה מחזירה אותו.
      </p>

      {isIosNeedingInstall() && (
        <p className="text-[11px] text-slate-600 dark:text-slate-600 mb-2 leading-relaxed">
          באייפון: כדי לקבל התראות גם כשהדפדפן סגור, הוסף את האתר למסך הבית.
        </p>
      )}

      {permission === 'granted' && pushState === 'registered' && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-green-700 dark:text-green-400">
            המכשיר הזה רשום ומקבל התראות ✓
            {subscriptions > 1 ? ` (${subscriptions} מכשירים)` : ''}
          </p>
          <button
            type="button"
            onClick={sendTest}
            className="w-full min-h-[44px] bg-green-700 hover:bg-green-800 text-white rounded-lg text-sm font-bold"
          >
            {testSent ? 'נשלחה התראת בדיקה — בדוק את המסך' : 'שלח התראת בדיקה למכשיר'}
          </button>
        </div>
      )}
      {permission === 'granted' && pushState === 'failed' && (
        <div className="space-y-2">
          <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">
            ההרשאה אושרה אבל הרישום למכשיר לא הצליח.
          </p>
          <button
            type="button"
            onClick={askPermission}
            className="w-full min-h-[44px] border border-blue-600 text-blue-600 rounded-lg text-sm font-bold"
          >
            נסה לרשום שוב
          </button>
        </div>
      )}
      {permission === 'granted' && pushState === 'unknown' && (
        <button
          type="button"
          onClick={askPermission}
          className="w-full min-h-[44px] border border-blue-600 text-blue-600 rounded-lg text-sm font-bold"
        >
          רשום את המכשיר להתראות
        </button>
      )}
      {permission === 'granted' && pushState === 'off' && (
        <p className="text-xs text-slate-600 dark:text-slate-600">ההתראות כבויות למכשיר הזה.</p>
      )}
      {permission === 'default' && (
        <button
          type="button"
          onClick={askPermission}
          className="w-full min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold"
        >
          הפעל התראות דפדפן
        </button>
      )}
      {permission === 'denied' && (
        <div className="space-y-2">
          <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">
            ההרשאה חסומה בדפדפן. ברגע שתאשר אותה — המכשיר יירשם כאן אוטומטית.
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-700/40 rounded-lg p-2.5">
            {deniedHint()}
          </p>
          <button
            type="button"
            onClick={checkRegistration}
            className="w-full min-h-[44px] border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg text-sm font-bold"
          >
            בדוק שוב
          </button>
        </div>
      )}
      {permission === 'unsupported' && (
        <p className="text-xs text-slate-600 dark:text-slate-600">הדפדפן הזה אינו תומך בהתראות.</p>
      )}
    </div>
  )
}
