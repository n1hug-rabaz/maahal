'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell, CheckCheck } from 'lucide-react'
import { useUserData } from '@/lib/hooks/useUserData'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationTime,
  NOTIFICATION_STYLES,
  notificationAccent,
  notificationHref,
  type AppNotification,
} from '@/lib/notifications'

type Filter = 'all' | 'unread'

/**
 * תיבת הדואר — כל ההתראות במקום אחד.
 * לחיצה על התראה מסמנת אותה כנקראה ופותחת את האימון שאליו היא שייכת.
 */
export default function NotificationsPage({
  initial,
  focusId = null,
}: {
  initial?: AppNotification[]
  /** התראה שהגיעו אליה מקישור — מגלגלים אליה ומדגישים אותה */
  focusId?: string | null
}) {
  const { fullName, role, militaryRank, militaryRole } = useUserData()
  const [items, setItems] = useState<AppNotification[]>(initial ?? [])
  const [filter, setFilter] = useState<Filter>('all')
  const [loading, setLoading] = useState(!initial)

  const load = useCallback(async () => {
    setItems(await fetchNotifications(200))
    setLoading(false)
  }, [])

  useEffect(() => {
    if (initial) return // הרשימה הגיעה מהשרת עם העמוד
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  useRealtimeTable('notifications', load)

  // הבהוב קצר על ההתראה שאליה הגענו, כדי שיהיה ברור לאן הקישור הוביל
  const [highlightId, setHighlightId] = useState<string | null>(focusId)
  useEffect(() => {
    if (!focusId || loading) return
    const el = document.getElementById(`notification-${focusId}`)
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const t = setTimeout(() => setHighlightId(null), 4000)
    return () => clearTimeout(t)
  }, [focusId, loading])

  const unread = items.filter((n) => !n.read_at)
  const shown = filter === 'unread' ? unread : items

  return (
    <>
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-7 h-7 text-blue-600" />
            תיבת דואר
            {unread.length > 0 && (
              <span className="text-sm font-medium bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                {unread.length} שלא נקראו
              </span>
            )}
          </h1>

          {unread.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                await markAllNotificationsRead()
                await load()
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 text-sm font-bold"
            >
              <CheckCheck size={16} />
              סמן הכל כנקרא
            </button>
          )}
        </div>

        <div className="flex gap-2 mb-4">
          {([['all', 'הכל'], ['unread', 'לא נקראו']] as [Filter, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[44px] px-4 rounded-lg text-sm font-bold transition-colors ${
                filter === key
                  ? 'bg-slate-800 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-20 bg-slate-200 rounded-xl" />
            <div className="h-20 bg-slate-200 rounded-xl" />
          </div>
        ) : shown.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
            <p className="text-slate-600">
              {filter === 'unread' ? 'אין התראות שלא נקראו' : 'אין התראות עדיין'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {shown.map((n) => {
              const style = NOTIFICATION_STYLES[n.type]
              return (
                <Link
                  key={n.id}
                  id={`notification-${n.id}`}
                  href={notificationHref(n)}
                  onClick={() => markNotificationRead(n.id)}
                  className={`block bg-white rounded-xl border border-slate-200 border-r-4 p-4 shadow-sm transition-colors hover:shadow-md ${notificationAccent(n.type)} ${
                    n.read_at ? '' : 'ring-1 ring-blue-200'
                  } ${highlightId === n.id ? 'ring-2 ring-blue-500 bg-blue-50' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3 mb-1">
                    <h3 className={`text-slate-900 ${n.read_at ? 'font-medium' : 'font-bold'}`}>
                      {n.title}
                    </h3>
                    <div className="flex items-center gap-2 shrink-0">
                      {style && (
                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${style.tone}`}>
                          {style.label}
                        </span>
                      )}
                      {!n.read_at && <span className="w-2 h-2 rounded-full bg-blue-500" title="לא נקראה" />}
                      <span className="text-xs text-slate-600">{notificationTime(n.created_at)}</span>
                    </div>
                  </div>
                  {n.body && <p className="text-sm text-slate-600 leading-relaxed">{n.body}</p>}
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
