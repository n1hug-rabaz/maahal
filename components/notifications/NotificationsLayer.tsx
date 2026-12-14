'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { clearCache, readCache, writeCache } from '@/lib/notificationsStore'
import Link from 'next/link'
import { Bell, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { registerPushFromClients, isIosNeedingInstall } from '@/lib/pushClient'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsReadForRequest,
  notificationTime,
  NOTIFICATION_STYLES,
  notificationHref,
  notificationAccent,
  type AppNotification,
} from '@/lib/notifications'

const PROMPT_KEY = 'maal-notifications-prompt-dismissed'

/**
 * שכבת ההתראות של המערכת: פעמון בהדר עם מונה, חלון התראות אחרונות,
 * התראת דפדפן כשמגיעה התראה חדשה, ובקשה חד־פעמית להפעיל התראות.
 *
 * הרשומות עצמן נוצרות במסד (טריגרים), וכאן רק מציגים ומתריעים.
 */
export default function NotificationsLayer({
  initial,
}: {
  /** התראות שהגיעו מהשרת עם העמוד — אין צורך לבקש אותן שוב */
  initial?: { userId: string | null; items: AppNotification[]; unread: number }
} = {}) {
  const cached = readCache()
  const [userId, setUserId] = useState<string | null>(initial?.userId ?? cached.loadedFor)
  // מתחילים מהמצב השמור — כך הספרה לא נעלמת ומהבהבת בכל מעבר בין מסכים
  const [items, setItems] = useState<AppNotification[]>(initial?.items ?? cached.items)
  const [unread, setUnread] = useState(initial?.unread ?? cached.unread)
  const [open, setOpen] = useState(false)
  const [prompt, setPrompt] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default')

  // הפעמון נועד להתראות רלוונטיות בלבד — מה שכבר נקרא נשאר בתיבת הדואר
  const unreadItems = items.filter((n) => !n.read_at)

  const knownIds = useRef<Set<string>>(new Set())
  const firstLoad = useRef(true)

  const load = useCallback(async () => {
    const list = await fetchNotifications(20)
    const count = await fetchUnreadCount()
    setItems(list)
    setUnread(count)
    writeCache({ items: list, unread: count }, userId ?? '')
    return list
  }, [userId])

  // התראת דפדפן אינה מוצגת מכאן: הדחיפה (Web Push דרך ה-Service Worker)
  // היא המקור היחיד להתראה מחוץ לאפליקציה. הצגה כאן יצרה הודעה כפולה
  // על כל התראה — אחת מהדחיפה ואחת מהאפליקציה.
  const announce = useCallback((list: AppNotification[]) => {
    for (const n of list) knownIds.current.add(n.id)
  }, [])

  // מזהה המשתמש שלי — הרכיב יושב בהדר ולכן משיג אותו בעצמו
  useEffect(() => {
    if (initial) return // המזהה הגיע מהשרת
    let cancelled = false
    createClient().auth.getUser().then(({ data }) => {
      if (!cancelled) setUserId(data.user?.id ?? null)
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!userId) return
    if (typeof Notification === 'undefined') {
      setPermission('unsupported')
      return
    }
    setPermission(Notification.permission)
    if (Notification.permission === 'default' && localStorage.getItem(PROMPT_KEY) !== '1') {
      setPrompt(true)
    }
    if (initial) {
      // הרשימה כבר כאן; רק מסמנים אותה כמוכרת כדי לא להתריע עליה שוב
      initial.items.forEach((n) => knownIds.current.add(n.id))
      firstLoad.current = false
      return
    }
    load().then((list) => {
      list.forEach((n) => knownIds.current.add(n.id))
      firstLoad.current = false
    })
  }, [userId, load, initial])

  // Esc סוגר את חלון ההתראות — כמו כל חלון במערכת
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  // עדכון חי — התראה חדשה מופיעה כאן מיד, בכל מסך
  useRealtimeTable('notifications', async () => {
    const list = await load()
    announce(list)
  })

  async function enableNotifications() {
    // הדפדפן מחייב לחיצה של המשתמש כדי לפתוח הרשאה
    const result = await Notification.requestPermission()
    setPermission(result)
    setPrompt(false)
    localStorage.setItem(PROMPT_KEY, '1')
    if (result === 'granted') await registerPushFromClients()
  }

  async function openNotification(n: AppNotification) {
    if (!n.read_at) {
      // כל ההתראות של אותו אימון יורדות יחד — הן כבר לא רלוונטיות
      await markNotificationRead(n.id)
      if (n.request_id) await markNotificationsReadForRequest(n.request_id)
      setItems((prev) =>
        prev.map((x) =>
          x.id === n.id || (n.request_id && x.request_id === n.request_id)
            ? { ...x, read_at: new Date().toISOString() }
            : x,
        ),
      )
      const count = await fetchUnreadCount()
      setUnread(count)
      writeCache({ unread: count }, userId ?? '')
    }
    setOpen(false)
  }

  if (!userId) return null

  return (
    <>
      {/* פעמון בהדר */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            // טוענים בכל פתיחה, כדי שהחלון תמיד יהיה מעודכן
            if (!open) load()
            setOpen((v) => !v)
          }}
          aria-label="התראות"
          className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
        >
          <Bell className="w-5 h-5" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -left-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>

        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <div className="absolute left-0 mt-2 w-[330px] max-w-[90vw] bg-white rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <h3 className="font-bold text-slate-900">התראות</h3>
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markAllNotificationsRead()
                      await load()
                    }}
                    className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                  >
                    סמן הכל כנקרא
                  </button>
                )}
              </div>

              <div className="max-h-[60vh] overflow-y-auto p-3 space-y-2 bg-slate-50">
                {unreadItems.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-600">אין התראות חדשות</p>
                ) : (
                  unreadItems.slice(0, 8).map((n) => {
                    const style = NOTIFICATION_STYLES[n.type]
                    return (
                      <Link
                        key={n.id}
                        href={notificationHref(n)}
                        // לא ממלאים מראש כל התראה: כל ?focus=<id> הוא בקשת RSC
                        // נפרדת, ועד שמונה כאלה רצות בכל מעבר בין מסכים.
                        prefetch={false}
                        onClick={() => openNotification(n)}
                        className={`block bg-white rounded-xl border border-slate-200 border-r-4 p-3 shadow-sm hover:shadow-md transition-shadow ${notificationAccent(n.type)}`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <span className="font-medium text-sm text-slate-900">{n.title}</span>
                          {style && (
                            <span className={`shrink-0 text-[10px] px-2 py-0.5 rounded-full ${style.tone}`}>
                              {style.label}
                            </span>
                          )}
                        </div>
                        {n.body && <p className="text-xs text-slate-600 leading-relaxed">{n.body}</p>}
                        <p className="text-[10px] text-slate-600 mt-1">{notificationTime(n.created_at)}</p>
                      </Link>
                    )
                  })
                )}
              </div>

              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="block px-4 py-3 text-center text-sm font-bold text-blue-600 hover:bg-slate-50 border-t border-slate-100"
              >
                לתיבת הדואר
              </Link>
            </div>
          </>
        )}
      </div>

      {/* בקשה חד־פעמית להפעיל התראות דפדפן */}
      {prompt && permission === 'default' && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:right-auto md:left-6 md:w-[380px] z-50 bg-white rounded-xl shadow-2xl border border-slate-200 p-4">
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center">
              <Bell className="w-5 h-5 text-blue-600" />
            </div>
            <div className="flex-1">
              <h2 className="font-bold text-slate-900 text-sm mb-1">התראות על אימונים</h2>
              <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                הפעל התראות כדי לדעת מיד כשאימון מאושר, נדחה, בוטל או שובץ אליך.
              </p>
              {isIosNeedingInstall() && (
                <p className="text-[11px] text-slate-600 mb-2 leading-relaxed">
                  באייפון: כדי לקבל התראות גם כשהדפדפן סגור, הוסף את האתר למסך הבית.
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={enableNotifications}
                  className="flex-1 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold"
                >
                  הפעל התראות
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrompt(false)
                    localStorage.setItem(PROMPT_KEY, '1')
                  }}
                  className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
