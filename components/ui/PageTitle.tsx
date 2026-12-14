/**
 * כותרת המסך: קובייה אפורה עם קו זהב מתחת לכותרת.
 *
 * זה העיצוב של כל מסך ראשי במערכת. רכיב אחד — כדי שכל המסכים ייראו זהים
 * ולא יהיו שלוש גרסאות של אותו עיצוב.
 */
export default function PageTitle({
  children,
  action,
}: {
  children: React.ReactNode
  /** פעולה בתוך הקובייה, למשל כפתור הוספה. מוצג משמאל בכותרת */
  action?: React.ReactNode
}) {
  return (
    <div className="relative bg-slate-100 rounded-2xl border border-slate-300 shadow-sm px-4 py-3 mb-5">
      <h1
        className="text-2xl sm:text-3xl font-bold text-slate-900 text-center"
        style={{ fontFamily: "'Noto Serif Hebrew', 'Georgia', serif" }}
      >
        {children}
      </h1>
      <div
        className="h-px bg-gradient-to-r from-transparent via-yellow-500 to-transparent mx-auto mt-2"
        style={{ width: '70%' }}
      ></div>
      {action && (
        <div className="mt-3 sm:mt-0 sm:absolute sm:left-3 sm:top-1/2 sm:-translate-y-1/2">
          {action}
        </div>
      )}
    </div>
  )
}
