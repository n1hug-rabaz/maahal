/**
 * מסך הביניים של הכניסה.
 *
 * הבעיה שהוא פותר: בין לחיצת "כניסה" לבין ציור הדף היה מסך לבן ריק —
 * מבחינת המשתמש זה נראה כמו קריסה. כאן הלוגו מופיע מיד, והתוכן נכנס אחריו.
 *
 * הסדר מכוון: הילה נדלקת, הלוגו מתייצב, הטבעת נפתחת, הכיתוב עולה, ורק אז
 * הלוגו מתחיל לנשום. תנועה שקופצת לבמה בבת אחת מרגישה כמו הבזק.
 *
 * הכל ב-CSS ולכן מופיע לפני הידרציה, ו-`prefers-reduced-motion` מכבה הכל.
 */
export default function Splash({ label = 'טוען את המערכת' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="maal-splash relative grid min-h-[100dvh] place-items-center overflow-hidden bg-slate-50 px-6"
    >
      <span
        aria-hidden="true"
        className="maal-splash-halo pointer-events-none absolute size-[420px] rounded-full bg-[radial-gradient(circle,rgb(200_162_74/0.22),transparent_68%)]"
      />
      <div className="relative flex flex-col items-center gap-6">
        <div className="maal-splash-logo relative grid size-28 place-items-center">
          <div className="maal-splash-progress pointer-events-none absolute inset-0">
            <div className="maal-splash-rotor absolute inset-0">
              <svg aria-hidden="true" viewBox="0 0 100 100" className="size-full">
                <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="2.4" className="maal-splash-track text-slate-900/10" />
                <circle
                  cx="50"
                  cy="50"
                  r="46"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  className="maal-splash-arc text-[#C8A24A] [stroke-dasharray:289]"
                />
              </svg>
            </div>
          </div>
          <div className="maal-splash-face grid size-[86px] place-items-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" className="size-[62px] object-contain" />
          </div>
        </div>
        <p className="maal-splash-text text-sm font-semibold tracking-wide text-slate-600">{label}…</p>
      </div>
    </div>
  )
}
