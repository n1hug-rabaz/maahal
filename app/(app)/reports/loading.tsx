/** שלד לדוחות — כרטיסיות מעל גרף בגובה סביר. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-3" aria-busy="true">
      <div className="h-11 w-full rounded-2xl bg-slate-200/50" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 rounded-2xl bg-slate-200/50" />)}
      </div>
      <div className="h-[260px] rounded-2xl bg-slate-200/50" />
    </div>
  )
}
