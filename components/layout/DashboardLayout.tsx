import Link from 'next/link'
import PageTransition from '@/components/ui/PageTransition'
import { ProfileMenu } from '@/components/ProfileMenu'
import Sidebar from '@/components/layout/Sidebar'
import BottomNav from '@/components/layout/BottomNav'
import LiveProfileWatcher from '@/components/layout/LiveProfileWatcher'
import NotificationsLayer from '@/components/notifications/NotificationsLayer'
import PrivacyGate from '@/components/privacy/PrivacyGate'
import InstallAppButton from '@/components/layout/InstallAppButton'
import SkipLink from '@/components/layout/SkipLink'
import IdleLogout from '@/components/auth/IdleLogout'
import { ROLE_LABELS } from '@/lib/roles'

export interface BellInitial {
  userId: string | null
  items: import('@/lib/notifications').AppNotification[]
  unread: number
  /** גרסת מדיניות הפרטיות שהמשתמש אישר, והגרסה הנוכחית */
  privacyAccepted?: string | null
  privacyVersion?: string
}

interface DashboardLayoutProps {
  children: React.ReactNode
  /** התראות שהגיעו מהשרת — הפעמון לא מבקש אותן שוב */
  bell?: BellInitial
  fullName?: string
  role?: string
  militaryRank?: string | null
  militaryRole?: string | null
  loaded?: boolean
}

/** גרשיים ASCII בתוך טקסט עברי שוברים את כיווניות התצוגה. מחליפים לעבריים. */
function formatMilitaryRole(raw?: string | null): string {
  const v = (raw || '').trim()
  if (!v) return 'חייל'
  return v.replace(/''/g, '״').replace(/'/g, '׳').replace(/"/g, '״')
}

export default function DashboardLayout({
  bell, children, fullName, role, militaryRank, militaryRole, loaded = true }: DashboardLayoutProps) {
  const displayRole = role || 'user'
  return (
    <div className="min-h-screen bg-slate-50">
      <SkipLink />
      <IdleLogout />
      {/* מאזין חי לפרופיל שלי — אם ההרשאות שלי משתנות, הדף מתעדכן מיד */}
      <LiveProfileWatcher userId={bell?.userId} />
      {/* Header - Solid Light Navy Blue */}
      <header
        className="bg-slate-800 border-b border-slate-700 w-full fixed top-0 right-0 left-0 z-30 flex items-center justify-between gap-2 px-4 sm:px-6"
        style={{
          // באפליקציה שהותקנה שורת הסטטוס של המכשיר יושבת מעל הדף — מוסיפים
          // לה את הגובה שלה כדי שעיגול הפרופיל לא יוסתר. 4.75rem = 76px.
          height: 'calc(4.75rem + env(safe-area-inset-top))',
          paddingTop: 'env(safe-area-inset-top)',
        }}
      >
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ProfileMenu fullName={fullName} role={displayRole} militaryRank={militaryRank} loaded={loaded} />
          <span className="text-yellow-500 font-bold text-base hidden sm:block" style={{ fontFamily: "'Noto Serif Hebrew', 'Georgia', serif" }}>
            {"מגמת הרבנות במא''ל"}
          </span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0" dir="ltr">
          <NotificationsLayer initial={bell} />
          <span
            dir="rtl"
            className="inline-flex items-center min-w-0 bg-yellow-500/20 text-yellow-200 text-xs font-medium px-2.5 sm:px-3 py-1.5 rounded-full border border-yellow-400/40 max-w-[58vw] sm:max-w-[22rem] shrink"
            title={formatMilitaryRole(militaryRole)}
          >
            {/* התפקיד הצבאי בלבד — תפקיד המערכת שייך ל-backend */}
            <span className="truncate">{formatMilitaryRole(militaryRole)}</span>
          </span>
          <InstallAppButton />
        </div>
      </header>

      {/* Sidebar - visible on desktop only */}
      <Sidebar role={role} />

      {/* Main Content - padding-top for fixed header, padding-right for sidebar on desktop */}
      <main
        id="main-content"
        data-testid="app-main"
        className="max-w-6xl mx-auto px-6 md:pr-72 pb-8 md:pb-8"
        style={{ paddingTop: 'calc(6.75rem + env(safe-area-inset-top))', paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))' }}
      >
        <PageTransition>{children}</PageTransition>
      </main>

      {/* קישורים משפטיים — ההצהרה חייבת להיות נגישה מכל מסך (תקנה 35ה) */}
      <footer className="max-w-6xl mx-auto px-6 md:pr-72 pb-2 mb-20 md:mb-0">
        <nav aria-label="קישורים משפטיים" className="flex flex-wrap items-center gap-x-5">
          <Link href="/accessibility" className="text-xs text-slate-600 underline underline-offset-2 min-h-[44px] inline-flex items-center">
            הצהרת נגישות
          </Link>
          <Link href="/privacy" className="text-xs text-slate-600 underline underline-offset-2 min-h-[44px] inline-flex items-center">
            מדיניות פרטיות
          </Link>
          <Link href="/terms" className="text-xs text-slate-600 underline underline-offset-2 min-h-[44px] inline-flex items-center">
            תנאי שימוש
          </Link>
        </nav>
      </footer>

      {/* Bottom Navigation - visible on mobile only */}
      <BottomNav role={role} />

      {/* יידוע פרטיות — מופיע עד שהמשתמש מאשר את הגרסה הנוכחית */}
      {bell?.privacyVersion && (
        <PrivacyGate accepted={bell.privacyAccepted ?? null} version={bell.privacyVersion} />
      )}
    </div>
  )
}
