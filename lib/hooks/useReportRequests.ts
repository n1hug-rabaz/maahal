'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { useReportsDataFromServer } from '@/components/reports/ReportsDataProvider'
import type { TrainingRequestRow } from '@/lib/trainingRequests'

/**
 * טעינת בקשות האימון לדוחות, עם עדכון חי.
 *
 * כל דוחות האימון משתמשים בזה — מקום אחד לטעינה, לסינון הטיוטות
 * ולעדכון בזמן אמת, כדי שלא יהיו חמישה עותקים של אותה בקשה.
 */
/**
 * מטמון בזיכרון האפליקציה (לא של הדף).
 * בלי זה כל מעבר בין דוחות מראה מסך טעינה ואז קופץ לתוכן — הריצוד שראו.
 * עם המטמון הדוח נפתח מיד עם הנתונים הקודמים ומתרענן בשקט.
 */
let cachedRequests: TrainingRequestRow[] | null = null

export function useReportRequests(enabled: boolean) {
  // הנתונים מגיעים מהשרת יחד עם העמוד — ולכן אין מצב טעינה בכניסה לדוחות
  const serverData = useReportsDataFromServer()
  const fromServer = serverData?.requests ?? null
  const [requests, setRequests] = useState<TrainingRequestRow[]>(fromServer ?? cachedRequests ?? [])
  const [loading, setLoading] = useState(fromServer === null && cachedRequests === null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useRealtimeTable(['training_requests'], () => setVersion((v) => v + 1))

  useEffect(() => {
    if (!enabled) return
    if (fromServer) {
      cachedRequests = fromServer
      // הנתונים כבר כאן; מבקשים שוב רק כשיש עדכון חי (version > 0)
      if (version === 0) return
    }
    const supabase = createClient()
    let cancelled = false

    async function load() {
      const { data, error: e } = await supabase
        .from('training_requests')
        .select('*')
        .neq('status', 'draft')
      if (cancelled) return
      if (e) {
        setError(e.message)
        setLoading(false)
        return
      }
      cachedRequests = (data || []) as TrainingRequestRow[]
      setRequests(cachedRequests)
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [enabled, version, fromServer])

  return { requests, loading, error }
}
