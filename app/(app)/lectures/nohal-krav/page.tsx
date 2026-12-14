import { createServerSupabase } from '@/lib/supabase/server'
import { loadModuleProgress } from '@/lib/learning/serverProgress'
import ModulePlayer from '@/components/learning/ModulePlayer'
import { MODULE_UNITS, MODULE_EXAM_UNIT_ID } from '@/lib/learning/nohal-krav'

/**
 * לומדת נוהל קרב — שלושה פרקי לימוד ופרק מבחן מסכם.
 * העיצוב וההתנהגות הם של הנגן המשותף.
 */
export const dynamic = 'force-dynamic'

export default async function NohalKravModulePage() {
  // ההתקדמות נשלפת בשרת ונשלחת עם העמוד — הנגן לא מבקש אותה שוב
  const initial = await loadModuleProgress(createServerSupabase(), 'nohal-krav')

  return (
    <ModulePlayer
      initial={initial}
      units={MODULE_UNITS}
      moduleKey="nohal-krav"
      examUnitId={MODULE_EXAM_UNIT_ID}
      passScore={80}
      title="נוהל קרב"
      subtitle="תשעה פרקים, מהפקודה ועד אישור התוכניות"
      image="/nekhol-karv.jpg"
      imageAlt="נוהל קרב"
      passedTitle="כל הכבוד סיימת את לומדת נוהל קרב"
      scoreBack="lectures"
    />
  )
}
