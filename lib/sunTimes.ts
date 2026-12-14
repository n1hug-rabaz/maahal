import { getTimes } from 'suncalc'

const LAT = 31.7683  // Jerusalem
const LNG = 35.2137
const TZ = 'Asia/Jerusalem'

/**
 * חלקי התאריך והשעה בירושלים, ללא תלות באזור הזמן של המחשב שמריץ את הקוד.
 *
 * זה מה שמנע אי־התאמה בין השרת ללקוח: השרת רץ ב-UTC והדפדפן בשעון ישראל,
 * ולכן חישוב לפי `new Date(...)` מקומי נתן "בוקר טוב" מול "צהריים טוב"
 * ושגיאת hydration בכל טעינה.
 */
function jerusalemParts(date: Date) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  })
  const p: Record<string, string> = {}
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value
  return {
    y: Number(p.year), m: Number(p.month), d: Number(p.day),
    h: Number(p.hour), min: Number(p.minute),
  }
}

export function getSunTimes(date: Date = new Date()) {
  try {
    const times = getTimes(date, LAT, LNG)
    const sunsetTime = times.sunset || new Date()
    const nightfall = new Date(sunsetTime.getTime() + 42 * 60 * 1000)
    // חצות היום: אמצע היום האמיתי, ולא 12:00 בשעון מקומי — כדי שלא יהיה
    // תלוי באזור הזמן של השרת
    const chatzot = times.solarNoon
      || new Date(((times.sunrise?.getTime() ?? date.getTime()) + sunsetTime.getTime()) / 2)
    return { ...times, nightfall, chatzot }
  } catch {
    const { y, m, d, h } = jerusalemParts(date)
    const noon = new Date(Date.UTC(y, m - 1, d, 12))
    return {
      sunrise: null, sunset: null, dawn: null, dusk: null,
      nightfall: null, chatzot: noon, solarNoon: null, nadir: null,
      // שומרים גם את השעה בירושלים לשימושים עתידיים
      jerusalemHour: h,
    }
  }
}

/**
 * תקופת היום לברכה.
 *
 * הגבולות אינם רק שמש: "לילה" מתחיל ב-23:00 ולא בצאת הכוכבים. ב-19:00
 * אחרי שקיעה עדיין מברכים "ערב טוב" — "לילה טוב" הוא פרידה, לא ברכה.
 * לכן היום מחושב לפי שעון ירושלים, והשמש קובעת רק את המעבר בוקר/צהריים.
 */
export function getGreeting(): string {
  const t = getSunTimes()
  const { h } = jerusalemParts(new Date())
  if (!t.sunrise || !t.sunset) {
    return h >= 5 && h < 12 ? 'בוקר' : h < 17 ? 'צהריים' : h < 23 ? 'ערב' : 'לילה'
  }
  const now = new Date()
  if (now >= t.sunrise && now < t.sunset) {
    return now < t.chatzot ? 'בוקר' : 'צהריים'
  }
  // אחרי שקיעה: ערב עד 23:00, ולילה בין 23:00 ל-05:00 — גם אחרי חצות
  if (now >= t.sunset && h >= 5 && h < 23) {
    return 'ערב'
  }
  // לפני הזריחה, או אחרי 23:00
  return h >= 5 && h < 12 ? 'בוקר' : 'לילה'
}

/**
 * הברכה המלאה כפי שהיא מוצגת למשתמש.
 *
 * למה לא פשוט `${g} טוב`: "ערב" הוא שם עצם, ובלי "טוב" הוא נראה כמו מילה
 * קטועה — וזה בדיוק מה שנראה שבור במסך הבית. לכל תקופה יש את הניסוח שלה,
 * כולל "צהריים טובים" ברבים.
 */
export function getGreetingFull(): string {
  switch (getGreeting()) {
    case 'בוקר':
      return 'בוקר טוב'
    case 'צהריים':
      return 'צהריים טובים'
    case 'ערב':
      return 'ערב טוב'
    default:
      return 'לילה טוב'
  }
}

export function formatDateHebrew(date: Date = new Date()): string {
  const days = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
  const { y, m, d } = jerusalemParts(date)
  // יום בשבוע לפי התאריך בירושלים, בלי תלות בשעון השרת
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d)}/${pad(m)}/${y} • ${days[dow]}`
}
