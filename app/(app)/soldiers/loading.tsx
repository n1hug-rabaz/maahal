/** שלד לרשת חיילים — קוביות בריבוע, כמו הכרטיסים האמיתיים. */
export default function Loading() {
  return (
    <div className="animate-pulse" aria-busy="true">
      <div className="h-16 rounded-2xl bg-slate-200/50 mb-3" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="aspect-square rounded-2xl bg-slate-200/50" />
        ))}
      </div>
    </div>
  )
}
