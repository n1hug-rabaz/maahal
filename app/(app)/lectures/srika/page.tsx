import { createServerSupabase } from '@/lib/supabase/server'
import { loadModuleProgress } from '@/lib/learning/serverProgress'
import ModulePlayer from '@/components/learning/ModulePlayer'
import { MODULE_UNITS, MODULE_EXAM_UNIT_ID } from '@/lib/learning/srika'

/**
 * לומדת סריקה — שלושה פרקי לימוד ופרק מבחן מסכם.
 * העיצוב וההתנהגות הם של הנגן המשותף.
 */
export const dynamic = 'force-dynamic'

export default async function SrikaModulePage() {
  // ההתקדמות נשלפת בשרת ונשלחת עם העמוד — הנגן לא מבקש אותה שוב
  const initial = await loadModuleProgress(createServerSupabase(), 'srika')

  return (
    <ModulePlayer
      initial={initial}
      units={MODULE_UNITS}
      moduleKey="srika"
      examUnitId={MODULE_EXAM_UNIT_ID}
      passScore={80}
      title="סריקה"
      subtitle="תשעה פרקים, מהפקודה ועד אישור התוכניות"
      image="/sarika.jpg"
      imageAlt="סריקה"
      passedTitle="כל הכבוד סיימת את לומדת סריקה"
      scoreBack="lectures"
    />
  )
}
