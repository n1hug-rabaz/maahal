import Link from 'next/link'
import type { Metadata } from 'next'
import LegalShell from '@/components/legal/LegalShell'
import { PRIVACY_VERSION } from '@/lib/privacy'

export const metadata: Metadata = {
  title: 'תנאי שימוש — מגמת הרבנות במא״ל',
  description: 'למי המערכת מיועדת, מה מותר ומה אסור בשימוש בה, ומי אחראי על התוכן.',
}

/** תנאי שימוש — קצר ומעשי. המערכת פנימית, ולכן העיקר הוא כללי התנהגות. */
export default function TermsPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined }
}) {
  return (
    <LegalShell
      title="תנאי שימוש"
      current="/terms"
      embedded={searchParams?.embed === '1'}
      meta={<>עדכון אחרון: 21/10/2026</>}
    >
      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">1. למי המערכת מיועדת</h2>
        <p className="text-sm text-slate-700 leading-7">
          המערכת משמשת את מגמת הרבנות במא״ל ואת המשתמשים שהונפקו להם פרטי כניסה.
          אין בה הרשמה עצמית, והגישה מותנית בחשבון פעיל.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">2. אחריות על פרטי הכניסה</h2>
        <p className="text-sm text-slate-700 leading-7">
          קוד המשתמש והסיסמה אישיים ואינם ניתנים להעברה. אסור למסור אותם לאחר או לשמור
          אותם במקום גלוי. יש להחליף את הסיסמה הראשונית בכניסה הראשונה.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">3. מה אסור לעשות</h2>
        <ul className="text-sm text-slate-700 leading-7 list-disc pr-5 space-y-1">
          <li>להעתיק או להוציא מהמערכת מידע על משתמשים אחרים.</li>
          <li>להזין מידע כוזב בבקשות אימון או במשובים.</li>
          <li>לנסות לעקוף הרשאות או לגשת למסך שאינו מיועד לתפקידך.</li>
          <li>להשתמש במערכת שלא למטרות המגמה.</li>
        </ul>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">4. תוכן המערכת</h2>
        <p className="text-sm text-slate-700 leading-7">
          תכני הלומדות, המבחנים וחומרי ההדרכה שייכים למגמת הרבנות במא״ל ולגורמים
          שהתירו את השימוש בהם. אין להפיץ אותם מחוץ למסגרת האימונים.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">5. זמינות ותקלות</h2>
        <p className="text-sm text-slate-700 leading-7">
          המגמה שואפת לזמינות מלאה, אך ייתכנו הפסקות לתחזוקה או תקלות. תקלה או התנהגות
          חריגה — מדווחים למגמה, ולא מנסים לתקן לבד.
        </p>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">6. פרטיות</h2>
        <p className="text-sm text-slate-700 leading-7">
          השימוש במערכת כפוף למדיניות הפרטיות, גרסה{' '}
          <span dir="ltr" className="font-mono">{PRIVACY_VERSION}</span>. היא מפרטת איזה
          מידע נשמר, לשם מה ומי רואה אותו.
        </p>
        <Link
          href="/privacy"
          className="mt-2 inline-flex items-center min-h-[44px] text-blue-700 text-sm underline underline-offset-2"
        >
          מדיניות הפרטיות
        </Link>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-lg font-bold text-slate-900 mb-2">7. אישור המסמכים בכניסה</h2>
        <p className="text-sm text-slate-700 leading-7">
          בכניסה הראשונה למערכת, ובכל עדכון של אחד המסמכים, מוצג למשתמש חלון יידוע
          שמרכז את מדיניות הפרטיות, את תנאי השימוש האלה ואת הצהרת הנגישות. הלחיצה על
          כפתור האישור מהווה אישור משפטי מחייב לכך שהמשתמש קרא את שלושת המסמכים,
          הבין אותם ומסכים להם. האישור נרשם במערכת יחד עם גרסת המסמך והמועד.
        </p>
        <p className="text-sm text-slate-700 leading-7 mt-2">
          ידוע למשתמש כי חובתו לקרוא את המסמכים במלואם לפני האישור, וכי אין באישור
          כדי לפטור אותו מאחריות לשימוש שנעשה בחשבונו.
        </p>
      </section>
    </LegalShell>
  )
}
