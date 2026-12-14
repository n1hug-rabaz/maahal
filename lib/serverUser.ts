import { headers } from 'next/headers'

export interface ServerUserData {
  fullName: string
  role: string
  militaryRank: string | null
  militaryRole: string | null
}

// הערכים בעברית מגיעים מקודדים (encodeURIComponent) כי כותרות HTTP חייבות
// להיות ASCII — לכן מפענחים כאן.
export function decodeHeader(value: string | null): string {
  if (!value) return ''
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * פרטי המשתמש המחובר, כפי שנקבעו ב-middleware (כותרות x-user-*).
 * קריאה סינכרונית יחידה — אין סבב שני מול Supabase, ולכן אין race של
 * רענון טוקן ואין הבהוב של פריטי ניווט לפי תפקיד.
 * מחזיר null כשאין משתמש מחובר (למשל בדפים ציבוריים).
 */
export function getServerUser(): ServerUserData | null {
  try {
    const h = headers()
    const role = h.get('x-user-role')
    if (!role) return null

    return {
      fullName: decodeHeader(h.get('x-user-name')) || 'משתמש',
      role,
      militaryRank: decodeHeader(h.get('x-user-rank')) || null,
      militaryRole: decodeHeader(h.get('x-user-military-role')) || null,
    }
  } catch {
    return null
  }
}

export function getServerUserOrDefault(): ServerUserData {
  return getServerUser() ?? { fullName: 'משתמש', role: 'user', militaryRank: null, militaryRole: null }
}

/**
 * מזהה המשתמש המחובר, כפי שנקבע ב-middleware.
 *
 * למה לא `auth.getUser()`: זו קריאה ברשת לשירות ההזדהות בכל רינדור — בקשה,
 * שורת לוג וזמן תגובה. ה-middleware כבר אימת את המשתמש, ולכן המזהה עובר
 * הלאה בכותרת וכל דף קורא אותו בלי סבב נוסף.
 */
export function getServerUserId(): string | null {
  try {
    const h = headers()
    const id = h.get('x-user-id')
    return id && id.length > 10 ? id : null
  } catch {
    return null
  }
}
