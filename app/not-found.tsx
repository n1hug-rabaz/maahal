import Link from 'next/link'

/**
 * דף 404 — מוצג לכל כתובת שאינה קיימת.
 *
 * ברירת המחדל של Next היא דף אנגלי לבן; כאן הוא מוצג בשפה ובשפה העיצובית
 * של המערכת, עם דרך חזרה ברורה ויעד נגיעה תקין.
 */
export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6">
      <main id="main-content" className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
        <p className="text-5xl font-black text-slate-300 tabular-nums mb-2">404</p>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">הדף לא נמצא</h1>
        <p className="text-sm text-slate-600 leading-6 mb-6">
          הכתובת שאליה הגעת אינה קיימת, או שהדף הועבר למקום אחר.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition-colors"
          >
            חזרה לאזור האישי
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            לעמוד הבית
          </Link>
        </div>
      </main>
    </div>
  )
}
