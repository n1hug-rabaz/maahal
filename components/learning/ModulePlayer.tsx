'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { useEffect, useMemo, useRef, useState } from 'react'
import PageTitle from '@/components/ui/PageTitle'
import { Check, ChevronLeft, ChevronRight, ListOrdered, PlayCircle, Star, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { loadDoneUnits, markUnitComplete } from '@/lib/learning/progress'

/**
 * נגן לומדה משותף — מקור אחד לארבע הלומדות ולמבחן הרב־לומדות.
 *
 * המבנה: רשימת פרקים → נגן מסך (teach / quiz / order / video / hook) →
 * מסך ציון עם פירוט תשובות ודירוג.
 *
 * ההבדלים בין הלומדות עוברים כ-props בלבד. כל השאר — ערבוב התשובות,
 * שמירת ההתקדמות, הגשת המבחן ואימותו — נמצא כאן, במקום אחד.
 *
 * שלושה כללים שנשמרו מהעותקים:
 *  · ערבוב התשובות נעשה אחרי ההרכבה (הגרלה בזמן רינדור שוברת hydration).
 *  · ההתקדמות נשמרת בשרת ומסומנת במסך רק אחרי אימות בקריאה חוזרת.
 *  · אין "הוגש" בלי ציון שנשמר: שולחים, קוראים את השורה חזרה, ורק אז מציגים ציון.
 */

export interface PlayerChoice {
  text: string
  correct: boolean
  why: string
}

/**
 * כמו ב-YScreen: תמונה בלי alt אינה אפשרית בקומפילציה.
 */
type PlayerScreenImage =
  | { image: string; imageAlt: string }
  | { image?: undefined; imageAlt?: undefined }

interface PlayerScreenBase {
  kind: 'hook' | 'video' | 'teach' | 'quiz' | 'order' | 'summary' | 'scenario'
  title?: string
  body?: string
  src?: string
  poster?: string
  caption?: string
  quote?: { text: string; source: string }
  bullets?: string[]
  choices?: PlayerChoice[]
  steps?: string[]
  orderHint?: string
}

export type PlayerScreen = PlayerScreenBase & PlayerScreenImage

export interface PlayerUnit {
  id: number
  title: string
  minutes: number
  screens: PlayerScreen[]
}

interface ModulePlayerProps {
  /** התקדמות שהגיעה מהשרת — חוסכת שתי בקשות בכניסה ללומדה */
  initial?: {
    doneUnits: number[]
    examPassed: boolean
    /** נתוני שער הזכאות — אם הגיעו, אין צורך לשאול את השרת שוב */
    gate?: {
      done: string[]
      progressCounts: Record<string, number>
      passed: string[]
      chapters: Record<string, number>
    }
  }
  /** פרקי הלומדה — חייבים להיות קבוע ברמת המודול (זהות יציבה), אחרת הערבוב מתרוץ בלולאה */
  units: PlayerUnit[]
  /** מפתח המודול בכל הטבלאות: learning_progress · learning_enrollments · exam_attempts · learning_feedback */
  moduleKey: string
  /** מזהה פרק המבחן המסכם בתוך units */
  examUnitId: number
  /** ציון עובר באחוזים */
  passScore: number
  /** כותרת הלומדה — ברשימת הפרקים ובנגן */
  title: string
  /** שורת הפתיחה מתחת לכותרת ברשימת הפרקים */
  subtitle: string
  /** תמונת מסך הציון */
  image: string
  imageAlt: string
  /** כותרת מסך הציון בכניסה מוצלחת */
  passedTitle: string
  /** המשפט אחרי סדר נכון */
  orderSuccessText?: string
  /** מסך הציון: חזרה לרשימת הלומדות (/lectures) או לתפריט הפרקים */
  scoreBack: 'lectures' | 'menu'
  /** המבחן נפתח רק אחרי השלמת מודולים אחרים ומעבר המבחן הפנימי שלהם */
  gateRequired?: { key: string; title: string }[]
  /** ערבוב התשובות בכל כניסה (כבוי בסד״פ — התשובות בסדר קבוע) */
  shuffleChoices?: boolean
  /** פרק המבחן נסגר רק במעבר, לא בהגשה שנכשלה */
  completeExamOnlyOnPass?: boolean
  /** רשימת הפרקים נפרסת על כל המסך (סד״פ) */
  fullBleedList?: boolean
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export default function ModulePlayer({
  initial,
  units,
  moduleKey,
  examUnitId,
  passScore,
  title,
  subtitle,
  image,
  imageAlt,
  passedTitle,
  orderSuccessText = 'מדויק. זה הסדר — ומכל נקודה ממשיכים לבאה אחריה.',
  scoreBack,
  gateRequired,
  shuffleChoices = true,
  completeExamOnlyOnPass = false,
  fullBleedList = false,
}: ModulePlayerProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // אתחול מהכתובת כבר ברינדור הראשון. קודם זה נעשה ב-useEffect, ולכן
  // היה פריים אחד של רשימת הפרקים ואז קפיצה לפרק — בדיוק הריצוד ברענון.
  const initialUnit = (() => {
    const u = Number(searchParams.get('unit'))
    return units.some((x) => x.id === u) ? u : null
  })()
  const initialScreen = (() => {
    const sc = Number(searchParams.get('screen'))
    if (initialUnit === null) return 0
    const len = units.find((x) => x.id === initialUnit)?.screens.length ?? 1
    return Number.isFinite(sc) && sc > 0 ? Math.min(sc, len - 1) : 0
  })()

  const [unitId, setUnitId] = useState<number | null>(initialUnit)
  const [idx, setIdx] = useState(initialScreen)

  // המקום שבו המשתמש נמצא נשמר בכתובת (?unit=4&screen=7).
  // כך רענון, חזרה אחורה, קישור ששלח חבר ופתיחה מחדש אחרי עדכון גרסה
  // מחזירים אותו לאותו כרטיס — ולא לרשימת הפרקים.
  const [picked, setPicked] = useState<number | null>(null)
  const [watched, setWatched] = useState<Record<string, boolean>>({})
  const [examAnswers, setExamAnswers] = useState<Record<number, PlayerChoice>>({})
  // נתוני ההתקדמות מגיעים מהשרת עם העמוד; רענון חי קורה כשחוזרים לחלון
  const [doneUnits, setDoneUnits] = useState<number[]>(initial?.doneUnits ?? [])
  const [examPassed, setExamPassed] = useState(initial?.examPassed ?? false)
  const [finished, setFinished] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const [rating, setRating] = useState(0)
  const [ratingSaved, setRatingSaved] = useState(false)
  const [orderPicked, setOrderPicked] = useState<number[]>([])
  const [orderChecked, setOrderChecked] = useState(false)
  const [stepOrder, setStepOrder] = useState<number[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [gate, setGate] = useState<{ loading: boolean; missing: string[] }>({
    loading: Boolean(gateRequired?.length),
    missing: [],
  })

  const unit = units.find((u) => u.id === unitId) || null
  const isExam = unit?.id === examUnitId
  const screens = unit?.screens || []
  const screen = screens[idx]

  const examIndexes = useMemo(
    () => (unit && unit.id === examUnitId ? unit.screens.map((s, i) => (s.kind === 'quiz' ? i : -1)).filter((i) => i >= 0) : []),
    [unit, examUnitId],
  )
  const totalExam = examIndexes.length
  const examCorrect = examIndexes.filter((i) => examAnswers[i]?.correct).length
  const score = totalExam ? Math.round((examCorrect / totalExam) * 100) : 0
  const passed = score >= passScore
  // כל שאלות המבחן נענו — הכפתור נפתח רק אז
  const allAnswered = examIndexes.every((i) => examAnswers[i] !== undefined)

  /* ── שער הזכאות (מבחן רב־לומדות) ───────────────────────── */
  useEffect(() => {
    if (!gateRequired?.length) return

    // השער חושב בשרת ונשלח עם העמוד — אין סבב בקשות נוסף
    if (initial?.gate) {
      const done = new Set(initial.gate.done)
      for (const [k, n] of Object.entries(initial.gate.progressCounts)) {
        const need = initial.gate.chapters[k] || 0
        if (need > 0 && n >= need) done.add(k)
      }
      const passedSet = new Set(initial.gate.passed)
      setGate({
        loading: false,
        missing: gateRequired.filter((m) => !done.has(m.key) || !passedSet.has(m.key)).map((m) => m.title),
      })
      return
    }

    const supabase = createClient()
    void (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { setGate({ loading: false, missing: [] }); return }
      const [{ data: enr }, { data: res }, { data: prog }, { data: crs }] = await Promise.all([
        supabase.from('learning_enrollments').select('module_key,completed_at').eq('user_id', user.id),
        supabase.from('exam_results_current').select('module_key,passed').eq('user_id', user.id),
        supabase.from('learning_progress').select('module_key,unit_id').eq('user_id', user.id),
        supabase.from('courses').select('key,chapters'),
      ])
      const done = new Set(
        (enr || []).filter((r: { completed_at: string | null }) => r.completed_at)
          .map((r: { module_key: string }) => r.module_key),
      )
      // 100% התקדמות נחשבת השלמה גם אם רשומת ההרשמה לא נסגרה
      const chapters = new Map((crs || []).map((c: { key: string; chapters: number }) => [c.key, c.chapters]))
      const counts = new Map<string, number>()
      for (const r of (prog || []) as { module_key: string }[]) {
        counts.set(r.module_key, (counts.get(r.module_key) || 0) + 1)
      }
      for (const [k, n] of counts) {
        const need = chapters.get(k) || 0
        if (need > 0 && n >= need) done.add(k)
      }
      const passedSet = new Set((res || []).filter((r: { passed: boolean }) => r.passed)
        .map((r: { module_key: string }) => r.module_key))
      setGate({
        loading: false,
        missing: gateRequired.filter((m) => !done.has(m.key) || !passedSet.has(m.key)).map((m) => m.title),
      })
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ── ערבוב התשובות אחרי ההרכבה ─────────────────────────── */
  const [order, setOrder] = useState<Record<string, PlayerChoice[]>>({})
  useEffect(() => {
    if (!shuffleChoices) return
    const map: Record<string, PlayerChoice[]> = {}
    units.forEach((u) => u.screens.forEach((s, i) => {
      if (s.choices) map[`${u.id}-${i}`] = shuffle(s.choices)
    }))
    setOrder(map)
  }, [units, shuffleChoices])

  /* ── שמירת התקדמות ─────────────────────────────────────── */
  async function persistProgress(id: number): Promise<boolean> {
    return markUnitComplete(moduleKey, id)
  }

  // טעינת ההתקדמות — כדי שפרק שהושלם יישאר מסומן אחרי יציאה וחזרה
  useEffect(() => {
    let alive = true
    const refresh = () => {
      void loadDoneUnits(moduleKey).then((u) => { if (alive) setDoneUnits(u) })
      void (async () => {
        const supabase = createClient()
        const { data: { session } } = await supabase.auth.getSession()
        const user = session?.user
        if (!user) return
        const { data } = await supabase
          .from('exam_attempts')
          .select('passed')
          .eq('user_id', user.id)
          .eq('module_key', moduleKey)
          .order('taken_at', { ascending: false })
          .limit(1)
        if (alive) setExamPassed(Boolean(data?.[0]?.passed))
      })()
    }
    // הטעינה הראשונה מדולגת כשיש נתוני שרת; חזרה לחלון מרעננת תמיד
    if (!initial) refresh()
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => { alive = false; window.removeEventListener('focus', onFocus) }
  }, [moduleKey, initial])

  // עדכון הכתובת בכל מעבר — בלי היסטוריה, כדי ש"אחורה" לא יהפוך לרענון
  useEffect(() => {
    if (typeof window === 'undefined') return
    const q = new URLSearchParams(searchParams.toString())
    if (unitId === null) {
      if (!q.has('unit')) return
      q.delete('unit'); q.delete('screen')
    } else {
      if (q.get('unit') === String(unitId) && q.get('screen') === String(idx)) return
      q.set('unit', String(unitId)); q.set('screen', String(idx))
    }
    const qs = q.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, idx])

  async function persistEnrollment(screenIdx: number) {
    const supabase = createClient()
    const { data: { session } } = await supabase.auth.getSession()
    const user = session?.user
    if (!user || !unitId) return
    await supabase.from('learning_enrollments').upsert(
      { user_id: user.id, module_key: moduleKey, last_unit_id: unitId, last_screen_idx: screenIdx, last_seen_at: new Date().toISOString() },
      { onConflict: 'user_id,module_key' },
    )
  }

  useEffect(() => {
    if (!unit || finished) return
    const t = setTimeout(() => { void persistEnrollment(idx) }, 700)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, idx, finished])

  // סדר התצוגה של שלבי הסדר — נקבע בכניסה למסך, לא בזמן רינדור
  useEffect(() => {
    if (screen?.kind !== 'order' || !screen.steps) { setStepOrder([]); return }
    setStepOrder(shuffle(screen.steps.map((_, i) => i)))
    setOrderPicked([]); setOrderChecked(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, idx])

  /**
   * הגשה — הפעולה עצמה, לא תוצר לוואי של מעבר מסך.
   * שולחים, קוראים את השורה חזרה, ורק אז מציגים ציון ומסמנים את הפרק.
   */
  async function submitExam() {
    if (!unit || submitting) return
    if (!allAnswered) { setSubmitError('יש לענות על כל השאלות לפני ההגשה'); return }

    setSubmitting(true)
    setSubmitError(null)
    const supabase = createClient()
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) {
      setSubmitting(false)
      setSubmitError('הציון לא נשמר — נסה שוב')
      return
    }

    const { error } = await supabase.rpc('submit_exam_attempt', { p_module_key: moduleKey, p_score: score })
    if (error) {
      setSubmitting(false)
      setSubmitError('שמירת הציון נכשלה — נסה שוב')
      return
    }

    // אימות: קוראים את השורה חזרה; אין "הוגש" בלי ציון שמור.
    // הסינון במשתמש הכרחי — הרשאות מנהל רואות ניסיונות של אחרים, ו-maybeSingle
    // על יותר משורה אחת נכשל בשקט ומדווח "הציון לא נשמר".
    const { data: row } = await supabase
      .from('exam_results_current')
      .select('score,passed')
      .eq('user_id', session.user.id)
      .eq('module_key', moduleKey)
      .maybeSingle()
    setSubmitting(false)
    if (!row) { setSubmitError('הציון לא נשמר — נסה שוב'); return }

    setExamPassed(Boolean(row.passed))
    if (row.passed || !completeExamOnlyOnPass) await persistProgress(examUnitId)
    setFinished(true)
  }

  function openUnit(id: number | null) {
    setUnitId(id)
    setIdx(0)
    setPicked(null)
    setFinished(false)
    setShowReview(false)
    setExamAnswers({})
    setSubmitError(null)
    setOrderPicked([])
    setOrderChecked(false)
  }

  function next() {
    if (!unit) return
    if (idx < screens.length - 1) {
      setIdx(idx + 1)
      setPicked(null)
      return
    }
    // סוף פרק לימוד — חוזרים לרשימה ומסמנים כהושלם
    if (!isExam) {
      void persistProgress(unit.id).then((saved) => {
        if (saved) setDoneUnits((d) => (d.includes(unit.id) ? d : [...d, unit.id]))
      })
      setUnitId(null)
      setIdx(0)
      setPicked(null)
    }
  }

  const unitIndex = units.findIndex((u) => u.id === unitId)

  /**
   * "הקודם" נע בתוך הפרק בלבד. בכרטיס הראשון של כל פרק הוא חסום —
   * אין מעבר אחורה לפרק קודם, ואין יציאה לרשימה דרכו (לשם יש כפתור
   * "חזרה לפרקים" בראש המסך).
   */
  function prev() {
    if (idx > 0) { setIdx(idx - 1); setPicked(null) }
  }

  const orderCorrect = screen?.kind === 'order' && orderPicked.length === (screen.steps?.length ?? 0)
    && orderPicked.every((v, i) => v === i)

  const options = (shuffleChoices && unit && order[`${unit.id}-${idx}`]) || screen?.choices || []
  const isLastExam = isExam && idx === screens.length - 1
  // אי אפשר להתקדם מכרטיס שאלה בלי לסמן תשובה — בלומדה ובמבחן כאחד.
  // כרטיסי לימוד (teach) אין בהם תשובות, ולכן הם פתוחים להמשך.
  const answered = isExam ? examAnswers[idx] !== undefined : picked !== null
  const canContinue = !screen
    ? true
    : screen.kind === 'video'
      ? watched[`${unitId}-${idx}`] === true
      : screen.kind === 'quiz' || screen.kind === 'hook' || screen.kind === 'scenario'
        ? answered
        : screen.kind === 'order'
          ? isExam || orderCorrect        // במבחן מטלת הסדר אינה חוסמת; בלומדה — חוסמת
          : true
  const prevDisabled = idx === 0

  /* ── שער הזכאות ────────────────────────────────────────── */
  if (gate.loading) {
    return <div className="max-w-2xl mx-auto py-16 text-center text-sm text-slate-600">בודק זכאות…</div>
  }

  if (gate.missing.length) {
    return (
      <div className="max-w-2xl mx-auto">
        <PageTitle>{title}</PageTitle>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
          <p className="text-sm font-semibold text-slate-900 mb-2">המבחן ייפתח לאחר השלמת כל הלומדות</p>
          <p className="text-sm text-slate-600 mb-4">
            צריך להשלים כל לומדה ולעבור את המבחן הפנימי שלה. חסר לך:
          </p>
          <ul className="space-y-2">
            {gate.missing.map((m) => (
              <li key={m} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />{m}
              </li>
            ))}
          </ul>
          <Link href="/lectures" className="mt-5 inline-flex items-center rounded-xl bg-slate-900 text-white px-5 py-3 min-h-[48px] text-sm font-semibold">
            חזרה ללומדות
          </Link>
        </div>
      </div>
    )
  }

  /* ── מסך הציון ─────────────────────────────────────────── */
  if (finished) {
    const R = 52
    const C = 2 * Math.PI * R
    return (
      <div className="max-w-2xl mx-auto">
        <PageTitle>{passed ? passedTitle : 'לא עברת את המבחן'}</PageTitle>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden text-center mb-4">
          <div className="relative h-40 w-full">
            <Image src={image} alt={imageAlt} fill sizes="600px" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 to-transparent" />
          </div>
          <div className="p-6">
            <div className="flex justify-center mb-4">
              <svg viewBox="0 0 120 120" className="w-32 h-32">
                <circle cx="60" cy="60" r={R} fill="none" stroke="#e2e8f0" strokeWidth="10" />
                <circle
                  cx="60" cy="60" r={R} fill="none"
                  stroke={passed ? '#16a34a' : '#dc2626'} strokeWidth="10"
                  strokeLinecap="round" strokeDasharray={C}
                  strokeDashoffset={C - (C * score) / 100}
                  transform="rotate(-90 60 60)"
                />
                <text x="60" y="68" textAnchor="middle" fontSize="24" fontWeight="700" fill="#0f172a">{score}</text>
              </svg>
            </div>
            <p className="text-sm text-slate-600 mb-1">
              {examCorrect} מתוך {totalExam} תשובות נכונות · ציון עובר {passScore}
            </p>
            <p className={`text-sm font-semibold mb-5 ${passed ? 'text-green-700' : 'text-red-700'}`}>
              {passed ? 'עברת את הלומדה' : 'לא עברת — אפשר לגשת למבחן שוב בלי לחזור על הלומדה'}
            </p>
            <div className="flex flex-col gap-2">
              {!passed && (
                <button
                  type="button"
                  onClick={() => openUnit(examUnitId)}
                  className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white py-4 px-6 text-base font-bold transition-colors"
                >
                  גש למבחן שוב
                </button>
              )}
              {scoreBack === 'menu' ? (
                <button
                  type="button"
                  onClick={() => openUnit(null)}
                  className="w-full rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 py-4 px-6 text-base font-semibold transition-colors"
                >
                  חזרה לתפריט
                </button>
              ) : (
                <Link
                  href="/lectures"
                  className="w-full rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 py-4 px-6 text-base font-semibold transition-colors text-center"
                >
                  חזרה ללומדות
                </Link>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100">
              {ratingSaved ? (
                <p className="text-sm font-semibold text-green-700">תודה על הדירוג</p>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-800 mb-2">איך הייתה הלומדה?</p>
                  <div className="flex justify-center gap-2" dir="ltr">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`${n} כוכבים`}
                        onClick={() => setRating(n)}
                        className="p-1 transition-transform active:scale-95"
                      >
                        <Star className={`h-9 w-9 transition-colors ${n <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-slate-300'}`} />
                      </button>
                    ))}
                  </div>
                  {rating > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const supabase = createClient()
                        void (async () => {
                          const { data: { session } } = await supabase.auth.getSession()
                          if (!session?.user) return
                          const { error } = await supabase.from('learning_feedback').upsert(
                            { user_id: session.user.id, module_key: moduleKey, rating, updated_at: new Date().toISOString() },
                            { onConflict: 'user_id,module_key' },
                          )
                          if (!error) setRatingSaved(true)
                        })()
                      }}
                      className="mt-3 w-full rounded-xl bg-yellow-500 hover:bg-yellow-600 text-slate-900 font-bold py-3 text-sm transition-colors"
                    >
                      שלח דירוג
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowReview((v) => !v)}
          className="w-full flex items-center justify-between rounded-2xl bg-white border border-slate-200 hover:border-slate-300 px-5 py-4 transition-colors"
        >
          <span className="text-base font-bold text-slate-900">פירוט התשובות</span>
          <span className="flex items-center gap-2 text-xs text-slate-600">
            {examCorrect} נכונות מתוך {totalExam}
            <ChevronRight className={`h-4 w-4 transition-transform ${showReview ? '-rotate-90' : 'rotate-90'}`} />
          </span>
        </button>

        {showReview && (
          <div className="mt-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-100">
              {examIndexes.map((qi, n) => {
                const s = screens[qi]
                const chosen = examAnswers[qi]
                const isRight = Boolean(chosen?.correct)
                const right = (s.choices || []).find((c) => c.correct)
                return (
                  <div key={qi} className="p-4">
                    <div className="flex items-start gap-2 mb-2">
                      <span className={`shrink-0 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${isRight ? 'bg-green-700 text-white' : 'bg-red-600 text-white'}`}>{n + 1}</span>
                      <p className="text-sm font-semibold text-slate-900 leading-6 flex-1">{s.body}</p>
                      <span className={`shrink-0 text-[10px] font-bold rounded-full px-2 py-0.5 ${isRight ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{isRight ? 'נכון' : 'שגוי'}</span>
                    </div>
                    <div className="mr-8 space-y-1.5">
                      <p className={`text-[13px] leading-5 ${isRight ? 'text-green-800' : 'text-red-800'}`}>
                        <span className="font-semibold">התשובה שלך: </span>{chosen?.text || 'לא ענית'}
                      </p>
                      {!isRight && (
                        <p className="text-[13px] leading-5 text-green-800">
                          <span className="font-semibold">התשובה הנכונה: </span>{right?.text}
                        </p>
                      )}
                      {right?.why && (
                        <p className="text-[12px] leading-5 text-slate-600 bg-slate-50 rounded-lg px-3 py-2">{right.why}</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    )
  }

  /* ── רשימת הפרקים ──────────────────────────────────────── */
  if (!unit) {
    const nextUnitIndex = units.findIndex((u) => !doneUnits.includes(u.id))
    return (
      <div className={fullBleedList
        ? 'relative min-h-screen -mx-4 -mt-4 px-4 pt-5 pb-8'
        : 'max-w-2xl mx-auto'}>
        <div className={`relative ${fullBleedList ? 'max-w-2xl mx-auto' : ''}`}>
          <div className="mb-5 flex items-center justify-between">
            <Link
              href="/lectures"
              className="inline-flex items-center rounded-xl border border-slate-300 bg-white/90 px-4 min-h-[44px] text-sm font-semibold text-slate-700 hover:bg-white"
            >
              חזרה ללומדות
            </Link>
            <span className="rounded-full bg-slate-900/90 text-white text-[11px] font-bold px-3 py-1.5">
              {doneUnits.length}/{units.length}
            </span>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-black text-slate-900">{title}</h1>
            <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
          </div>

          <div className="space-y-2.5">
            {units.map((u, i) => {
              const exam = u.id === examUnitId
              const done = exam ? examPassed : doneUnits.includes(u.id)
              const isNext = i === nextUnitIndex
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => openUnit(u.id)}
                  className={`group w-full text-right rounded-2xl bg-white shadow-sm hover:shadow-md transition-all min-h-[68px] flex items-center gap-3 p-3 pl-4 ${
                    exam ? 'ring-2 ring-yellow-500 bg-gradient-to-l from-yellow-50/70 to-white'
                    : isNext ? 'ring-2 ring-slate-900' : 'ring-1 ring-slate-200'
                  }`}
                >
                  <span className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center font-black text-sm ${
                    done ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-700'
                  }`}>
                    {done ? <Check className="h-5 w-5" /> : i + 1}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-bold text-slate-900 leading-tight">{u.title}</span>
                    <span className="flex items-center gap-2 mt-1">
                      <span className="text-[11px] text-slate-600">{u.minutes} דק׳</span>
                      {isNext && !exam && <span className="text-[10px] font-bold text-white bg-slate-900 rounded-full px-2 py-0.5">השלב הבא</span>}
                      {exam && <span className="text-[10px] font-bold text-amber-900 bg-yellow-200 rounded-full px-2 py-0.5">מבחן מסכם · ציון עובר {passScore}</span>}
                      {done && <span className="text-[10px] font-bold text-slate-600 bg-slate-100 border border-slate-200 rounded-full px-2 py-0.5">הושלם</span>}
                    </span>
                  </span>
                  <ChevronLeft className="h-4 w-4 text-slate-300 group-hover:text-slate-600 shrink-0" />
                </button>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  /* ── נגן הפרק ──────────────────────────────────────────── */
  // פס ההתקדמות מציג את הדרך בכל הלומדה — לא רק בפרק הנוכחי
  const screensBefore = units.slice(0, Math.max(0, unitIndex)).reduce((sum, u) => sum + u.screens.length, 0)
  const totalScreens = units.reduce((sum, u) => sum + u.screens.length, 0)
  const progress = Math.round(((screensBefore + idx) / totalScreens) * 100)

  return (
    <div className="max-w-2xl mx-auto">
      <PageTitle>{title}</PageTitle>

      <div className="mb-5">
        <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
          <button
            type="button"
            onClick={() => { setUnitId(null); setIdx(0); setPicked(null) }}
            className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-4 min-h-[44px] text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            חזרה לפרקים
          </button>
          <span>פרק {unit.id} מתוך {units.length} · {idx + 1}/{screens.length}</span>
        </div>
        <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
          <div className="h-full bg-slate-800 transition-all duration-300" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        {screen.image && (
          <figure className="mt-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={screen.image} alt={screen.imageAlt || ''} className="w-full rounded-xl border border-slate-200 bg-white" />
          </figure>
        )}

        {screen.kind === 'teach' && screen.steps && (
          <div className="mt-4 space-y-2">
            {screen.steps.map((st, i) => (
              <div key={st} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                <span className="w-7 h-7 rounded-full bg-slate-800 text-white text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                <span className="text-sm text-slate-800">{st}</span>
              </div>
            ))}
          </div>
        )}

        {screen.kind === 'order' && screen.steps && (
          <div className="mt-4">
            <div className="space-y-2">
              {stepOrder.map((i) => {
                const st = screen.steps![i]
                const pos = orderPicked.indexOf(i)
                const placed = pos >= 0
                const ok = orderChecked && placed && pos === i
                return (
                  <button
                    key={st}
                    data-step-index={i}
                    onClick={() => {
                      if (orderChecked) return
                      setOrderPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))
                    }}
                    className={`w-full text-right rounded-xl border px-4 py-3 min-h-[48px] text-sm flex items-center gap-3 transition-colors ${
                      orderChecked && ok ? 'bg-green-50 border-green-300'
                      : orderChecked && placed ? 'bg-red-50 border-red-300'
                      : placed ? 'bg-slate-100 border-slate-400'
                      : 'bg-white border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      placed ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {placed ? pos + 1 : '·'}
                    </span>
                    <span className="flex-1">{st}</span>
                  </button>
                )
              })}
            </div>
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => setOrderChecked(true)}
                disabled={orderPicked.length !== screen.steps.length}
                className="flex-1 rounded-xl bg-slate-800 text-white py-3 min-h-[48px] text-sm font-semibold disabled:opacity-40"
              >
                <ListOrdered className="h-4 w-4 inline ml-1" /> בדוק סדר
              </button>
              {orderChecked && (
                <button onClick={() => { setOrderPicked([]); setOrderChecked(false) }}
                  className="px-4 rounded-xl border border-slate-300 text-sm min-h-[48px]">נסה שוב</button>
              )}
            </div>
            {orderChecked && (
              <p className={`text-sm mt-3 ${orderCorrect ? 'text-green-700' : 'text-red-700'}`}>
                {orderCorrect
                  ? orderSuccessText
                  : screen.orderHint || 'לא מדויק. הסדר הוא מהשלב הראשון לאחרון — נסה שוב.'}
              </p>
            )}
          </div>
        )}

        {isExam && (
          <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">
            מבחן מסכם — אפשר לשנות תשובה עד ההגשה. הציון יוצג בסוף.
          </p>
        )}

        <h1 className="text-[17px] font-semibold leading-7 text-slate-900 mb-4">{screen.body || screen.title}</h1>
        {screen.body && !['hook', 'quiz', 'scenario'].includes(screen.kind) && screen.title && (
          <p className="text-sm text-slate-600 mb-3">{screen.title}</p>
        )}

        {screen.quote && (
          <blockquote className="border-r-4 border-yellow-500 bg-slate-50 rounded-lg px-4 py-3 mb-4">
            <p className="text-sm text-slate-800 leading-6">{screen.quote.text}</p>
            {!/מצגת/.test(screen.quote.source) && (
              <footer className="text-[11px] text-slate-600 mt-1">— {screen.quote.source}</footer>
            )}
          </blockquote>
        )}

        {screen.bullets && (
          <ul className="space-y-2 mb-2">
            {screen.bullets.map((b) => (
              <li key={b} className="flex gap-2 text-[15px] leading-6 text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-800 mt-2 shrink-0" />
                {b}
              </li>
            ))}
          </ul>
        )}

        {screen.kind === 'video' && (
          <div>
            <div className="rounded-xl overflow-hidden bg-black">
              <video
                key={screen.src}
                src={screen.src}
                poster={screen.poster}
                controls
                playsInline
                className="w-full aspect-video"
                onEnded={() => setWatched((w) => ({ ...w, [`${unitId}-${idx}`]: true }))}
              />
            </div>
            {screen.caption && (
              <p className="text-[13px] leading-6 text-slate-600 mt-3 flex items-start gap-2">
                <PlayCircle className="h-4 w-4 mt-1 text-slate-600 shrink-0" />
                {screen.caption}
              </p>
            )}
            {watched[`${unitId}-${idx}`] !== true && (
              <p className="text-xs text-amber-700 mt-2">אפשר להמשיך אחרי שהקטע יסתיים</p>
            )}
          </div>
        )}

        {(screen.kind === 'quiz' || screen.kind === 'hook' || screen.kind === 'scenario') && (
          <div className="space-y-2 mt-4">
            {options.map((c, i) => {
              const chosen = isExam ? examAnswers[idx] === c : picked === i
              const show = !isExam && picked !== null
              return (
                <button
                  key={i}
                  onClick={() => {
                    if (isExam) { setExamAnswers((a) => ({ ...a, [idx]: c })); return }
                    if (picked !== null) return
                    setPicked(i)
                  }}
                  className={`w-full text-right rounded-xl border px-4 py-3 min-h-[52px] text-sm transition-colors ${
                    show && c.correct ? 'bg-green-50 border-green-300 text-green-900'
                    : show && chosen ? 'bg-red-50 border-red-300 text-red-900'
                    : isExam && chosen ? 'bg-yellow-500/15 border-yellow-500/70 text-slate-900'
                    : 'bg-white border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-start gap-2">
                    {show && c.correct && <Check className="h-4 w-4 mt-1 text-green-600 shrink-0" />}
                    {show && chosen && !c.correct && <X className="h-4 w-4 mt-1 text-red-500 shrink-0" />}
                    <span>{c.text}</span>
                  </span>
                  {show && chosen && (
                    <span className="block text-xs mt-2 opacity-80 leading-5">{c.why}</span>
                  )}
                </button>
              )
            })}
            {!isExam && screen.kind === 'hook' && picked !== null && (
              <p className="text-xs text-slate-600 pt-1">
                זו שאלת פתיחה לדוגמה — היא לא נספרת בציון. הסרטון והשאלות שאחריו יראו את אותו רצף בשטח.
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mt-6">
          <button
            type="button"
            onClick={prev}
            disabled={prevDisabled}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 min-h-[48px] text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            הקודם
          </button>

          {isLastExam ? (
            <button
              onClick={() => { void submitExam() }}
              disabled={submitting || !allAnswered}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-5 py-3 min-h-[48px] text-sm font-semibold disabled:opacity-40"
            >
              {submitting ? 'שולח…' : 'הגש מבחן'}
            </button>
          ) : (
            <button
              onClick={next}
              disabled={!canContinue}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-5 py-3 min-h-[48px] text-sm font-semibold disabled:opacity-40"
            >
              {idx === screens.length - 1 ? (isExam ? 'המשך' : 'סיום הפרק') : 'המשך'}
            </button>
          )}
        </div>

        {submitError && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mt-3">{submitError}</p>
        )}
      </div>
    </div>
  )
}
