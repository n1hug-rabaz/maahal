'use client'

import { useEffect, useRef, useState } from 'react'
import { X, Check } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import CloseButton from '@/components/ui/CloseButton'
import { createClient } from '@/lib/supabase/client'
import type { Assignment } from '@/lib/trainingAssignments'
import ModalFooter from '@/components/ui/ModalFooter'

interface Person {
  user_id: string
  full_name: string
  rank: string
  role: string
}

/**
 * אישור אימון ושיבוץ.
 *
 * קצין אחד בדיוק — חובה. חונכים — כמה שרוצים, ואחד מהם מוכרז כחונך מוביל,
 * שזה שאיתו יוצרים קשר והטלפון שלו מוצג בכרטיס. חונכים בלי מוביל אינם
 * אפשריים, ואין אישור בלי קצין. הכללים נאכפים גם במסד הנתונים.
 */
export default function ApproveTrainingModal({
  open,
  onClose,
  onSubmit,
  initialAssignments = [],
}: {
  open: boolean
  onClose: () => void
  onSubmit: (officerId: string, instructorIds: string[], leadId: string | null) => Promise<string | null>
  /** השיבוץ הקיים, כשמעדכנים שיבוץ של אימון מאושר */
  initialAssignments?: Assignment[]
}) {
  const [officers, setOfficers] = useState<Person[]>([])
  const [instructors, setInstructors] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [officerId, setOfficerId] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [leadId, setLeadId] = useState<string | null>(null)

  // הכפתור פעיל רק כשהשיבוץ תקין — במקום שגיאה אחרי לחיצה
  const canSubmit = Boolean(officerId) && (picked.length === 0 || Boolean(leadId))

  // מפתח יציב לשיבוץ הקיים. תלות במערך עצמו גרמה לטעינה חוזרת בכל רינדור —
  // כלומר לפופ־אפ שמרצד.
  const initialKey = initialAssignments
    .map((a) => `${a.user_id}:${a.assignment_role}:${a.is_lead_instructor ? 1 : 0}`)
    .join('|')
  const initialRef = useRef(initialAssignments)
  useEffect(() => {
    initialRef.current = initialAssignments
  }, [initialAssignments])

  useEffect(() => {
    if (!open) return
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      const supabase = createClient()
      const { data, error: e } = await supabase.rpc('soldiers_roster')
      if (cancelled) return
      if (e) {
        setError('טעינת הסגל נכשלה: ' + e.message)
        setLoading(false)
        return
      }
      const rows = (data as any[]) || []
      setOfficers(
        rows
          .filter((r) => r.role === 'admin')
          .map((r) => ({ user_id: r.user_id, full_name: r.full_name, rank: r.rank, role: r.role }))
      )
      setInstructors(
        rows
          .filter((r) => r.role === 'instructor')
          .map((r) => ({ user_id: r.user_id, full_name: r.full_name, rank: r.rank, role: r.role }))
      )

      // שיבוץ קיים — נטען לסימון
      const current = initialRef.current
      setOfficerId(current.find((a) => a.assignment_role === 'officer')?.user_id ?? null)
      setPicked(current.filter((a) => a.assignment_role === 'instructor').map((a) => a.user_id))
      setLeadId(current.find((a) => a.is_lead_instructor)?.user_id ?? null)

      setLoading(false)
    }

    load()
    return () => { cancelled = true }
  }, [open, initialKey])

  function toggleInstructor(id: string) {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]
    setPicked(next)
    // המוביל חייב להיות מבין המסומנים; אם הוסר — עוברים לראשון שנותר.
    // חישוב מחוץ ל-updater: קריאה ל-setState בתוכו נחשבת לתופעת לוואי.
    if (!leadId || (!next.includes(leadId) && leadId !== officerId)) {
      setLeadId(next[0] ?? null)
    }
  }

  async function handleSubmit() {
    if (!officerId) {
      setError('חובה לשבץ קצין לאימון')
      return
    }
    if (picked.length > 0 && !leadId) {
      setError('יש לבחור חונך מוביל מבין החונכים שסימנת')
      return
    }
    setBusy(true)
    const err = await onSubmit(officerId, picked, picked.length > 0 ? leadId : null)
    setBusy(false)
    if (err) {
      setError(err)
      return
    }
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} label="אישור אימון ושיבוץ">
      <div
        className="bg-white w-full max-w-lg max-h-full rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onKeyDown={(e) => {
          // Enter מאשר מכל מקום בחלון; רווח/Enter על תיבה מסומנת נשארים כמו שהם
          if (e.key === 'Enter' && !(e.target as HTMLElement).closest('textarea')) {
            e.preventDefault()
            if (!busy && !loading) handleSubmit()
          }
        }}
      >
        <div className="bg-[#1E293B] px-5 py-4 flex items-center justify-between shrink-0 relative">
          <h2 className="text-white font-bold text-lg">אישור אימון ושיבוץ</h2>
          <CloseButton
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          />
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="text-slate-600 py-6 text-center">טוען את הסגל…</p>
          ) : (
            <>
              <div className="mb-5">
                <h3 className="font-bold text-slate-900 mb-1">קצין</h3>
                <p className="text-xs text-slate-600 mb-3">קצין אחד לאימון — חובה. אפשר להכריז עליו כמוביל</p>
                {officers.length === 0 ? (
                  <p className="text-sm text-slate-600">לא הוגדרו קצינים במגמה</p>
                ) : (
                  <div className="space-y-2">
                    {officers.map((o) => (
                      <label
                        key={o.user_id}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          officerId === o.user_id ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="officer"
                          className="w-5 h-5 accent-blue-600"
                          checked={officerId === o.user_id}
                          onChange={() => setOfficerId(o.user_id)}
                        />
                        <span className="text-sm font-medium text-slate-800 flex-1">
                          {o.rank} {o.full_name}
                        </span>
                        {officerId === o.user_id && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => { e.preventDefault(); setLeadId(leadId === o.user_id ? null : o.user_id) }}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setLeadId(leadId === o.user_id ? null : o.user_id) } }}
                            className={`shrink-0 inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border transition-colors ${
                              leadId === o.user_id
                                ? 'bg-green-700 text-white border-green-600 font-bold'
                                : 'bg-white text-slate-600 border-slate-300'
                            }`}
                          >
                            <span className={`h-3 w-3 rounded-full border-2 ${leadId === o.user_id ? 'border-white bg-white' : 'border-slate-400'}`} />
                            מוביל
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="mb-2">
                <h3 className="font-bold text-slate-900 mb-1">חונכים</h3>
                <p className="text-xs text-slate-600 mb-3">
                  לא חובה. אם סימנת — חייב להיות מוביל אחד בלבד: חונך או הקצין. איתו יוצרים קשר
                </p>
                {instructors.length === 0 ? (
                  <p className="text-sm text-slate-600">לא הוגדרו חונכים במגמה</p>
                ) : (
                  <div className="space-y-2">
                    {instructors.map((i) => (
                      <div
                        key={i.user_id}
                        className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                          picked.includes(i.user_id) ? 'border-blue-500 bg-blue-50' : 'border-slate-200'
                        }`}
                      >
                        <label className="flex items-center gap-3 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            className="w-5 h-5 accent-blue-600"
                            checked={picked.includes(i.user_id)}
                            onChange={() => toggleInstructor(i.user_id)}
                          />
                          <span className="text-sm font-medium text-slate-800">
                            {i.rank} {i.full_name}
                          </span>
                        </label>
                        {picked.includes(i.user_id) && (
                          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                            <input
                              type="radio"
                              name="lead"
                              className="w-4 h-4 accent-green-600"
                              checked={leadId === i.user_id}
                              onChange={() => setLeadId(i.user_id)}
                            />
                            מוביל
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {error && (
                <div className="mt-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}
            </>
          )}
        </div>

        {!canSubmit && (
          <p className="px-1 pb-2 text-[11px] font-semibold text-amber-700">
            {!officerId ? 'בחר קצין לאימון' : 'בחר מוביל — חונך או הקצין'}
          </p>
        )}

        <ModalFooter
          onClose={onClose}
          onSubmit={handleSubmit}
          label="אישור ושיבוץ"
          busyLabel="מאשר…"
          busy={busy}
          disabled={loading || !canSubmit}
          tone="primary"
          icon={<Check size={16} />}
        />
      </div>
    </Modal>
  )
}
