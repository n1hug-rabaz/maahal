/**
 * ניווט: איפה קישור באמת מוביל, ומתי הוא נחשב פעיל.
 *
 * "דוחות" הוא יעד אחד עם תשעה מסכים, והקישור שלו מצביע על דוח האימונים.
 * הקוד הקודם השווה ל-'/reports' בעוד שהקישור עצמו הוא '/reports/trainings',
 * ולכן ההדגשה נפלה בכל דוח אחר, ולחיצה החזירה תמיד לאימונים.
 *
 * שני הכללים שהתבקשו:
 *   · ההדגשה נשארת על "דוחות" בכל מסך שתחת /reports.
 *   · לחיצה על "דוחות" כשכבר נמצאים בדוחות לא מזיזה את המשתמש;
 *     הכניסה הראשונה היא זו שמובילה לאימונים.
 */

/** קישור שמייצג אזור שלם: הלחיצה עליו אמורה להישאר במקום כשכבר באזור */
const SECTIONS: Record<string, string> = {
  '/reports/trainings': '/reports',
}

const sectionOf = (href: string): string => SECTIONS[href] ?? href

export function navHref(href: string, pathname: string): string {
  const section = sectionOf(href)
  const insideSection = pathname === section || pathname.startsWith(`${section}/`)
  if (section !== href && insideSection) return pathname
  return href
}

/** האם הפריט נחשב פעיל — גם בכל עמודי המשנה של האזור */
export function isNavActive(href: string, pathname: string): boolean {
  const section = sectionOf(href)
  return (
    pathname === section ||
    pathname.startsWith(`${section}/`) ||
    pathname === href ||
    pathname.startsWith(`${href}/`)
  )
}
