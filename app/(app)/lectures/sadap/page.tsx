import { createServerSupabase } from '@/lib/supabase/server'
import { loadModuleProgress } from '@/lib/learning/serverProgress'
import ModulePlayer, { type PlayerUnit } from '@/components/learning/ModulePlayer'
import { SADAP_UNITS } from '@/lib/learning/sadap-unit1'
import { SADAP_UNIT2 } from '@/lib/learning/sadap-unit2'
import { SADAP_UNIT3 } from '@/lib/learning/sadap-unit3'
import { SADAP_UNIT4 } from '@/lib/learning/sadap-unit4'
import { SADAP_UNIT5 } from '@/lib/learning/sadap-unit5'
import { SADAP_CHAIN, SADAP_RATIONALE } from '@/lib/learning/sadap-chain-rationale'
import { SADAP_EXAM } from '@/lib/learning/sadap-exam'

/** לומדת סד״פ — שמונת פרקי הלומדה, מהפקודה ועד סגירת המעגל. */
const UNITS: PlayerUnit[] = [
  ...SADAP_CHAIN, ...SADAP_UNITS, ...SADAP_UNIT2, ...SADAP_UNIT3,
  ...SADAP_UNIT4, ...SADAP_UNIT5, ...SADAP_RATIONALE, ...SADAP_EXAM,
]

export const dynamic = 'force-dynamic'

export default async function SadapModulePage() {
  // ההתקדמות נשלפת בשרת ונשלחת עם העמוד — הנגן לא מבקש אותה שוב
  const initial = await loadModuleProgress(createServerSupabase(), 'sadap')

  return (
    <ModulePlayer
      initial={initial}
      units={UNITS}
      moduleKey="sadap"
      examUnitId={8}
      passScore={80}
      title="סד״פ טיפול בחלל"
      subtitle="שמונה פרקים, מהפקודה ועד סגירת המעגל"
      image="/sdfp-training.jpg"
      imageAlt="סד״פ"
      passedTitle="כל הכבוד סיימת את לומדת סד״פ"
      orderSuccessText="מדויק. זה הסדר — וכל שלב הוא תנאי כניסה לבא אחריו."
      scoreBack="menu"
      shuffleChoices={false}
      completeExamOnlyOnPass
      fullBleedList
    />
  )
}
