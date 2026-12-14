'use client'

import { useEffect, useRef } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'

/**
 * עדכון חי מטבלאות Supabase — מנוי אחד לכל טבלה בכל הדפדפן.
 *
 * שלוש התכונות שקובעות את העלות:
 *  1. **ערוץ משותף** — כל הרכיבים במסך שנמצאים על אותה טבלה חולקים ערוץ אחד,
 *     ולא פותחים ערוץ נפרד לכל רכיב. פחות חיבורים, ואין כפילות של אירועים.
 *  2. **דחייה בטאב ברקע** — אירוע שמגיע כשהלשונית מוסתרת לא מפעיל שליפה;
 *     הוא מסומן, וסבב אחד רץ כשהמשתמש חוזר. אפליקציה שנשארת פתוחה בכיס
 *     לא מייצרת בקשות לחינם.
 *  3. **ריכוז שינויים** — חלון של 300 מ״ש מאחד כמה אירועים לסבב עדכון אחד.
 *
 * Realtime מכבד RLS — משתמש מקבל אירוע רק על שורה שהוא רשאי לקרוא.
 * מי שמטפל באירוע מקבל רק את הפרוסה שהשתנתה (טבלה אחת), לא את המסך כולו.
 */

interface Entry {
  channel: RealtimeChannel
  listeners: Set<() => void>
}

/** ערוץ אחד לכל שילוב של טבלאות + סינון — משותף לכל הרכיבים. */
const registry = new Map<string, Entry>()

export function useRealtimeTable(
  table: string | string[],
  onEvent: () => void,
  options: { filter?: string; enabled?: boolean } = {}
) {
  const { filter, enabled = true } = options
  const cb = useRef(onEvent)
  cb.current = onEvent

  // מפתח יציב מהטבלאות — כדי ששינוי במערך בכל רינדור לא יגרום להרשמה מחדש
  const key = Array.isArray(table) ? table.join('+') : table

  useEffect(() => {
    if (!enabled) return

    const supabase = createClient()
    const registryKey = filter ? `${key}|${filter}` : key
    let timer: ReturnType<typeof setTimeout> | null = null
    let missedWhileHidden = false

    const run = () => cb.current()

    const onEventReceived = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        missedWhileHidden = true
        return
      }
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        run()
      }, 300)
    }

    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !missedWhileHidden) return
      missedWhileHidden = false
      onEventReceived()
    }

    let entry = registry.get(registryKey)
    if (!entry) {
      const listeners = new Set<() => void>()
      const channel = supabase.channel(`rt:${registryKey}`)
      for (const t of key.split('+')) {
        channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: t, ...(filter ? { filter } : {}) },
          () => {
            for (const fn of listeners) fn()
          }
        )
      }
      channel.subscribe()
      entry = { channel, listeners }
      registry.set(registryKey, entry)
    }

    entry.listeners.add(onEventReceived)
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      const current = registry.get(registryKey)
      if (!current) return
      current.listeners.delete(onEventReceived)
      if (current.listeners.size === 0) {
        registry.delete(registryKey)
        void supabase.removeChannel(current.channel)
      }
    }
  }, [key, filter, enabled])
}
