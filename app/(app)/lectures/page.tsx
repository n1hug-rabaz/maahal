import { getServerUserId } from '@/lib/serverUser'
import { createServerSupabase } from '@/lib/supabase/server'
import LecturesClient, { type LecturesInitial } from '@/components/learning/LecturesClient'

// ההתקדמות וציוני המבחנים נשלפים בשרת, בבקשה מקבילה אחת, ונשלחים עם העמוד.
// מה שהיה קודם: getUser → התקדמות + מבחנים, בשני גלים.
export const dynamic = 'force-dynamic'

export default async function LecturesPage() {
  const supabase = createServerSupabase()
  const me = getServerUserId()

  let initial: LecturesInitial = { progress: [], exams: {} }

  if (me) {
    const [{ data: prog }, { data: ex }] = await Promise.all([
      supabase.from('learning_progress').select('module_key, unit_id').eq('user_id', me),
      supabase
        .from('exam_results_current')
        .select('module_key, score, passed, taken_at')
        .eq('user_id', me),
    ])

    const exams: LecturesInitial['exams'] = {}
    for (const e of (ex || []) as { module_key: string }[]) {
      exams[e.module_key] = e as never
    }

    initial = { progress: (prog || []) as never, exams }
  }

  return <LecturesClient initial={initial} />
}
