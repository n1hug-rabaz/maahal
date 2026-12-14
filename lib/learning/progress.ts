'use client'

import { createClient } from '@/lib/supabase/client'

/**
 * מקור אחד להתקדמות בכל לומדה.
 *
 * שני כשלים שקטים תוקנו כאן, ושניהם נראו למשתמש כמו "הפרק לא נשמר":
 *
 * 1. `auth.getUser()` עושה סבב לשרת האימות. כשהוא לא מצליח (מטמון, רשת,
 *    רגע אחרי ניווט) הוא מחזיר null — והקוד פשוט יצא בלי לכתוב כלום.
 *    `auth.getSession()` קורא את הסשן המקומי ואינו תלוי בסבב הזה.
 *
 * 2. כתיבה שהחזירה "בלי שגיאה" אינה כתיבה שקרתה. אחרי ה-upsert קוראים
 *    את השורה חזרה ומאמתים שהיא שם; אם לא — מנסים פעם נוספת ומחזירים
 *    כישלון אמיתי, כדי שהמסך לא יסמן "הושלם" על משהו שלא נשמר.
 */

export async function currentUserId(): Promise<string | null> {
  const supabase = createClient()
  const { data: { session } } = await supabase.auth.getSession()
  return session?.user?.id ?? null
}

/** אילו פרקים כבר הושלמו — ישירות מהשרת */
export async function loadDoneUnits(moduleKey: string): Promise<number[]> {
  const supabase = createClient()
  const uid = await currentUserId()
  if (!uid) return []
  const { data } = await supabase
    .from('learning_progress')
    .select('unit_id')
    .eq('user_id', uid)
    .eq('module_key', moduleKey)
  return (data || []).map((r: { unit_id: number }) => r.unit_id)
}

/** האם השורה קיימת בפועל */
async function exists(uid: string, moduleKey: string, unitId: number): Promise<boolean> {
  const supabase = createClient()
  const { data } = await supabase
    .from('learning_progress')
    .select('unit_id')
    .eq('user_id', uid)
    .eq('module_key', moduleKey)
    .eq('unit_id', unitId)
    .maybeSingle()
  return Boolean(data)
}

/**
 * סימון פרק כהושלם. מחזיר true רק כשהשורה אומתה בקריאה חוזרת.
 */
export async function markUnitComplete(moduleKey: string, unitId: number): Promise<boolean> {
  const supabase = createClient()
  const uid = await currentUserId()
  if (!uid) return false

  for (let attempt = 0; attempt < 2; attempt++) {
    await supabase.from('learning_progress').upsert(
      { user_id: uid, module_key: moduleKey, unit_id: unitId },
      { onConflict: 'user_id,module_key,unit_id' },
    )
    if (await exists(uid, moduleKey, unitId)) return true
  }
  return false
}
