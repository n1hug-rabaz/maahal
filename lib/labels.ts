/**
 * תרגום ערכי מערכת לעברית — מקור אחד לכל המסכים.
 *
 * הערכים נשמרים באנגלית במסד (north, field, …) ומוצגים בעברית.
 * כל מקום שמציג ערך גולמי מהבקשה צריך לעבור כאן; אחרת המסך מציג
 * "north" בתוך ממשק עברי.
 */

export const ZONE_HE: Record<string, string> = {
  north: 'צפון',
  south: 'דרום',
  center: 'מרכז',
  home: 'העורף',
}

export const LOCATION_HE: Record<string, string> = {
  field: 'שטח',
  simulator: 'סימולטור',
  base: 'בסיס',
  classroom: 'כיתה',
  urban: 'שטח בנוי',
  shooting: 'מטווח',
  mal: 'מא״ל',
}

/** גזרה בעברית, או ברירת מחדל אם אין ערך מוכר */
export function zoneLabel(value: unknown, fallback = '—'): string {
  const v = String(value ?? '').trim()
  if (!v) return fallback
  return ZONE_HE[v] || fallback
}

/** מקום האימון בעברית */
export function locationLabel(value: unknown, fallback = '—'): string {
  const v = String(value ?? '').trim()
  if (!v) return fallback
  return LOCATION_HE[v] || fallback
}

/**
 * מקום האימון מתוך נתוני הבקשה: "מא״ל" או טקסט חופשי כשהוזן מקום אחר.
 * שלושת המסכים שמציגים בקשה השתמשו כל אחד בלוגיקה אחרת — ומסך אחד שכח
 * את המיקום לגמרי. כאן יש מקור אחד.
 */
export function requestLocation(
  data?: { locationType?: unknown; locationOther?: unknown } | null,
  fallback = '—'
): string {
  const type = String(data?.locationType ?? '').trim()
  if (!type) return fallback
  if (type === 'other') {
    const other = String(data?.locationOther ?? '').trim()
    return other || fallback
  }
  return LOCATION_HE[type] || fallback
}

/**
 * סדר הכוחות מתוך הבקשה.
 *
 * בקשה שנשמרה מחזיקה גם מספרים מוכנים (בדרך כלל 0) וגם את מה שהוזן ידנית.
 * הסתמכות על המספר המוכן הציגה 0 בכל עריכה — ולכן מעדיפים תמיד את הערך
 * שהוזן, ונופלים חזרה למוכן רק כשהוא ריק.
 */
export function forceCounts(forceSize?: {
  commanders?: unknown
  soldiers?: unknown
  commandersCustom?: unknown
  soldiersCustom?: unknown
} | null): { commanders: number; soldiers: number } {
  const pick = (preset: unknown, custom: unknown) => {
    const c = Number(custom)
    if (Number.isFinite(c) && c > 0) return c
    const p = Number(preset)
    return Number.isFinite(p) && p > 0 ? p : 0
  }
  return {
    commanders: pick(forceSize?.commanders, forceSize?.commandersCustom),
    soldiers: pick(forceSize?.soldiers, forceSize?.soldiersCustom),
  }
}
