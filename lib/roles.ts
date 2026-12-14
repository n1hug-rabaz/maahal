// מקור אמת יחיד לדרגות, לתפקידים ולמד היעילות של חיילי המגמה.
// מחרוזות עם גרשיים כפולים ('' ) חייבות מרכאות כפולות.

export type AppRole = 'super_admin' | 'division_admin' | 'admin' | 'instructor' | 'user'

export const SOLDIER_RANKS = ['טוראי', "רב''ט", 'סמל', "סמ''ר"] as const

export const NCO_RANKS = ["רס''ל", "רס''ר", "רס''מ", "רס''ב", "רנ''ג"] as const

// דרגות הקצונה הרלוונטיות למגמה — עד סגן-אלוף. דרגות בכירות יותר הוסרו
// מרשימת הבחירה לפי הנחיית הבעלים.
export const OFFICER_RANKS = ["סג''מ", 'סגן', 'סרן', 'רב סרן', "סא''ל"] as const

/**
 * כתיבים ישנים שנשארו במסד לפני איחוד הדרגות.
 * הם משמשים רק לזיהוי — לא מוצגים ברשימת הבחירה.
 */
const LEGACY_OFFICER_ALIASES = ["סג''ם", 'סגם'] as const

/** כל דרגות צה״ל לפי סדר עלייה: חיילים, נגדים, קצינים */
export const IDF_RANK_GROUPS: { label: string; ranks: readonly string[] }[] = [
  { label: 'חיילים', ranks: SOLDIER_RANKS },
  { label: 'נגדים', ranks: NCO_RANKS },
  { label: 'קצינים', ranks: OFFICER_RANKS },
]

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'מגמת הרבנות',
  division_admin: 'מפקד מגמה',
  admin: 'קצין',
  instructor: 'חונך',
  user: 'משתמש',
}

/** סימול היחידה של כל חיילי המגמה. */
export const MAGMA_UNIT_SYMBOL = 'המרכז לאימונים לוגיסטיים'

/**
 * נרמול דרגה להשוואה: מסיר גרשיים ('' / " / ’ / ״), מקף ורווחים כפולים.
 * כך "סא''ל", 'סא"ל' ו-"סאל" מזוהים כאותה דרגה.
 */
export function normalizeRank(rank: string | null | undefined): string {
  if (!rank) return ''
  return rank
    .replace(/['"׳״]/g, '')
    .replace(/[\s-]+/g, '')
    .trim()
}

const OFFICER_SET = new Set(
  [...OFFICER_RANKS, ...LEGACY_OFFICER_ALIASES].map(normalizeRank)
)
const SOLDIER_SET = new Set(SOLDIER_RANKS.map(normalizeRank))

export function isOfficerRank(rank: string | null | undefined): boolean {
  return OFFICER_SET.has(normalizeRank(rank))
}

/**
 * גזירת התפקיד מהדרגה ומיקום בעץ:
 * אין מעליו מפקד -> division_admin · דרגת קצין -> admin · אחרת -> instructor
 */
export function resolveRole(rank: string | null | undefined, isRoot: boolean): AppRole {
  if (isRoot) return 'division_admin'
  if (isOfficerRank(rank)) return 'admin'
  return 'instructor'
}

/**
 * מד יעילות יחסי (0–100) — ביחס לחונך המוביל בקבוצה.
 * מפקד המגמה אינו נכלל בחישוב (אין לו מד יעילות).
 */
export function computeRelativeEfficiency(trainingCount: number, maxCount: number): number {
  if (!trainingCount || trainingCount <= 0) return 0
  if (!maxCount || maxCount <= 0) return 0
  return Math.min(100, Math.round((trainingCount / maxCount) * 100))
}
