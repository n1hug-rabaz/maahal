'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import CloseButton from '@/components/ui/CloseButton'
import ModalFooter from '@/components/ui/ModalFooter'

/**
 * דחיית בקשת אימון — סיבת הדחייה היא שדה חובה.
 * הסיבה נשמרת ומוצגת מתחת לתגית "נדחה" בכרטיס האימון.
 * החובה נאכפת גם במסד הנתונים, לא רק כאן.
 */
export default function RejectTrainingModal({
  open,
  onClose,
  onSubmit,
  mode = 'reject',
}: {
  open: boolean
  onClose: () => void
  onSubmit: (reason: string) => Promise<string | null>
  /** 'cancel' = ביטול אימון שכבר אושר */
  mode?: 'reject' | 'cancel'
}) {
  const isCancel = mode === 'cancel'
  const T = isCancel
    ? { title: 'ביטול אימון', label: 'סיבת הביטול', question: 'למה האימון מבוטל?', action: 'ביטול האימון' }
    : { title: 'דחיית בקשת אימון', label: 'סיבת הדחייה', question: 'למה האימון נדחה?', action: 'דחיית האימון' }
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setReason('')
      setError(null)
      setBusy(false)
    }
  }, [open])

  async function handleSubmit() {
    if (!reason.trim()) {
      setError(isCancel ? 'חובה לציין סיבת ביטול' : 'חובה לציין סיבת דחייה')
      return
    }
    setBusy(true)
    const err = await onSubmit(reason.trim())
    setBusy(false)
    if (err) {
      setError(err)
      return
    }
    onClose()
  }

  return (
    <Modal open={open} onClose={onClose} label={T.title}>
      <div className="bg-white w-full max-w-lg max-h-full rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="bg-[#1E293B] px-5 py-4 flex items-center justify-between shrink-0 relative">
          <h2 className="text-white font-bold text-lg">{T.title}</h2>
          <CloseButton
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          />
        </div>

        <div className="px-5 py-4">
          <label htmlFor="rejectReason" className="block text-sm font-medium text-slate-700 mb-1">
            {T.label} <span className="text-red-600">*</span>
          </label>
          <textarea
            id="rejectReason"
            value={reason}
            onChange={(e) => { setReason(e.target.value); setError(null) }}
            rows={4}
            required
            onKeyDown={(e) => {
              // Enter שולח גם מתוך תיבת הטקסט, כמו בטופס רגיל
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                if (!busy) handleSubmit()
              }
            }}
            placeholder={T.question}
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
          />
          <p className="text-xs text-slate-600 mt-2">
            הסיבה תוצג למזמין האימון מתחת לתגית הסטטוס.
          </p>

          {error && (
            <div className="mt-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <ModalFooter
          onClose={onClose}
          onSubmit={handleSubmit}
          label={T.action}
          busyLabel={isCancel ? 'מבטל…' : 'דוחה…'}
          busy={busy}
          tone="danger"
          icon={<X size={16} />}
        />
      </div>
    </Modal>
  )
}
