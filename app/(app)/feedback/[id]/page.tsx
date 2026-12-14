'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import LoadingCards from '@/components/ui/LoadingCards'
import ErrorNote from '@/components/ui/ErrorNote'
import { Star, CheckCircle2, Home, MessageSquare } from 'lucide-react'

/**
 * טופס משוב לאחר אימון.
 *
 * שבע שאלות סולם הזהות לטופס שהמגמה משתמשת בו היום, ושני שדות פתוחים.
 * הדירוג מפורק לשלושה גורמים — חונך, קצין ואימון — כדי שציון נמוך
 * יידע להצביע על הגורם שאשם ולא על "הכול ביחד".
 *
 * הטופס נגיש למבקש האימון בלבד, ורק אחרי שהאימון סומן כהסתיים.
 */

interface Scale { key: string; label: string; hint: string; group: 'instructor' | 'officer' | 'training' }

const SCALES: Scale[] = [
  { key: 'clarity', label: 'החומר הועבר בצורה ברורה ומסודרת', hint: 'האם הבנת את מה שנלמד', group: 'training' },
  { key: 'realism', label: 'האימון היה רלוונטי ומדמה את המציאות בשטח', hint: 'עד כמה זה דומה למה שקורה באמת', group: 'training' },
  { key: 'tools', label: 'קיבלת כלים מעשיים ליישום בתפקיד', hint: 'משהו שאתה יכול להשתמש בו מחר', group: 'training' },
  { key: 'instructor', label: 'החונך הפגין מקצועיות וענה לשאלות', hint: 'הידע, הבהירות והזמינות שלו', group: 'instructor' },
  { key: 'readiness', label: 'האימון הכין אותך לאתגר המבצעי', hint: 'תחושת מוכנות אחרי האימון', group: 'training' },
  { key: 'officer', label: 'הארגון וההיערכות היו ברמה גבוהה', hint: 'לוחות זמנים, ציוד, תיאום', group: 'officer' },
  { key: 'envelope', label: 'מעטפת האימון הייתה מספקת', hint: 'היערכות, תכנים, תרגול, ליווי אמצעים', group: 'training' },
]

const GROUP_LABEL: Record<Scale['group'], string> = {
  training: 'האימון',
  instructor: 'החונך',
  officer: 'הקצין וההיערכות',
}

export default function FeedbackPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const requestId = params?.id

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notMine, setNotMine] = useState(false)
  const [notFinished, setNotFinished] = useState(false)
  const [already, setAlready] = useState(false)
  const [scores, setScores] = useState<Record<string, number>>({})
  const [keep, setKeep] = useState('')
  const [improve, setImprove] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    if (!requestId) return
    void (async () => {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      const me = session?.user?.id
      if (!me) { setError('לא מחובר'); setLoading(false); return }

      const { data, error: e } = await supabase
        .from('training_requests')
        .select('id,user_id,completed_at,closed_at')
        .eq('id', requestId)
        .maybeSingle()

      if (e) { setError(e.message); setLoading(false); return }
      if (!data) { setError('האימון לא נמצא'); setLoading(false); return }
      if (data.user_id !== me) { setNotMine(true); setLoading(false); return }
      if (!data.completed_at) { setNotFinished(true); setLoading(false); return }

      const { data: existing } = await supabase
        .from('training_feedback')
        .select('id')
        .eq('request_id', requestId)
        .eq('user_id', me)
        .maybeSingle()
      if (existing) setAlready(true)

      setLoading(false)
    })()
  }, [requestId])

  const answered = SCALES.filter((s) => scores[s.key]).length
  const complete = answered === SCALES.length

  async function submit() {
    if (!complete || !requestId) return
    setBusy(true)
    const supabase = createClient()
    const { data, error: e } = await supabase.rpc('submit_feedback', {
      p_request_id: requestId,
      p_clarity: scores.clarity,
      p_realism: scores.realism,
      p_tools: scores.tools,
      p_instructor: scores.instructor,
      p_readiness: scores.readiness,
      p_officer: scores.officer,
      p_envelope: scores.envelope,
      p_keep: keep.trim() || null,
      p_improve: improve.trim() || null,
    })
    setBusy(false)
    const res = data as { ok: boolean } | null
    if (!e && res?.ok) setDone(true)
    else setError(e?.message || 'שליחת המשוב נכשלה')
  }

  if (loading) return <div className="max-w-2xl mx-auto"><LoadingCards /></div>
  if (error) return <div className="max-w-2xl mx-auto"><ErrorNote message={error} /></div>

  if (notMine) {
    return <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center">
      <p className="text-sm font-bold text-slate-900 mb-1">המשוב הזה אינו שלך</p>
      <p className="text-xs text-slate-600">רק מי שהזמין את האימון ממלא עליו משוב.</p>
    </div>
  }
  if (notFinished) {
    return <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center">
      <p className="text-sm font-bold text-slate-900 mb-1">האימון טרם הסתיים</p>
      <p className="text-xs text-slate-600">המשוב ייפתח אחרי שהקצין או החונך יסמנו שהאימון הסתיים.</p>
    </div>
  }
  if (already || done) {
    return <div className="max-w-2xl mx-auto bg-white rounded-2xl border-2 border-emerald-300 p-8 text-center">
      <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto mb-3" />
      <p className="text-base font-bold text-slate-900 mb-1">{done ? 'תודה על המשוב' : 'כבר מילאת משוב'}</p>
      <p className="text-xs text-slate-600 mb-5">
        {done ? 'המשוב נשלח למגמת הרבנות ולמי שהעביר את האימון.' : 'אפשר לעדכן אותו — פנה למגמת הרבנות.'}
      </p>
      <button
        type="button"
        onClick={() => router.push('/dashboard')}
        className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-slate-900 text-white font-bold text-sm"
      >
        <Home className="h-4 w-4" /> חזרה לבית
      </button>
    </div>
  }

  return (
    <div className="max-w-2xl mx-auto pb-24">
      <div className="bg-white rounded-2xl border-2 border-violet-200 p-5 mb-4">
        <div className="flex items-center gap-2 mb-1">
          <MessageSquare className="h-5 w-5 text-violet-600" />
          <h1 className="text-lg font-bold text-slate-900">משוב על האימון</h1>
        </div>
        <p className="text-[12px] text-slate-600 leading-5">
          דקה אחת. הדירוג שלך קובע איך ייראה האימון הבא — ומועבר למגמת הרבנות
          ולמי שהעביר את האימון.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-violet-500 transition-all" style={{ width: `${Math.round((answered / SCALES.length) * 100)}%` }} />
          </div>
          <span className="text-[11px] font-bold text-slate-600 shrink-0">{answered}/{SCALES.length}</span>
        </div>
      </div>

      <div className="space-y-3">
        {SCALES.map((s, idx) => {
          const prev = idx > 0 ? SCALES[idx - 1] : null
          const showGroup = !prev || prev.group !== s.group
          return (
            <div key={s.key}>
              {showGroup && (
                <p className="text-[11px] font-bold text-slate-600 mb-1.5 mt-4 pr-1">{GROUP_LABEL[s.group]}</p>
              )}
              <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-900 leading-6 mb-0.5">{s.label}</p>
                <p className="text-[11px] text-slate-600 mb-3">{s.hint}</p>
                <div className="flex justify-between gap-1.5" dir="ltr">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = (scores[s.key] || 0) >= n
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-label={`${s.label} — ${n}`}
                        onClick={() => setScores((v) => ({ ...v, [s.key]: n }))}
                        className="flex-1 min-h-[44px] rounded-xl border transition-colors flex items-center justify-center"
                        style={{
                          borderColor: active ? '#7c3aed' : '#e2e8f0',
                          background: active ? '#f5f3ff' : '#fff',
                        }}
                      >
                        <Star className={`h-5 w-5 ${active ? 'fill-violet-500 text-violet-500' : 'text-slate-300'}`} />
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 mt-4 space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-1" htmlFor="keep">נקודות לשימור</label>
          <p className="text-[11px] text-slate-600 mb-2">מה עבד טוב ואסור לשנות</p>
          <textarea
            id="keep"
            value={keep}
            onChange={(e) => setKeep(e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-800/20"
            placeholder="אפשר להשאיר ריק"
          />
        </div>
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-1" htmlFor="improve">נקודות לשיפור</label>
          <p className="text-[11px] text-slate-600 mb-2">מה היה חסר או מה לשנות בפעם הבאה</p>
          <textarea
            id="improve"
            value={improve}
            onChange={(e) => setImprove(e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-800/20"
            placeholder="אפשר להשאיר ריק"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={submit}
        disabled={!complete || busy}
        className="mt-4 w-full min-h-[52px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 text-white font-bold transition-colors"
      >
        {busy ? 'שולח...' : complete ? 'שלח משוב' : `השלם את ${SCALES.length - answered} הדירוגים שנותרו`}
      </button>
    </div>
  )
}
