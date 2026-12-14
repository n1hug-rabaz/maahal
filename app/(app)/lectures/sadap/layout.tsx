/**
 * מסגרת הלומדה. תמונת הרקע מוצגת רק בתפריט הפרקים — בתוך פרק
 * היא מוסרת כדי לא להפריע לריכוז.
 */
export default function SadapLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-transparent">
      <div className="relative z-10">{children}</div>
    </div>
  )
}
