import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import SkipLink from '@/components/layout/SkipLink'

/**
 * מעטפת אחידה לשלושת המסמכים המשפטיים — מדיניות פרטיות, תנאי שימוש
 * והצהרת נגישות.
 *
 * הסיבה לרכיב אחד: שלושת המסמכים חייבים להיראות אותו דבר — אותו כותרת,
 * אותו מיקום של כפתור ההתחברות, אותם קישורי תחתית ואותו משפט עדכון.
 * כשכל עמוד כותב את המעטפת בעצמו, הם נפרדים זה מזה אחרי שני שינויים.
 */

const DOCS = [
  { href: '/privacy', label: 'מדיניות פרטיות' },
  { href: '/terms', label: 'תנאי שימוש' },
  { href: '/accessibility', label: 'הצהרת נגישות' },
] as const

export default function LegalShell({
  title,
  meta,
  current,
  children,
  embedded = false,
}: {
  title: string
  /** שורת העדכון מתחת לכותרת — גרסה ותאריך */
  meta: ReactNode
  /** הנתיב של המסמך הנוכחי — מסומן בקישורי התחתית */
  current: string
  children: ReactNode
  /** המסמך מוצג בתוך חלון במערכת — בלי הדר ותחתית של אתר */
  embedded?: boolean
}) {
  return (
    <div className="min-h-screen bg-slate-50">
      {!embedded && <SkipLink />}
      {!embedded && <header className="bg-slate-800 border-b border-slate-700">
        <nav aria-label="ניווט ראשי" className="max-w-3xl mx-auto px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* התחברות מימין, ומימינו הלוגו והשם */}
            <Link
              href="/login"
              className="inline-flex items-center min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold shrink-0"
            >
              התחברות
            </Link>
            <span className="flex items-center gap-2 min-w-0">
              <Image src="/logo.png" alt="לוגו מגמת הרבנות במא״ל" width={36} height={36} className="h-9 w-9 object-contain shrink-0" />
              <Link href="/" className="text-yellow-500 font-bold text-sm sm:text-base min-h-[44px] inline-flex items-center truncate">
                מגמת הרבנות במא״ל
              </Link>
            </span>
          </div>
        </nav>
      </header>}

      <main id="main-content" className="max-w-3xl mx-auto px-6 py-10">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">{title}</h1>
        <p className="text-sm text-slate-600 mb-8">{meta}</p>

        <div className="space-y-6">{children}</div>

        <nav aria-label="מסמכים נוספים" className="mt-8 flex flex-wrap items-center gap-4">
          {DOCS.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              aria-current={d.href === current ? 'page' : undefined}
              className={`text-sm underline underline-offset-2 min-h-[44px] inline-flex items-center ${
                d.href === current ? 'text-slate-900 font-bold' : 'text-slate-700'
              }`}
            >
              {d.label}
            </Link>
          ))}
        </nav>

        <p className="text-xs text-slate-600 mt-8">
          ההצהרה עודכנה לאחרונה ב־21/10/2026 ומתייחסת למצב האתר במועד זה.
        </p>
      </main>

      {!embedded && <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-3xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">{'© כל הזכויות שמורות למגמת הרבנות במא״ל'}</p>
          <nav aria-label="קישורי תחתית" className="flex items-center gap-4">
            <Link href="/" className="text-sm text-slate-700 underline underline-offset-2 min-h-[44px] inline-flex items-center">
              חזרה לדף הנחיתה
            </Link>
            <Link href="/login" className="text-sm text-slate-700 underline underline-offset-2 min-h-[44px] inline-flex items-center">
              חזרה לכניסה
            </Link>
          </nav>
        </div>
      </footer>}
    </div>
  )
}
