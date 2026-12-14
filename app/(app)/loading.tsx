/**
 * שלד טעינה לתוכן בלבד.
 *
 * יושב בתוך המעטפת, ולכן ההדר, הפעמון והניווט נשארים על המסך בזמן שהדף
 * נטען — אין פריים לבן ואין קפיצת פריסה. הגבהים שמרניים כדי שהתוכן
 * שיגיע לא יזיז את מה שכבר מוצג.
 */
export default function AppLoading() {
  return (
    <div className="animate-pulse space-y-3" aria-busy="true" aria-live="polite">
      <div className="h-8 w-40 rounded-lg bg-slate-200/70" />
      <div className="h-4 w-64 rounded bg-slate-200/50" />
      <div className="h-28 rounded-2xl bg-slate-200/50" />
      <div className="h-28 rounded-2xl bg-slate-200/50" />
    </div>
  )
}
