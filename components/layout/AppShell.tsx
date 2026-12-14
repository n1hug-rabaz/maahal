'use client'

import DashboardLayout from '@/components/layout/DashboardLayout'
import { useUserData } from '@/lib/hooks/useUserData'
import type { ServerUserData } from '@/lib/serverUser'

/**
 * עטיפת לקוח דקה: מקבלת את המשתמש מהשרת ומעבירה למעטפת הקיימת.
 * DashboardLayout עצמו נשאר כפי שהוא — רק מפסיק לרדת מהדפים.
 */
export default function AppShell({
  user,
  bell,
  children,
}: {
  user: ServerUserData
  bell?: React.ComponentProps<typeof DashboardLayout>['bell']
  children: React.ReactNode
}) {
  // השרת נותן את הערכים הראשוניים; הלקוח מאמת ומתקן אם חסר תפקיד צבאי.
  // בלי זה תג התפקיד נופל ל'משתמש' כשהשרת לא מצליח לקרוא את הפרופיל.
  const live = useUserData()
  const merged = {
    fullName: live.loaded ? live.fullName || user.fullName : user.fullName,
    role: live.loaded ? live.role || user.role : user.role,
    militaryRank: live.loaded ? live.militaryRank ?? user.militaryRank : user.militaryRank,
    militaryRole: live.loaded ? live.militaryRole ?? user.militaryRole : user.militaryRole,
  }

  return (
    <DashboardLayout
      fullName={merged.fullName}
      role={merged.role}
      militaryRank={merged.militaryRank}
      militaryRole={merged.militaryRole}
      bell={bell}
      loaded
    >
      {children}
    </DashboardLayout>
  )
}
