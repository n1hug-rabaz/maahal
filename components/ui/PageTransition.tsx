'use client'

import { usePathname } from 'next/navigation'

/**
 * מעבר עדין בין מסכים.
 *
 * fade קצר של 140ms על התוכן בלבד — ההדר, הפעמון והניווט לא זזים ולא
 * מהבהבים, כי הם מחוץ לאנימציה. משך קצר בכוונה: במכשיר נייד אנימציה ארוכה
 * מורגשת כאיטיות, לא כחלקות.
 */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div key={pathname} className="animate-[fadeIn_140ms_ease-out]">
      {children}
    </div>
  )
}
