'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { loadMyTrainings, type MyTrainingsBundle } from '@/lib/dashboard/myTrainingsData'
import { ClipboardList } from 'lucide-react'
import TrainingsList from '@/components/dashboard/TrainingsList'
import { useSearchParams } from 'next/navigation'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import {
  CATEGORY_LABELS,
  requestCategory,
  sortRequestsForList,
  type RequestCategory,
} from '@/lib/trainingRequests'
import { isDivisionPlus } from '@/lib/permissions'

/**
 * הדף הייעודי לאימונים.
 * לצוות (מגמת הרבנות ומפקד המגמה) זה "אימונים שהוזמנו" — כל הבקשות,
 * כולל אלה שנדחו, עם אישור, דחייה, עריכה ושיבוץ.
 * לחונך זה "האימונים שלי" — מה שהוא הזמין ומה שהוא משובץ אליו.
 */
/**
 * אילו לשוניות סינון מוצגות.
 *
 * "פתוחים" = בקשות שממתינות להחלטה. מי שאינו מאשר אימונים לא רואה
 * אותה — בשבילו זו רשימה של בקשות שאין לו מה לעשות איתן.
 */
const TABS_FOR = (canDecide: boolean): readonly (RequestCategory | 'all')[] =>
  canDecide
    ? (['all', 'open', 'upcoming', 'past', 'closed'] as const)
    : (['all', 'upcoming', 'past', 'closed'] as const)

export default function MyTrainingsClient({
  role,
  roleLoaded,
  initial,
}: {
  role?: string
  roleLoaded?: boolean
  /** נתוני השרת — מגיעים עם העמוד, ולכן אין שלושה גלים בכניסה */
  initial?: MyTrainingsBundle
}) {
  const [requests, setRequests] = useState<any[]>(() => (initial ? sortRequestsForList(initial.requests) : []))
  // איזו קטגוריה מוצגת. 'all' = הכול, בסדר התקני
  const [filter, setFilter] = useState<RequestCategory | 'all'>('all')
  const [requesterNames, setRequesterNames] = useState<Record<string, string>>(initial?.requesterNames ?? {})
  const [userId, setUserId] = useState<string | null>(initial?.userId ?? null)
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(initial?.error ?? null)
  const [version, setVersion] = useState(0)
  // אימון שאליו הגיעו מהתראה — מודגש ונכנס למרכז המסך
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const searchParams = useSearchParams()

  const clearHighlight = useCallback(() => {
    setHighlightId(null)
    // מנקים את הפרמטר, כדי שרענון לא יסמן שוב
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  // קישור לכל אימון: ?focus=<id> — וגם ?request=<id> הישן.
  // גולל אליו ומדגיש אותו — בלי לפתוח דבר. אותו יעד מכל מקום באפליקציה.
  const focusId = searchParams.get('focus') || searchParams.get('request')

  useEffect(() => {
    if (!focusId) return
    setHighlightId(focusId)
    // הפוקוס גובר על הסינון — אחרת האימון יכול להימצא בלשונית אחרת
    setFilter('all')
  }, [focusId])

  // הפרמטר מוסר מהכתובת כדי שרענון לא יפתח שוב — גם אם הכרטיס טרם רונדר
  useEffect(() => {
    if (!focusId) return
    const t = setTimeout(() => {
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, '', window.location.pathname)
      }
    }, 3000)
    return () => clearTimeout(t)
  }, [focusId])

  // גלילה עד שהכרטיס קיים בפועל — הרשימה נטענת באשראי, וטיימר יחיד מפספס
  useEffect(() => {
    if (!focusId) return
    let tries = 0
    const iv = setInterval(() => {
      const el = document.querySelector(`[data-request-id="${CSS.escape(focusId)}"]`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        clearInterval(iv)
        return
      }
      if (++tries > 20) clearInterval(iv)
    }, 300)
    const fallback = setTimeout(clearHighlight, 30000)
    return () => {
      clearInterval(iv)
      clearTimeout(fallback)
    }
  }, [focusId, requests.length, clearHighlight])

  // מגמת הרבנות ומפקד המגמה רואים כל בקשה; קצין וחונך רואים את שלהם בלבד
  const team = isDivisionPlus(role)

  useRealtimeTable(['training_requests', 'training_assignments', 'users'], () =>
    setVersion((v) => v + 1),
  )

  useEffect(() => {
    const supabase = createClient()

    async function load() {
      setLoading(true)
      const supabase2 = createClient()
      const bundle = await loadMyTrainings(supabase2, isDivisionPlus(role))
      if (bundle.error) { setError(bundle.error); setLoading(false); return }
      setUserId(bundle.userId)
      setRequests(sortRequestsForList(bundle.requests))
      setRequesterNames(bundle.requesterNames)
      setLoading(false)
    }

    if (!roleLoaded) return
    if (initial && version === 0) return // הנתונים הגיעו עם העמוד
    load()
  }, [role, roleLoaded, version, initial])

  return (
    <div className="max-w-6xl mx-auto">

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-600 text-sm">שגיאה בטעינת הנתונים: {error}</p>
        </div>
      )}

      {!roleLoaded || (loading && requests.length === 0) ? (
        <div className="animate-pulse space-y-3">
          <div className="h-24 bg-slate-200 rounded-xl" />
          <div className="h-24 bg-slate-200 rounded-xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mb-4" role="tablist" aria-label="סינון אימונים">
            {(TABS_FOR(isDivisionPlus(role)) as readonly (RequestCategory | 'all')[]).map((key) => {
              const count =
                key === 'all' ? requests.length : requests.filter((r) => requestCategory(r) === key).length
              const active = filter === key
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(key)}
                  className={`inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border px-3 text-sm font-bold transition-colors ${
                    active
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {CATEGORY_LABELS[key]}
                  <span
                    className={`inline-flex items-center justify-center min-w-[22px] h-[22px] rounded-full text-xs ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <TrainingsList
            initialExtras={initial ? { assignments: initial.assignments, ratings: initial.ratings, unread: initial.unread } : undefined}
            requests={filter === 'all' ? requests : requests.filter((r) => requestCategory(r) === filter)}
            requesterNames={requesterNames}
            role={role}
            userId={userId}
            showRequester={team}
            highlightId={highlightId}
            onHighlightDone={clearHighlight}
            emptyText={
              filter === 'all'
                ? team
                  ? 'אין אימונים שהוזמנו'
                  : 'אין אימונים להצגה'
                : `אין אימונים ב${CATEGORY_LABELS[filter]}`
            }
            onChanged={() => setVersion((v) => v + 1)}
          />
        </>
      )}
    </div>
  )
}
