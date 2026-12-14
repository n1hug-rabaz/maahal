/** שלד לרשימת אימונים — גובהה של כרטיס אמיתי, כדי שלא תהיה קפיצה בהחלפה. */
export default function Loading() {
  return (
    <div className="max-w-3xl mx-auto animate-pulse space-y-3" aria-busy="true">
      <div className="h-7 w-44 rounded-lg bg-slate-200/70" />
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-10 w-24 rounded-xl bg-slate-200/50" />)}
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-[132px] rounded-2xl bg-slate-200/50" />
      ))}
    </div>
  )
}
