/**
 * קוד משתמש — מספר בלבד, נוצר אוטומטית, לא ניתן להזנה.
 *
 * 7 ספרות: 6 אקראיות + ספרת ביקורת (Luhn). למה ספרת ביקורת — כי הקוד
 * הזה ייקרא בקול ויוקלד בשטח. טעות בספרה אחת מזוהה לפני שהיא הופכת
 * ל"משתמש לא נמצא". זה אותו עיקרון כמו בתעודת זהות ובכרטיס אשראי.
 */

/** ספרת ביקורת Luhn עבור 6 הספרות הראשונות */
function luhnDigit(digits: string): string {
  let sum = 0
  let double = true // הספרה הימנית-ביותר של הגוף מוכפלת
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i])
    if (double) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    double = !double
  }
  return String((10 - (sum % 10)) % 10)
}

/** יצירת קוד חדש. הראשונה אינה 0 כדי שלא ייבלע בטבלאות ובאקסל. */
export function generateUserCode(): string {
  const first = 1 + Math.floor(Math.random() * 9)
  const rest = String(Math.floor(Math.random() * 100000)).padStart(5, '0')
  const body = `${first}${rest}`
  return body + luhnDigit(body)
}
