/** שלד טעינה לכרטיסים — נראה כמו התוכן שעוד יגיע, ולא כמו ריק. */
export default function LoadingCards({ count = 2, height = 'h-24' }: { count?: number; height?: string }) {
  return (
    <div className="animate-pulse space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`${height} bg-slate-200 rounded-xl`} />
      ))}
    </div>
  )
}
