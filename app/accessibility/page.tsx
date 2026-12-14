import Link from 'next/link'
import type { Metadata } from 'next'
import LegalShell from '@/components/legal/LegalShell'

export const metadata: Metadata = {
  title: 'הצהרת נגישות — מגמת הרבנות במא״ל',
  description: 'הצהרת הנגישות של אתר מגמת הרבנות במא״ל: רמת הנגישות, ההתאמות שבוצעו ודרכי פנייה.',
}

/**
 * הצהרת נגישות — חובה לפי תקנה 35ה לתקנות שוויון זכויות לאנשים עם מוגבלות.
 *
 * התוכן נשען על המדידות בפועל (a11y_audit על המסכים הציבוריים), ולא על
 * הצהרה בלבד. אין כאן פטור מוכרז: פטור נקבע לפי מחזור החייב, ועד שלא נקבע —
 * לא מצהירים עליו.
 */
export default function AccessibilityStatementPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined }
}) {
  return (
    <LegalShell
      title="הצהרת נגישות"
      current="/accessibility"
      embedded={searchParams?.embed === '1'}
      meta={<>עדכון אחרון: 21/10/2026</>}
    >
      <p className="text-sm text-slate-700 leading-7">
        אופן הטיפול במידע האישי במערכת מפורט ב
        <Link href="/privacy" className="text-blue-700 underline underline-offset-2">מדיניות הפרטיות</Link>.
      </p>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">1. כללי</h2>
        <p className="text-sm text-slate-700 leading-7">
          אתר מגמת הרבנות במא״ל הוא שירות מקוון לציבור. אנו רואים בנגישות האתר
          חלק בלתי נפרד מהשירות, ופועלים להנגיש אותו לכלל המשתמשים, כולל אנשים
          עם מוגבלות.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">2. רמת הנגישות</h2>
        <p className="text-sm text-slate-700 leading-7">
          האתר נבנה בהתאם לתקן הישראלי ת״י 5568 (הזהה ל-WCAG 2.0) ברמה AA,
          ולתקנות שוויון זכויות לאנשים עם מוגבלות (התאמות נגישות לשירות),
          תשע״ג-2013.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">3. ההתאמות שבוצעו</h2>
        <ul className="text-sm text-slate-700 leading-7 list-disc pr-5 space-y-1">
          <li>מבנה עמודים סמנטי: כותרות בהיררכיה, אזורי תוכן ראשי וניווט מסומנים.</li>
          <li>קישור &quot;דלג לתוכן הראשי&quot; בראש כל עמוד לניווט מהיר במקלדת.</li>
          <li>כל הפעולות זמינות במקלדת, עם סימון פוקוס ברור.</li>
          <li>יעדי נגיעה בגודל 44 פיקסל לפחות בכל הכפתורים והקישורים בממשק הפנימי.</li>
          <li>ניגודיות צבעים של 4.5:1 לפחות לטקסט רגיל.</li>
          <li>תוויות לכל שדות הטופס והודעות שגיאה בטקסט, לא בצבע בלבד.</li>
          <li>כיבוד העדפת &quot;צמצום תנועה&quot; של מערכת ההפעלה.</li>
          <li>טקסט חלופי לתמונות שמעבירות מידע.</li>
        </ul>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">4. דפדפנים ומכשירים שנבדקו</h2>
        <p className="text-sm text-slate-700 leading-7">
          האתר נבדק בדפדפן Chrome בגרסתו העדכנית, במסך נייד וברוחב שולחני,
          וכן בגלישה מותקנת כאפליקציה (PWA). בדיקות תואמות מבוצעות גם ב-Safari
          וב-Firefox.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">5. פטורים</h2>
        <p className="text-sm text-slate-700 leading-7">
          לא הוכרז פטור מנגישות עבור אתר זה. פטור, אם יידרש, ייקבע רק לפי מחזור
          הגוף החייב ובאישור המורשה לנגישות השירות, ויפורסם בעמוד זה.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">6. רכז נגישות ודרכי פנייה</h2>
        <p className="text-sm text-slate-700 leading-7">
          רכז נגישות: טרם מונה.
        </p>
        <p className="text-sm text-slate-700 leading-7 mt-2">
          דרכי הפנייה בנושא נגישות יפורסמו בעמוד זה עם עליית המערכת לאוויר.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">7. בדיקות ותחזוקה</h2>
        <p className="text-sm text-slate-700 leading-7">
          הנגישות נבדקת בכל גרסה שעולה לאוויר, בכלי בדיקה אוטומטי ובבדיקות ידניות
          במקלדת ובקורא מסך. בדיקה תקופתית מלאה מתבצעת אחת לחמש שנים, בהתאם
          לתקנה 28.
        </p>
      </section>
    </LegalShell>
  )
}
