'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Award, BookOpen, CheckCircle2, Clock, Layers, X } from 'lucide-react'
import CloseButton from '@/components/ui/CloseButton'
import { createClient } from '@/lib/supabase/client'

/**
 * דף הלומדות — קובייה לכל לומדה, בדפוס של תפריט האימונים.
 *
 * ההתקדמות נטענת מהשרת (learning_progress), ולכן נמשכת בין מכשירים.
 * ציון המבחן הסופי מוצג רק אחרי שהוא הושלם — לא לפני.
 */

export interface LecturesInitial {
  progress: ProgressRow[]
  exams: Record<string, ExamRow>
}

interface ModuleDef {
  key: string
  title: string
  summary: string
  image: string
  type: string
  minutes: number
  units: number
  details: string
  href: string
  /** לומדה שטרם נבנתה — מוצג פופ אפ 'בפיתוח' וכפתור לא פעיל */
  building?: boolean
}

const MODULES: ModuleDef[] = [
  {
    key: 'sadap',
    title: "סד''פ טיפול בחלל",
    summary: '8 פרקים שבהם הלומד רוכש את הידע בסד״פ טיפול בחלל.',
    image: '/sdfp-training.jpg',
    type: 'לומדה אינטראקטיבית',
    minutes: 78,
    units: 8,
    details:
      'לומדה ב-8 פרקים המלווה את הלומד מהפקודה ועד סגירת המעגל: שרשרת הפינוי, קבלת הפקודה וההגעה לזירה, העברת המקל, הטיפול הראשוני, שני סוגי הזיהוי — בהיכרות אישית ונסיבתי — סיום הטיפול והפינוי, והרציונל שמאחורי הסד"פ. כל פרק נפתח בלימוד ממוקד ונגמר בשאלות שמחייבות יישום, ופרק המבחן המסכם בודק את כל הנלמד. ציון עובר: 80.',
    href: '/lectures/sadap',
  },
  {
    key: 'nohal-krav',
    title: 'נוהל קרב',
    summary: '9 פרקים שבהם הלומד רוכש את הידע בנוהל קרב פלס״ם.',
    image: '/nekhol-karv.jpg',
    type: 'לומדה אינטראקטיבית',
    minutes: 60,
    units: 9,
    details:
      'לומדה ב-9 פרקים המלווה את הלומד מהפקודה ועד סגירת המעגל: ההכנה ומה שמזין את התכנית, שרשרת הפינוי, תוכנית הרבנות, סעיף חללים, סעיף סריקה, הדגשים המקצועיים, אישור התוכניות, וטיפול בגופות אויב. כל נושא נפתח בלימוד ממוקד ונגמר בשאלות שמחייבות יישום, ופרק המבחן המסכם בודק את כל הנלמד. ציון עובר: 80.',
    href: '/lectures/nohal-krav',
  },
  {
    key: 'yahalom',
    title: "יהלו''ם",
    summary: '4 פרקים שבהם הלומד רוכש את הידע ביהלו״ם.',
    image: '/yahalum.jpg',
    type: 'לומדה אינטראקטיבית',
    minutes: 25,
    units: 4,
    details:
      'לומדה שבנויה סביב סרטון ההדגמה: שלושה קטעים — ההדגמה, ההסבר, וההתערבות המלאה — ואחרי כל קטע שאלות על מה שנלמד בו, כולל מצבים בשגרה ובחירום שאינם בסרטון. כל פרק נגמר בשאלות על מה שנלמד בו — עשר שאלות לימוד עם משוב מיידי — ואחריהם פרק מבחן מסכם של עשר שאלות אחרות. ציון עובר 80.',
    href: '/lectures/yahalom',
  },
  {
    key: 'srika',
    title: 'סריקה',
    summary: '9 פרקים שבהם הלומד רוכש את הידע בסריקה.',
    image: '/sarika.jpg',
    type: 'לומדה אינטראקטיבית',
    minutes: 55,
    units: 9,
    details:
      'פרק 1 — הרבנות מזמינה ולא מחליפה: הזמנת יס״ר כפעולה ראשונה, והמחלקה כמענה כשאין יס״ר. פרק 2 — שלבי הסריקה: ששת השלבים, תרגיל סדר, הכנה עצמית ותיאום ציפיות, הגעה לזירה ואיבטוח, העברת מקל ואישורים, בניית תמ״צ, תיאום והטפסים. כל נושא נגמר בשאלות יישום.',
    href: '/lectures/srika',
  },
  {
    key: 'yasar',
    title: "יס''ר",
    summary: "לומדה בפיתוח — יס''ר: התפקיד, הכלים והעבודה מול החלל.",
    image: '/yasar.jpg',
    type: '',
    minutes: 0,
    units: 0,
    details: '',
    href: '/lectures/yasar',
    building: true,
  },
  {
    key: 'exam',
    title: 'מבחן מסכם',
    summary: '19 שאלות על 4 הלומדות — נפתח לאחר השלמת כולן.',
    image: '/exam-summary.jpg',
    type: 'מבחן',
    minutes: 15,
    units: 1,
    details:
      'עשרים שאלות מסד״פ, נוהל קרב, סריקה ויהלו״ם — בזווית יישומית. המבחן נפתח רק לאחר שכל ארבע הלומדות הושלמו וכל מבחן פנימי עבר. ציון עובר: 90.',
    href: '/lectures/exam',
  },
]

interface ProgressRow { module_key: string; unit_id: number }
interface ExamRow { module_key: string; score: number; passed: boolean; taken_at: string }

export default function LecturesClient({ initial }: { initial: LecturesInitial }) {
  const [progress, setProgress] = useState<ProgressRow[]>(initial.progress)
  const [exams, setExams] = useState<Record<string, ExamRow>>(initial.exams)
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState<ModuleDef | null>(null)

  useEffect(() => {
    // הנתונים הגיעו מהשרת עם העמוד; מרעננים רק כשצריך
    if (initial) return
    let cancelled = false
    const supabase = createClient()

    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setLoading(false); return }

      const [{ data: prog }, { data: ex }] = await Promise.all([
        supabase.from('learning_progress').select('module_key, unit_id').eq('user_id', user.id),
        supabase
          .from('exam_results_current')
          .select('module_key, score, passed, taken_at')
          .eq('user_id', user.id),
      ])
      if (cancelled) return

      setProgress((prog as ProgressRow[]) || [])
      const map: Record<string, ExamRow> = {}
      for (const e of (ex as ExamRow[]) || []) map[e.module_key] = e
      setExams(map)
      setLoading(false)
    }

    load()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const doneByModule = useMemo(() => {
    const m: Record<string, number> = {}
    for (const r of progress) {
      // רק יחידות שקיימות בלומדה בפועל — התקדמות מלמודל ישן לא נספרת
      const mod = MODULES.find((x) => x.key === r.module_key)
      if (!mod || r.unit_id < 1 || r.unit_id > mod.units) continue
      m[r.module_key] = (m[r.module_key] || 0) + 1
    }
    return m
  }, [progress])

  // ESC סוגר את פופ אפ הלומדה
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      <h1 className="sr-only">לומדות</h1>
        {MODULES.map((m) => {
          const done = doneByModule[m.key] || 0
          const pct = loading ? 0 : Math.min(100, Math.round((done / m.units) * 100))
          const exam = exams[m.key]
          return (
            <div
              key={m.key}
              onClick={() => setOpen(m)}
              className="relative group overflow-hidden rounded-xl bg-slate-900 shadow-lg transition-all duration-300 hover:scale-[1.02] hover:shadow-yellow-500/20 cursor-pointer border border-transparent hover:border-yellow-500 min-h-[320px]"
            >
              {/* תמונת רקע */}
              <div className="absolute inset-0 w-full h-full">
                <Image
                  src={m.image}
                  alt={m.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover opacity-40 group-hover:opacity-60 transition-opacity duration-500"
                />
              </div>

              {/* גרדיאנט */}
              <div className="absolute inset-0 bg-gradient-to-t from-blue-950/90 via-blue-950/40 to-transparent" />

              {/* ציון המבחן — פינה שמאל תחתונה */}
              {exam && !m.building && (
                <div className={`absolute bottom-4 left-4 z-20 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${
                  exam.passed ? 'bg-green-500/25 text-green-100 border-green-400/50' : 'bg-amber-500/25 text-amber-100 border-amber-400/50'
                }`}>
                  <Award className="h-3 w-3" /> ציון {exam.score}
                </div>
              )}

              {/* תגית — כדי לא להתבלבל עם כרטיס אימון */}
              <div className="absolute top-3 right-3 z-20 rounded-full bg-black/50 border border-white/20 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-sm">
                לומדה
              </div>

              {/* עיגול התקדמות — רק ללומדה בנויה */}
              {m.building ? (
                <div className="absolute top-3 left-3 z-20 rounded-full bg-black/50 border border-white/20 px-3 py-1.5 text-[11px] font-bold text-white">
                  בפיתוח
                </div>
              ) : (
                <div className="absolute top-3 left-3 z-20">
                  <ProgressRing pct={pct} label={`${done}/${m.units}`} />
                </div>
              )}

              {/* תוכן */}
              <div className="relative z-10 flex flex-col justify-end h-full p-6">
                {!m.building && (
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="h-3.5 w-3.5 text-yellow-500" />
                    <span className="text-[11px] text-slate-300">{m.minutes} דק׳ · {m.units === 1 ? 'פרק אחד' : `${m.units} פרקים`}</span>
                  </div>
                )}
                <h2 className="text-2xl font-bold text-white mb-2 group-hover:text-yellow-400 transition-colors">
                  {m.title}
                </h2>
                <p className="text-slate-300 text-sm line-clamp-3 leading-relaxed">
                  {m.summary}
                </p>


                <div className="mt-4 flex items-center gap-2 text-yellow-500 text-sm font-bold opacity-0 group-hover:opacity-100 transform translate-y-2 group-hover:translate-y-0 transition-all">
                  <span>{m.building ? 'בפיתוח' : done === 0 ? 'כניסה ללומדה' : done >= m.units ? 'חזרה ללומדה' : 'המשך'}</span>
                  <span>←</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* פופ אפ — זהה במלואו לפופ אפ האימון (TrainingModal) */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in duration-200 md:pt-24" role="dialog" aria-modal="true" aria-label="פרטי לומדה">
          <div
            className="bg-white rounded-2xl shadow-2xl animate-zoom-in duration-200"
            style={{ width: 'min(600px, 95vw)', height: 'min(800px, 90vh)', display: 'flex', flexDirection: 'column' }}
          >
            <div className="relative flex-1 overflow-hidden rounded-t-2xl">
              <Image src={open.image} alt={open.title} fill sizes="600px" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/30 to-transparent rounded-t-2xl" />
              <div className="absolute inset-0 flex flex-col justify-end p-6">
                <h2 className="text-3xl font-bold text-white mb-1">{open.title}</h2>
              </div>
              <button
                onClick={() => setOpen(null)}
                aria-label="סגירה"
                className="absolute top-4 left-4 text-slate-600 hover:text-white transition-colors bg-black/40 hover:bg-black/60 rounded-full p-2"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="flex-shrink-0 p-6 space-y-6">
              {open.building && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-center">
                  <p className="text-sm font-bold text-amber-900">לומדה בפיתוח</p>
                  <p className="text-xs text-amber-800 mt-0.5">הלומדה נמצאת בפיתוח ותיפתח לקהל בקרוב</p>
                </div>
              )}
              {!open.building && (<div className="grid grid-cols-3 gap-4 border-t border-slate-100 pt-5">
                <div className="text-center">
                  <Clock className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                  <p className="text-[10px] text-slate-600 font-bold uppercase tracking-wider">משך</p>
                  <p className="text-sm font-bold text-slate-900">{open.minutes} דק׳</p>
                </div>
                <div className="text-center">
                  <BookOpen className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                  <p className="text-[10px] text-slate-600 font-bold uppercase tracking-wider">סוג</p>
                  <p className="text-sm font-bold text-slate-900">{open.type}</p>
                </div>
                <div className="text-center">
                  <Layers className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                  <p className="text-[10px] text-slate-600 font-bold uppercase tracking-wider">היקף</p>
                  <p className="text-sm font-bold text-slate-900">{open.units} פרקים</p>
                </div>
              </div>)}

              <div className="space-y-3">
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-1 h-6 bg-yellow-500 rounded-full" />
                  פירוט הלומדה
                </h2>
                <p className="text-slate-600 leading-relaxed whitespace-pre-line">{open.details}</p>
              </div>

              {open.building ? (
                <button
                  type="button"
                  disabled
                  className="block text-center w-full bg-slate-200 text-slate-600 font-bold py-4 px-6 rounded-xl text-lg cursor-not-allowed"
                >
                  כניסה ללומדה
                </button>
              ) : (
                <Link
                  href={open.href}
                  className="block text-center w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-4 px-6 rounded-xl transition-colors text-lg"
                >
                  {(doneByModule[open.key] || 0) === 0
                    ? 'כניסה ללומדה'
                    : (doneByModule[open.key] || 0) >= open.units
                      ? 'חזרה ללומדה'
                      : 'המשך מהמקום שעצרת'}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 px-2 py-2 text-center">
      <div className="text-[10px] text-slate-600 flex items-center justify-center gap-1">{icon}{label}</div>
      <div className="text-[11px] font-semibold text-slate-900 mt-0.5 leading-4">{value}</div>
    </div>
  )
}

/** עיגול התקדמות — אחוז על רקע כהה */
function ProgressRing({ pct, label }: { pct: number; label: string }) {
  const R = 15
  const C = 2 * Math.PI * R
  const filled = (pct / 100) * C
  return (
    <div className="relative w-11 h-11">
      <svg viewBox="0 0 36 36" className="w-11 h-11 -rotate-90">
        <circle cx="18" cy="18" r={R} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="3.5" />
        <circle
          cx="18" cy="18" r={R} fill="none"
          stroke={pct >= 100 ? '#22c55e' : '#facc15'}
          strokeWidth="3.5" strokeLinecap="round"
          strokeDasharray={`${filled} ${C - filled}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white tabular-nums">
        {pct === 0 ? label : `${pct}%`}
      </span>
    </div>
  )
}
