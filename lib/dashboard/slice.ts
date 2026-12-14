import type { PostgrestError } from '@supabase/supabase-js'

/**
 * פרוסת נתונים אחת — תוצאה של שאילתה בודדת.
 *
 * למה זה קיים: הרענון החי צריך לשלוף רק את הטבלה שהשתנתה, ולא את כל המסך.
 * כל פרוסה מחזירה גם את השגיאה שלה, כדי שהטעינה המלאה תדע לדווח על כשל
 * בדיוק כמו קודם — בלי לאבד את מקור האמת של כל שאילתה.
 */
export interface Slice<T> {
  rows: T[]
  error: string | null
}

export async function settle<T>(
  query: PromiseLike<{ data: unknown; error: PostgrestError | null }>
): Promise<Slice<T>> {
  const { data, error } = await query
  return { rows: (data || []) as T[], error: error ? error.message : null }
}
