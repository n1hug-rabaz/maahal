/**
 * תאריך בפורמט dd/mm/yyyy — מקור אמת יחיד לכל תאריך שמוצג במערכת.
 *
 * שתי נקודות שחשוב להבין:
 *
 * 1. הפורמט שנשמר בטופס הוא YYYY-MM-DD, ולכן מפרסרים אותו ידנית ולא דרך
 *    Date. new Date('2026-10-20') מפורש כחצות UTC, ובאזור זמן אחר זה
 *    היה מזיז את היום.
 *
 * 2. התאריך הזה חייב להיות עטוף ב-<span dir="ltr"> במקום שבו הוא מוצג.
 *    בתוך עמוד RTL, המשך "20/10/2026" מוצג הפוך. זה מה שהמשתמש רואה
 *    בפועל, ולכן אי אפשר להסתמך על המחרוזת לבדה.
 */
export function formatDateDMY(value?: string | null): string {
  if (value === null || value === undefined) return ''

  const raw = String(value).trim()
  if (!raw) return ''

  // הפורמט שנשמר בטופס: YYYY-MM-DD (לפעמים עם שעה אחריו)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`

  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw

  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}


/**
 * היום לפי השעון המקומי של המכשיר, בפורמט YYYY-MM-DD.
 *
 * אסור להשתמש ב-toISOString() לזה: הוא מחזיר את התאריך ב-UTC, ובשעות הלילה
 * בישראל זה עדיין היום הקודם — ואז תאריך שעבר נחשב להיום.
 */
export function todayLocalISO(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
}

/**
 * כמה זמן הבקשה ממתינה — "ממתין 5 שעות" / "ממתין 3 ימים".
 * מוצג על כרטיס בקשה שטרם אושרה, כדי שההמתנה תהיה נראית ולא נסתרת.
 */
export function waitingLabel(createdAt: string | null | undefined): string | null {
  if (!createdAt) return null
  const started = Date.parse(createdAt)
  if (Number.isNaN(started)) return null
  const hours = Math.floor((Date.now() - started) / 3_600_000)
  if (hours < 0) return null
  if (hours < 1) return 'ממתין פחות משעה'
  if (hours < 24) return `ממתין ${hours} שעות`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'ממתין יום'
  if (days < 30) return `ממתין ${days} ימים`
  const months = Math.floor(days / 30)
  return months === 1 ? 'ממתין חודש' : `ממתין ${months} חודשים`
}
