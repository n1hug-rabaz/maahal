'use client'

import { usePathname } from 'next/navigation'

/**
 * מעבר עדין בין מסכים.
 *
 * המעטפת (הדר, פעמון, ניווט) יושבת ב-layout ולכן לא מתפרקת. כאן מניעים
 * רק את התוכן: דהייה פנימה של 160ms עם תזוזה של 4px. ה-key על ה-path
 * מבטיח שהאנימציה תרוץ מחדש בכל מעבר — בלי זה היא רצה פעם אחת בלבד.
 *
 * הכול על opacity ו-transform בלבד: תכונות שמצוירות ב-GPU ואינן מפעילות
 * חישוב פריסה מחדש. אנימציה על height או top הייתה מייצרת בדיוק את
 * הקפיצות שאנחנו מנסים למנוע.
 *
 * מי שהגדיר "צמצום תנועה" במערכת ההפעלה מקבל מעבר מיידי — הכלל יושב ב-CSS
 * (globals.css) ולא כאן, כדי שלא יהיה תלוי ב-JS.
 */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <div key={pathname} className="page-enter">
      {children}
    </div>
  )
}
