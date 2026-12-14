'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'

/**
 * שומר שההרשאות של המשתמש עצמו תמיד מעודכנות.
 *
 * אם מנהל משנה למישהו את התפקיד בזמן שהוא מחובר, הדף מתרענן מהשרת
 * וקורא את התפקיד החדש — בלי שהמשתמש יצטרך לרענן ידנית.
 *
 * למה זה נדרש: התפקיד מגיע לשרת מכותרות ה-middleware, וכותרות מתעדכנות
 * רק בבקשה חדשה לשרת. router.refresh() מייצר בדיוק בקשה כזו.
 */
export default function LiveProfileWatcher({ userId: serverUserId }: { userId?: string | null } = {}) {
  const router = useRouter()
  const [userId, setUserId] = useState<string | null>(serverUserId ?? null)

  useEffect(() => {
    // המזהה מגיע מהשרת; מבקשים אותו רק אם לא התקבל
    if (serverUserId) return
    let cancelled = false
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setUserId(data?.user?.id ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [serverUserId])

  useRealtimeTable('users', () => router.refresh(), {
    filter: userId ? `id=eq.${userId}` : undefined,
    enabled: !!userId,
  })

  return null
}
