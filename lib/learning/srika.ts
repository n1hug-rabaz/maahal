/**
 * לומדת סריקה — יחידות המודול.
 *
 * המבחן המסכם ייבנה אחרי שכל פרקי הלימוד יימסרו.
 */

import type { YUnit } from './nohal-krav'
import { S1 } from './srika-unit1'
import { S2A } from './srika-unit2a'
import { S2B } from './srika-unit2b'
import { S3 } from './srika-unit3'
import { S4 } from './srika-unit4'
import { S5 } from './srika-unit5'
import { S7 } from './srika-unit7'
import { S8 } from './srika-unit8'
import { S10 } from './srika-unit10'

export type { Choice, YScreen, YUnit } from './nohal-krav'

export const MODULE_UNITS: YUnit[] = [
  { id: 1, title: 'מי מבצע סריקה — הזמנה ולא החלפה', minutes: 4, screens: S1 },
  { id: 2, title: 'שלבי הסריקה — ששת השלבים וההכנה', minutes: 7, screens: S2A },
  { id: 3, title: 'העברת מקל, תמ״צ ותיאום', minutes: 7, screens: S2B },
  // שני השרטוטים אוחדו לפרק השיטות; פרק "דוגמאות שרטוט" בוטל
  { id: 4, title: 'שיטות הסריקה — מחוג ושתי וערב', minutes: 9, screens: S3 },
  { id: 5, title: 'אופן ביצוע הסריקה', minutes: 6, screens: S4 },
  { id: 6, title: 'איסוף הממצאים', minutes: 5, screens: S5 },
  { id: 7, title: 'נסיבות האירוע וזיהוי — טופס 246', minutes: 5, screens: S7 },
  { id: 8, title: 'פינוי וסגירת מעגלים', minutes: 5, screens: S8 },
  { id: 9, title: 'מבחן מסכם', minutes: 6, screens: S10 },
]

export const MODULE_EXAM_UNIT_ID = 9
