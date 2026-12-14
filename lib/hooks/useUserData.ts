
'use client'

import { useContext, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { UserContext } from '@/components/providers/UserProvider'

type UserData = {
  fullName: string
  role: string
  militaryRank: string | null
  militaryRole: string | null
}

// מטמון לתצוגה הראשונית בלבד. הוא לא מחליף אימות מול השרת: בכל עלייה
// של הרכיב נשלפת הזהות האמיתית. הסיבה — המטמון לא היה משויך למשתמש,
// ולכן אחרי החלפת משתמש הוא הציג הרשאות של הקודם, וכפתורי העריכה
// והמחיקה לא הופיעו עד רענון מלא.
let cache: UserData | null = null
let inflight: Promise<UserData | null> | null = null

async function fetchUserData(): Promise<UserData | null> {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profileData } = await supabase
    .from('users')
    .select('full_name, role, military_rank, military_role')
    .eq('id', user.id)
    .maybeSingle()

  if (profileData) {
    return {
      fullName: profileData.full_name || user.email?.split('@')[0] || 'משתמש',
      role: profileData.role || 'user',
      militaryRank: profileData.military_rank || null,
      militaryRole: profileData.military_role || null,
    }
  }
  return {
    fullName: user.email?.split('@')[0] || 'משתמש',
    role: 'user',
    militaryRank: null,
    militaryRole: null,
  }
}

const EMPTY: UserData = { fullName: '', role: 'user', militaryRank: null, militaryRole: null }

export function useUserData() {
  // מגיע מהשרת דרך ה-Provider => זמין כבר בציור הראשון, בלי הבהוב
  const serverUser = useContext(UserContext)

  const [data, setData] = useState<UserData>(() => serverUser ?? cache ?? EMPTY)
  // מטמון לא נחשב "טעון": הוא נותן ציור ראשון בלבד, וההרשאות מחכות לאימות
  const [loaded, setLoaded] = useState(() => Boolean(serverUser))

  useEffect(() => {
    if (serverUser) {
      cache = serverUser
      setData(serverUser)
      setLoaded(true)
      return
    }
    let cancelled = false

    if (!inflight) {
      inflight = fetchUserData().catch((error) => {
        console.error('Error fetching profile:', error)
        return null
      })
    }

    inflight.then((result) => {
      if (cancelled) return
      if (result) {
        cache = result
        setData(result)
      }
      setLoaded(true)
      inflight = null
    })

    return () => {
      cancelled = true
    }
  }, [serverUser])

  return {
    fullName: data.fullName,
    role: data.role,
    militaryRank: data.militaryRank,
    militaryRole: data.militaryRole,
    loaded,
  }
}
