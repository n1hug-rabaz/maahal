/**
 * לוח החגים — מחושב, לא כתוב.
 *
 * הרשימה הייתה מקובעת לשנים 2024–2026, וכללה גם את חול המועד. התוצאה:
 * בשנת 2027 המערכת לא הייתה חוסמת כלום, ובחוה״מ אי אפשר היה לקבוע אימון
 * למרות שמותר. לכן החישוב כאן נגזר מהתאריך העברי עצמו — תקף לכל שנה.
 *
 * מה חסום: ערב החג ויום החג בלבד.
 * מה פתוח: חול המועד (סוכות ופסח), כמו בכל יום אחר.
 */

/** יום בחודש העברי, לפי שעון ישראל */
function hebrewDay(date: Date): { month: string; day: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('he-IL-u-ca-hebrew-nu-latn', {
      day: 'numeric',
      month: 'long',
      timeZone: 'Asia/Jerusalem',
    }).formatToParts(date)
    const month = parts.find((p) => p.type === 'month')?.value || ''
    const day = Number(parts.find((p) => p.type === 'day')?.value || 0)
    if (!month || !day) return null
    return { month, day }
  } catch {
    return null
  }
}

/**
 * הימים שבהם לא מאמנים — ערב חג ויום החג.
 * המפתח הוא החודש העברי והמספר בתוכו, ולכן אינו תלוי בשנה.
 */
const BLOCKED: Record<string, Record<number, string>> = {
  אלול: { 29: 'ערב ראש השנה' },
  תשרי: {
    1: 'ראש השנה',
    2: 'ראש השנה',
    9: 'ערב יום כיפור',
    10: 'יום כיפור',
    14: 'ערב סוכות',
    15: 'סוכות',
    21: 'ערב שמחת תורה',
    22: 'שמחת תורה',
  },
  ניסן: {
    14: 'ערב פסח',
    15: 'פסח',
    20: 'ערב שביעי של פסח',
    21: 'שביעי של פסח',
  },
  // ICU מחזיר "סיוון" — שתי הצורות ממופות לאותה שורה
  סיון: {
    5: 'ערב שבועות',
    6: 'שבועות',
  },
}

/** שם החג אם התאריך חסום, אחרת null */
const MONTH_ALIASES: Record<string, string> = { סיוון: 'סיון' }

export function getHolidayName(date: Date): string | null {
  const h = hebrewDay(date)
  if (!h) return null
  const month = MONTH_ALIASES[h.month] || h.month
  return BLOCKED[month]?.[h.day] || null
}

/**
 * האם התאריך כשר לקביעת אימון.
 * מחזיר את הסיבה כשלא ניתן (תאריך שעבר, שישי, שבת, חג), או null כשכן.
 * ההשוואה לפי התאריך המקומי במכשיר — לא UTC, שהזיז יום בישראל.
 */
export function trainingDateIssue(dateStr: string): string | null {
  if (!dateStr) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return 'תאריך לא תקין'
  const date = new Date(y, m - 1, d)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (date < today) return 'לא ניתן לקבוע אימון בתאריך שעבר'
  const holiday = getHolidayName(date)
  if (holiday) return `לא ניתן לקבוע אימון ב${holiday}`
  const day = date.getDay()
  if (day === 5) return 'לא ניתן לקבוע אימון ביום שישי'
  if (day === 6) return 'לא ניתן לקבוע אימון בשבת'
  return null
}

/** האם השעה כבר עברה, כאשר מדובר בתאריך של היום. */
export function isTimeInPast(dateStr: string, hhmm: string): boolean {
  if (!dateStr || !hhmm) return false
  const [y, m, d] = dateStr.split('-').map(Number)
  const now = new Date()
  if (now.getFullYear() !== y || now.getMonth() !== m - 1 || now.getDate() !== d) return false
  const [h, min] = hhmm.split(':').map(Number)
  return h * 60 + min <= now.getHours() * 60 + now.getMinutes()
}
