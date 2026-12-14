import { createServerSupabase } from '@/lib/supabase/server'
import { loadModuleProgress } from '@/lib/learning/serverProgress'
import ModulePlayer from '@/components/learning/ModulePlayer'
import { YAHALOM_UNITS, EXAM_UNIT_ID } from '@/lib/learning/yahalom'

/**
 * לומדת יהלו״ם — ארבעה פרקים: שלושה פרקי לימוד ומבחן מסכם.
 * העיצוב וההתנהגות הם של הנגן המשותף.
 */
export const dynamic = 'force-dynamic'

export default async function YahalomModulePage() {
  // ההתקדמות נשלפת בשרת ונשלחת עם העמוד — הנגן לא מבקש אותה שוב
  const initial = await loadModuleProgress(createServerSupabase(), 'yahalom')

  return (
    <ModulePlayer
      initial={initial}
      units={YAHALOM_UNITS}
      moduleKey="yahalom"
      examUnitId={EXAM_UNIT_ID}
      passScore={80}
      title="יהלו״ם"
      subtitle="ארבעה פרקים — זיהוי, הבנה, התערבות ומבחן מסכם"
      image="/yahalum.jpg"
      imageAlt="יהלו״ם"
      passedTitle="כל הכבוד סיימת את לומדת יהלו״ם"
      scoreBack="lectures"
    />
  )
}
