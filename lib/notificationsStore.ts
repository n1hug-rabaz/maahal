'use client'

import type { AppNotification } from '@/lib/notifications'

/**
 * מצב ההתראות של הפעמון — בזיכרון של האפליקציה, לא של הדף.
 *
 * למה זה קיים: כל מסך מרכיב מחדש את ההדר, והפעמון היה טוען מאפס בכל מעבר —
 * ולכן הספרה הבזיקה ונעלמה. עכשיו הפעמון מציג מיד את מה שכבר ידוע, ומרענן
 * ברקע בלי שהמשתמש יראה.
 */
let items: AppNotification[] = []
let unread = 0
let loadedFor: string | null = null

export function readCache() {
  return { items, unread, loadedFor }
}

export function writeCache(next: { items?: AppNotification[]; unread?: number }, userId: string) {
  if (next.items) items = next.items
  if (typeof next.unread === 'number') unread = next.unread
  loadedFor = userId
}

export function clearCache() {
  items = []
  unread = 0
  loadedFor = null
}
