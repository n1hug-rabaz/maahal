import Link from 'next/link'
import type { Metadata } from 'next'
import LegalShell from '@/components/legal/LegalShell'
import { createServerSupabase } from '@/lib/supabase/server'
import { PRIVACY_VERSION, PRIVACY_PHONE_FALLBACK } from '@/lib/privacy'

export const metadata: Metadata = {
  title: 'מדיניות פרטיות — מגמת הרבנות במא״ל',
  description: 'איזה מידע נשמר במערכת, לשם מה, מי רואה אותו ואיך פונים לבקשה בנושא מידע אישי.',
}

export const dynamic = 'force-dynamic'

/**
 * מדיניות פרטיות.
 *
 * העמוד ציבורי, אבל מספר הטלפון של המגמה מוצג רק למשתמש מחובר — כדי
 * שמספר נייד לא ייאסף מהאינטרנט. הדין מחייב דרכי פנייה; הן מופיעות
 * למשתמשי המערכת, שהם היחידים שהמידע שלהם נשמר כאן.
 */
export default async function PrivacyPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined }
}) {
  const embedded = searchParams?.embed === '1'
  const supabase = createServerSupabase()
  const { data: auth } = await supabase.auth.getUser()
  const signedIn = Boolean(auth?.user)

  // אותו מספר לכל המשתמשים המחוברים — הטלפון של המגמה עצמה
  const phone = PRIVACY_PHONE_FALLBACK

  return (
    <LegalShell
      title="מדיניות פרטיות"
      current="/privacy"
      embedded={embedded}
      meta={
        <>
          עדכון אחרון: 21/10/2026 · גרסה{' '}
          <span dir="ltr" className="font-mono">{PRIVACY_VERSION}</span>
        </>
      }
    >
      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">1. מי אחראי על המידע</h2>
        <p className="text-sm text-slate-700 leading-7">
          מגמת הרבנות במא״ל היא הגורם שאחראי על המידע במערכת הזו. המערכת משמשת את המגמה
          לניהול אימונים, שיבוץ אנשי סגל, לומדות ומבחנים. היא אינה פתוחה לציבור — רק
          משתמשים שהונפקו להם קוד משתמש וסיסמה יכולים להיכנס.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">2. איזה מידע נשמר</h2>
        <ul className="text-sm text-slate-700 leading-7 list-disc pr-5 space-y-1">
          <li><strong>פרטי זיהוי:</strong> שם מלא, קוד משתמש, דרגה, תפקיד צבאי, סימול יחידה ושם הבסיס.</li>
          <li><strong>פרטי קשר:</strong> מספר טלפון, כפי שנמסר על ידי המגמה.</li>
          <li><strong>שיוך פיקודי:</strong> מי המפקד של כל חייל, לצורך בניית העץ והרשאות הצפייה.</li>
          <li><strong>אימונים:</strong> בקשות אימון שהגשת, מקום וגזרה, מועדים, סטטוס, אישור או דחייה, שיבוצים של קצינים וחונכים, ומשוב על האימון.</li>
          <li><strong>לומדות:</strong> איזה פרק הושלם, ציון מבחן, והאם עבר.</li>
          <li><strong>התראות:</strong> תוכן ההודעות שנשלחו לך במערכת, ומנוי להתראות דחיפה בדפדפן אם הפעלת אותו.</li>
          <li><strong>איפוס סיסמה:</strong> בקשה לאיפוס, מספר טלפון שצוין בה והערה אם נכתבה.</li>
          <li><strong>תיעוד אישור מסמכים:</strong> הגרסה של מסמכי המערכת שאישרת, המועד שבו אישרת, וכתובת ה-IP שממנה ניתן האישור — לצורך הוכחת הקבלה.</li>
        </ul>
        <p className="text-sm text-slate-700 leading-7 mt-3">
          אין במערכת נתוני בריאות, נתונים פיננסיים, ולא נאסף מיקום מדויק.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">3. לשם מה המידע משמש</h2>
        <ul className="text-sm text-slate-700 leading-7 list-disc pr-5 space-y-1">
          <li>ניהול בקשות אימון, אישורן ושיבוץ אנשי סגל אליהן.</li>
          <li>הצגת המידע לאדם הנכון לפי תפקידו — חייל רואה את המידע שלו, מפקד רואה את חייליו.</li>
          <li>מעקב אחרי למידה: התקדמות בפרקים, ציוני מבחנים ומשוב על אימונים.</li>
          <li>שליחת התראות על אישור, שיבוץ, תזכורת או איפוס סיסמה.</li>
          <li>תיעוד היסטורי של האימונים שהמגמה העבירה.</li>
          <li>תיעוד קבלת מסמכי המערכת על ידי המשתמש, לצורכי בקרה משפטית.</li>
        </ul>
        <p className="text-sm text-slate-700 leading-7 mt-3">
          המידע אינו משמש לדיוור פרסומי, אינו נמכר, ואינו מועבר לגורם אחר.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">4. מי רואה את המידע</h2>
        <ul className="text-sm text-slate-700 leading-7 list-disc pr-5 space-y-1">
          <li>כל משתמש רואה את המידע של עצמו.</li>
          <li>מפקד רואה את החיילים שתחתיו, ואת האימונים שהוא שיבץ או אישר.</li>
          <li>קצין וחונך רואים את האימונים ששובצו אליהם.</li>
          <li>מגמת הרבנות ומפקד המגמה רואים את כלל הנתונים, לצורך ניהול המגמה.</li>
        </ul>
        <p className="text-sm text-slate-700 leading-7 mt-3">
          הגישה נאכפת בשרת ובמדיניות הגישה של בסיס הנתונים — לא בהסתרה במסך.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">5. היכן המידע נשמר וכמה זמן</h2>
        <p className="text-sm text-slate-700 leading-7">
          המידע נשמר בבסיס נתונים מנוהל של Supabase באזור פרנקפורט שבאיחוד האירופי,
          והמערכת עצמה מתארחת ב-Vercel. המידע נשמר ללא הגבלת זמן, משום שהמערכת משמשת
          תיעוד פנימי של אימוני המגמה. מידע שאינו נדרש עוד לצורכי התיעוד — נמחק לבקשה.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">6. הזכויות שלך ודרכי פנייה</h2>
        <p className="text-sm text-slate-700 leading-7">
          ניתן לפנות בבקשה לעיין במידע שנשמר עליך, לתקן מידע שגוי, או לבקש את מחיקתו.
          הפנייה נבדקת על ידי המגמה, והמחיקה מתבצעת על ידי ממונה המערכת.
        </p>
        {signedIn ? (
          <p className="text-sm text-slate-700 leading-7 mt-2">
            <strong>טלפון המגמה לפניות בנושא מידע אישי:</strong>{' '}
            <span dir="ltr" className="font-mono">{phone}</span>
          </p>
        ) : (
          <p className="text-sm text-slate-700 leading-7 mt-2">
            מספר הטלפון לפניות מוצג למשתמשים מחוברים בתוך המערכת, כדי שלא ייאסף על ידי
            גורמים אוטומטיים מהאינטרנט. לאחר הכניסה, העמוד הזה מציג אותו.
          </p>
        )}
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">7. עוגיות ומעקב</h2>
        <p className="text-sm text-slate-700 leading-7">
          המערכת משתמשת בשתי עוגיות, שתיהן הכרחיות לתפעול ואבטחה. אין בהן כלי אנליטיקה,
          אין פיקסלים של רשתות פרסום, אין דיוור ואין תשלומים. כל הגופנים והתמונות
          נטענים מהשרת של המערכת עצמה.
        </p>
        <ul className="text-sm text-slate-700 leading-7 list-disc pr-5 space-y-1 mt-2">
          <li>
            <strong>עוגיית התחברות</strong> — מחזיקה את הסשן של המשתמש המחובר. נמחקת בניתוק
            או בסגירת הדפדפן.
          </li>
          <li>
            <strong>עוגיית פעילות</strong> — חותמת זמן של הפעילות האחרונה,
            שנדרשת כדי לנתק משתמש שלא היה פעיל 12 שעות. אינה מזהה אדם, אינה נשלחת לגורם אחר,
            ותוקפה 30 יום.
          </li>
        </ul>
        <p className="text-sm text-slate-700 leading-7 mt-2">
          שתי העוגיות הכרחיות ולכן אינן טעונות הסכמה נפרדת; הן מוצגות כאן לשקיפות מלאה.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">8. אבטחת המידע</h2>
        <p className="text-sm text-slate-700 leading-7">
          הגישה למידע מוגנת לפי תפקיד, הנתונים אינם נגישים מהדפדפן ישירות, והפעולות
          הרגישות מתבצעות בפונקציות מאובטחות בשרת. סיסמאות אינן נשמרות במערכת בקריא,
          אינן מוצגות למנהלי המערכת לאחר יצירת החשבון, ואינן נשמרות בדפדפן. במקרה של
          אירוע אבטחה המגמה תעדכן את המשתמשים הרלוונטיים.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">9. עדכונים למדיניות</h2>
        <p className="text-sm text-slate-700 leading-7">
          המדיניות מתעדכנת כשמתווסף סוג מידע חדש או משתנה אופן השימוש. בכל עדכון עולה
          מספר הגרסה, והמשתמשים מתבקשים לאשר את הגרסה החדשה בכניסה הבאה. האישור נרשם
          במערכת יחד עם הגרסה והמועד.
        </p>
        <p className="text-sm text-slate-700 leading-7 mt-2">
          שאלות על המדיניות ניתן להפנות למגמה; המסמכים הנלווים זמינים כאן:
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-4">
          <Link href="/terms" className="text-blue-700 text-sm underline underline-offset-2 min-h-[44px] inline-flex items-center">
            תנאי השימוש
          </Link>
          <Link href="/accessibility" className="text-blue-700 text-sm underline underline-offset-2 min-h-[44px] inline-flex items-center">
            הצהרת הנגישות
          </Link>
        </div>
      </section>
    </LegalShell>
  )
}
