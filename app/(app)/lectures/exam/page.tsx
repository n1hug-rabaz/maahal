import { createServerSupabase } from '@/lib/supabase/server'
import { loadModuleProgress, loadGateData } from '@/lib/learning/serverProgress'
import ModulePlayer from '@/components/learning/ModulePlayer'
import { EXAM_UNITS, PASS_SCORE, REQUIRED_MODULES } from '@/lib/learning/final-exam'

/**
 * מבחן מסכם רב־לומדות — נפתח רק אחרי שכל ארבע הלומדות הושלמו
 * וכל מבחן פנימי שלהן עבר. ציון עובר: PASS_SCORE.
 */
export const dynamic = 'force-dynamic'

export default async function FinalExamPage() {
  // ההתקדמות נשלפת בשרת ונשלחת עם העמוד — הנגן לא מבקש אותה שוב
  const supabase = createServerSupabase()
  const [progress, gate] = await Promise.all([
    loadModuleProgress(supabase, 'exam'),
    loadGateData(supabase),
  ])
  const initial = { ...progress, gate }

  return (
    <ModulePlayer
      initial={initial}
      units={EXAM_UNITS}
      moduleKey="exam"
      examUnitId={1}
      passScore={PASS_SCORE}
      title="מבחן מסכם"
      subtitle="תשעה פרקים, מהפקודה ועד אישור התוכניות"
      image="/exam-summary.jpg"
      imageAlt="מבחן מסכם"
      passedTitle="כל הכבוד סיימת את המבחן המסכם"
      scoreBack="lectures"
      gateRequired={REQUIRED_MODULES}
    />
  )
}
