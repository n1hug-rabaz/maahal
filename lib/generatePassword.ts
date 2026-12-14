/**
 * סיסמה ראשונית אקראית.
 *
 * למה לא להשתמש בקוד המשתמש כסיסמה: הקוד הוא מזהה גלוי — הוא מופיע ברשומות,
 * מוקרא בטלפון ומועבר בהודעות. סיסמה זהה לו הופכת את החשבון לפתוח לכל מי
 * שראה את הקוד. לכן הסיסמה נוצרת בנפרד, אקראית, ונמסרת למשתמש פעם אחת.
 *
 * הכללים: 8 תווים, אותיות וספרות, בלי תווים דומים שאפשר להתבלבל בהם
 * (0/O, 1/l/I) — כי הסיסמה הזו מוקראת ומועתקת, לא נשמרת בסיסמה.
 */

const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ'
const DIGITS = '23456789'
const ALL = LETTERS + DIGITS

export function generatePassword(length = 8): string {
  const out: string[] = []
  const bytes = new Uint32Array(length)
  crypto.getRandomValues(bytes)

  // תו ראשון וספרה אחת לפחות — כדי שלא ייווצר רצף אותיות בלבד
  out.push(LETTERS[bytes[0] % LETTERS.length])
  out.push(DIGITS[bytes[1] % DIGITS.length])
  for (let i = 2; i < length; i++) out.push(ALL[bytes[i] % ALL.length])
  return out.join('')
}
