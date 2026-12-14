'use client'

import { useEffect, useRef, useState } from 'react'
import { X, Copy, Check } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import CredentialsCard from '@/components/admin/CredentialsCard'
import { IDF_RANK_GROUPS, ROLE_LABELS, resolveRole, isOfficerRank } from '@/lib/roles'
import type { SoldierNode } from './SoldierCard'
import { createClient } from '@/lib/supabase/client'
import { generateUserCode } from '@/lib/userCode'
import { generatePassword } from '@/lib/generatePassword'

export interface SoldierFormValues {
  fullName: string
  personalId: string
  rank: string
  phone: string
  password: string
  militaryRole: string
  commanderId: string | null
}

const EMPTY: SoldierFormValues = {
  fullName: '',
  personalId: '',
  rank: '',
  phone: '',
  password: '',
  militaryRole: '',
  commanderId: null,
}

export default function SoldierFormModal({
  open,
  onClose,
  mode,
  isCommander = false,
  parentCommanderId = null,
  defaultCommanderId = null,
  hasRoot = false,
  soldierRanksOnly = false,
  initial,
  soldiers,
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  mode: 'create' | 'edit'
  isCommander?: boolean
  parentCommanderId?: string | null
  defaultCommanderId?: string | null
  hasRoot?: boolean
  /** קצין מזין דרגות חיילים בלבד — בלי דרגות קצינים */
  soldierRanksOnly?: boolean
  initial?: SoldierNode | null
  soldiers: SoldierNode[]
  onSubmit: (values: SoldierFormValues) => Promise<string | null>
}) {
  const [values, setValues] = useState<SoldierFormValues>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState<{ code: string; password: string } | null>(null)
  const [copied, setCopied] = useState(false)

  // חתימת התוכן במקום זהות האובייקט: אחרת טעינה מחדש של העץ (realtime)
  // הייתה מאפסת את הטופס תוך כדי הקלדה.
  const initialKey = initial
    ? `${initial.user_id}:${initial.full_name}:${initial.personal_id}:${initial.rank}:${initial.phone ?? ''}:${initial.military_role ?? ''}:${initial.commander_id ?? ''}`
    : ''
  const initialRef = useRef(initial)
  useEffect(() => {
    initialRef.current = initial
  }, [initial])

  useEffect(() => {
    if (!open) {
      // סגירת המודאל מוחקת את פרטי הכניסה מהזיכרון — סיסמה לא נשמרת במצב הרכיב
      setCreated(null)
      setValues((v) => ({ ...v, password: '' }))
      return
    }
    // פתיחה מחדש תמיד מתחילה בטופס — לא במסך "נוצר", גם אם זה עתה נוצר חייל
    setCreated(null)
    setError(null)
    setSaving(false)
    const initial = initialRef.current
    if (mode === 'edit' && initial) {
      setValues({
        fullName: initial.full_name,
        personalId: initial.personal_id,
        rank: initial.rank,
        phone: initial.phone || '',
        password: '',
        militaryRole: initial.military_role || '',
        commanderId: initial.commander_id,
      })
    } else {
      setValues({ ...EMPTY, commanderId: parentCommanderId ?? defaultCommanderId })
    }
  }, [open, mode, initialKey, parentCommanderId, defaultCommanderId])

  const set = <K extends keyof SoldierFormValues>(k: K, v: SoldierFormValues[K]) =>
    setValues((p) => ({ ...p, [k]: v }))

  const isRoot = isCommander
  const previewRole = resolveRole(values.rank, isRoot)

  // רק מפקד המגמה והקצינים יכולים להיות מפקדים ישירים — חיילים לא נכנסים לרשימה
  const commanderOptions = soldiers.filter(
    (s) =>
      s.id !== initial?.id &&
      (s.role === 'division_admin' || s.role === 'admin' || isOfficerRank(s.rank))
  )

  // ביצירת חייל חדש — קוד משתמש וסיסמה ראשונית נוצרים מראש ומוצגים בטופס
  useEffect(() => {
    if (mode !== 'create' || !open) return
    let alive = true
    void (async () => {
      const supabase = createClient()
      const { data } = await supabase.rpc('next_user_code')
      if (!alive) return
      const code = (data as string) || generateUserCode()
      setValues((v) => (v.personalId || v.password ? v : { ...v, personalId: code, password: generatePassword() }))
    })()
    return () => { alive = false }
  }, [mode, open])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    // כל השדות חובה — חייל בלי טלפון או בלי תפקיד אינו רשומה תקינה
    const missing: string[] = []
    if (!values.fullName.trim()) missing.push('שם מלא')
    if (!values.personalId.trim()) missing.push('קוד משתמש')
    if (!values.rank) missing.push('דרגה')
    if (!values.militaryRole.trim()) missing.push('תפקיד צבאי')
    if (!values.phone.trim()) missing.push('טלפון')
    if (!isRoot && !values.commanderId) missing.push('מפקד ישיר')
    if (mode === 'create' && !values.password.trim()) missing.push('סיסמה ראשונית')
    if (missing.length) return setError(`חסרים שדות חובה: ${missing.join(', ')}`)

    setSaving(true)
    const err = await onSubmit(values)
    setSaving(false)
    if (err) { setError(err); return }
    if (mode === 'create') {
      setCreated({ code: values.personalId.trim(), password: values.password })
      return
    }
    onClose()
  }

  const inputCls =
    'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[44px]'

  if (created) {
    return (
      <Modal open={open} onClose={onClose} label="החייל נוצר">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6 space-y-4 text-center">
          <h2 className="font-serif text-xl font-bold text-slate-900 mb-2">החייל נוצר</h2>
          <CredentialsCard
            title="פרטי התחברות"
            subtitle="העבר את הפרטים לחייל. הסיסמה מוצגת פעם אחת ואינה נשמרת במערכת."
            code={created.code}
            password={created.password}
            onClose={onClose}
          />
        </div>
      </Modal>
    )
  }

  return (
    <Modal open={open} onClose={onClose} label={mode === 'create' ? 'הוספת חייל' : 'עריכת חייל'}>
      <form
        noValidate
        onSubmit={handleSubmit}
        className="bg-white w-full max-w-lg max-h-full rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="bg-[#1E293B] px-5 py-4 flex items-center justify-between shrink-0">
          <h2 className="text-white font-bold text-lg">
            {mode === 'create' ? 'הוספת חייל' : 'עריכת פרטי חייל'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירה"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-3.5">
          <div>
            <label className="block text-sm text-slate-600 mb-1">שם מלא *</label>
            <input
              className={inputCls}
              value={values.fullName}
              onChange={(e) => set('fullName', e.target.value)}
              placeholder="לדוגמה: ישראל ישראלי"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm text-slate-600 mb-1">קוד משתמש *</label>
              <input
                className={inputCls}
                value={values.personalId}
                onChange={(e) => set('personalId', e.target.value)}
                placeholder="2345678"
              />
            </div>
            <div>
              <label className="block text-sm text-slate-600 mb-1">טלפון</label>
              <input
                className={inputCls}
                required
                type="tel"
                value={values.phone}
                onChange={(e) => set('phone', e.target.value)}
                placeholder="0500000000"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm text-slate-600 mb-1">דרגה *</label>
            <select
              className={inputCls}
              value={values.rank}
              onChange={(e) => set('rank', e.target.value)}
            >
              <option value="">— בחר דרגה —</option>
              {IDF_RANK_GROUPS.map((group) => {
                // חיילי המגמה אינם נגדים: כאן מוצגות דרגות חיילים וקצינים בלבד.
                // דרגות נגדים שייכות למסך ניהול המשתמשים.
                if (group.label === 'נגדים') return null
                if (soldierRanksOnly && group.label !== 'חיילים') return null
                return (
                  <optgroup key={group.label} label={group.label}>
                    {group.ranks.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </optgroup>
                )
              })}
            </select>
          </div>

          <div>
            <label className="block text-sm text-slate-600 mb-1">תפקיד צבאי</label>
            <input
              className={inputCls}
              required
              value={values.militaryRole}
              onChange={(e) => set('militaryRole', e.target.value)}
              placeholder="לדוגמה: חונך"
            />
            <p className="text-xs text-slate-600 mt-1">
              מוצג בברכת המשתמש ובפרופיל שלו.
            </p>
          </div>

          {/* שיוך בעץ — בהוספה בוחרים לאן לשייך, בעריכה אפשר להעביר */}
          {(mode === 'edit' || hasRoot) && (
            <div>
              <label className="block text-sm text-slate-600 mb-1">מפקד ישיר</label>
              <select
                className={inputCls}
                required={!isRoot}
                value={values.commanderId || ''}
                onChange={(e) => set('commanderId', e.target.value || null)}
              >
                {/* "ראש העץ" רק למי שהוא כבר ראש העץ — כדי שלא יהיה קידום בטעות */}
                {(initial ? initial.commander_id === null : !hasRoot) && (
                  <option value="">— ללא מפקד (ראש העץ) —</option>
                )}
                {commanderOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.rank})
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'create' && (
            <div>
              <label className="block text-sm text-slate-600 mb-1">סיסמה ראשונית</label>
              <input
                type="text"
                readOnly
                aria-readonly="true"
                className={`${inputCls} bg-slate-50 text-slate-700 font-mono`}
                value={values.password}
              />
              <p className="text-xs text-slate-600 mt-1">
                נוצרת אוטומטית, שונה מקוד המשתמש, ומוצגת להעתקה בסיום.
              </p>
            </div>
          )}

          {/* תצוגה מקדימה של התפקיד הנגזר */}
          <div className="bg-slate-50 rounded-lg px-3 py-2.5 flex items-center justify-between">
            <span className="text-xs text-slate-600">תפקיד במערכת (נגזר מהדרגה)</span>
            <span className="text-sm font-bold text-[#1E293B]">{ROLE_LABELS[previewRole]}</span>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2.5">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 flex gap-2 shrink-0">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 bg-[#1E293B] hover:bg-[#0F172A] disabled:opacity-50 text-white font-bold rounded-lg py-2.5 min-h-[44px] transition-colors"
          >
            {saving ? 'שומר…' : mode === 'create' ? 'הוספה' : 'שמירה'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 rounded-lg border border-slate-300 text-slate-600 font-semibold hover:bg-slate-50 min-h-[44px] transition-colors"
          >
            ביטול
          </button>
        </div>
      </form>
    </Modal>
  )
}
