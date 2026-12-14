import { getServerUserOrDefault } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import { loadCommanderData } from '@/lib/dashboard/commanderData'
import { loadRabbinateData } from '@/lib/dashboard/rabbinateData'
import { loadMemberData, loadOfficerData, loadInstructorData } from '@/lib/dashboard/roleData'
import CommanderHome from '@/components/dashboard/CommanderHome'
import RabbinateHome from '@/components/dashboard/RabbinateHome'
import OfficerHome from '@/components/dashboard/OfficerHome'
import InstructorHome from '@/components/dashboard/InstructorHome'
import MemberHome from '@/components/dashboard/MemberHome'

// הפיצול לפי תפקיד נעשה בשרת (לפני שהדף נשלח לקליינט), והנתונים נשלפים כאן
// בהרשאות המשתמש ונשלחים יחד עם העמוד.
//
// במכוון אין גבול Suspense עם שלד: בזמן מעבר, המסך הנוכחי נשאר מוצג עד
// שהמסך הבא מוכן, ואז מתחלף פעם אחת. שלד שמתחלף בתוכן נראה כשני ריצודים.
export const dynamic = 'force-dynamic'

type CommonProps = { fullName: string; militaryRank: string | null; militaryRole: string | null }

async function RabbinateShell({ fullName, militaryRank, militaryRole }: CommonProps) {
  const initial = await loadRabbinateData(createServerSupabase())
  return (
    <RabbinateHome initial={initial} fullName={fullName ?? undefined}
      militaryRank={militaryRank ?? undefined} militaryRole={militaryRole ?? undefined} />
  )
}

async function CommanderShell({ fullName, militaryRank, militaryRole }: CommonProps) {
  const initial = await loadCommanderData(createServerSupabase())
  return (
    <CommanderHome initial={initial} fullName={fullName ?? undefined}
      militaryRank={militaryRank ?? undefined} militaryRole={militaryRole ?? undefined} />
  )
}

async function OfficerShell({ fullName, militaryRank, militaryRole }: CommonProps) {
  const initial = await loadOfficerData(createServerSupabase())
  return (
    <OfficerHome initial={initial} fullName={fullName ?? undefined}
      militaryRank={militaryRank ?? undefined} militaryRole={militaryRole ?? undefined} />
  )
}

async function InstructorShell({ fullName, militaryRank, militaryRole }: CommonProps) {
  const initial = await loadInstructorData(createServerSupabase())
  return (
    <InstructorHome initial={initial} fullName={fullName ?? undefined}
      militaryRank={militaryRank ?? undefined} militaryRole={militaryRole ?? undefined} />
  )
}

async function MemberShell({ fullName, militaryRank, militaryRole }: CommonProps) {
  const initial = await loadMemberData(createServerSupabase())
  return (
    <MemberHome initial={initial} fullName={fullName ?? undefined}
      militaryRank={militaryRank ?? undefined} militaryRole={militaryRole ?? undefined} />
  )
}

export default async function DashboardPage() {
  const user = getServerUserOrDefault()
  const props: CommonProps = {
    fullName: user.fullName,
    militaryRank: user.militaryRank,
    militaryRole: user.militaryRole,
  }

  const body =
    user.role === 'division_admin' ? <CommanderShell {...props} /> :
    user.role === 'instructor' ? <InstructorShell {...props} /> :
    user.role === 'admin' ? <OfficerShell {...props} /> :
    user.role === 'super_admin' ? <RabbinateShell {...props} /> :
    <MemberShell {...props} />

  return (
    <>
      <h1 className="sr-only">אזור אישי</h1>
      {body}
    </>
  )
}
