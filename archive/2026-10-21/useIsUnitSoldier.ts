'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * האם המשתמש הוא חייל במגמה (יש לו רשומת soldiers).
 *
 * ההבחנה הזו קובעת הרשאות שונות בין חיילי המגמה לשאר המשתמשים —
 * למשל מי רשאי לפתוח בקשת אימון.
 */
export function useIsUnitSoldier(): { isSoldier: boolean; loaded: boolean } {
  const [isSoldier, setIsSoldier] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { if (!cancelled) setLoaded(true); return }
      const { data } = await supabase
        .from('soldiers')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle()
      if (!cancelled) {
        setIsSoldier(Boolean(data))
        setLoaded(true)
      }
    })()
    return () => { cancelled = true }
  }, [])

  return { isSoldier, loaded }
}
