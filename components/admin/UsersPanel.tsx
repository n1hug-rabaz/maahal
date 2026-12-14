'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { generateUserCode } from '@/lib/userCode'
import { generatePassword } from '@/lib/generatePassword'
import CredentialsCard from '@/components/admin/CredentialsCard'
import { IDF_RANK_GROUPS } from '@/lib/roles'
import { canManageUser } from '@/lib/permissions'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { formatDateDMY } from '@/lib/formatDate'
import { Search, Pencil, Trash2, Users, ChevronDown, ChevronLeft, UserPlus, Copy, Check } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import CloseButton from '@/components/ui/CloseButton'

export interface AdminUserRow {
  id: string
  personal_id: string | null
  full_name: string | null
  role: string | null
  military_rank: string | null
  military_role: string | null
  phone: string | null
  unit_symbol: string | null
  created_at: string | null
}

const ROLE_LABEL: Record<string, string> = {
  super_admin: 'מגמת הרבנות',
  division_admin: 'מפקד מגמה',
  admin: 'קצין',
  instructor: 'חונך',
  user: 'משתמש',
}

const NO_UNIT = 'ללא סימול יחידה'

function formatJoinDate(v: string | null): string {
  return formatDateDMY(v) || '—'
}

export default function UsersPanel({
  currentUserId,
  currentRole,
  initial,
}: {
  currentUserId: string | null
  currentRole?: string
  /** נתוני השרת — רשימת המשתמשים וחיילי המגמה, בלי בקשה מהדפדפן */
  initial?: { users: AdminUserRow[]; soldierUserIds: string[] }
}) {
  const [users, setUsers] = useState<AdminUserRow[]>(initial?.users ?? [])
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [editUser, setEditUser] = useState<AdminUserRow | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // מזהי המשתמשים שהם חיילי מגמה — מוחרגים מרשימת המשתמשים
  const [soldierUserIds, setSoldierUserIds] = useState<Set<string>>(new Set(initial?.soldierUserIds ?? []))

  async function refresh() {
    const supabase = createClient()
    const [{ data, error }, { data: soldierRows }] = await Promise.all([
      supabase
        .from('users')
        .select('id, personal_id, full_name, role, military_rank, military_role, phone, unit_symbol, created_at')
        .order('unit_symbol', { ascending: true })
        .order('full_name', { ascending: true }),
      supabase.from('soldiers').select('user_id'),
    ])

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }
    // חיילי המגמה הם משתמשים, אבל מנוהלים במסך "ניהול חיילי המגמה" —
    // לכן הם מוחרגים מכאן כדי שלא יופיעו פעמיים בשני מסכים.
    setSoldierUserIds(new Set((soldierRows || []).map((s: { user_id: string }) => s.user_id)))
    setUsers((data as AdminUserRow[]) || [])
    setLoading(false)
  }

  useEffect(() => {
    if (initial) return // הרשימה הגיעה מהשרת
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // עדכון חי: משתמשים וחיילים מתעדכנים כאן בלי רענון
  useRealtimeTable(['users', 'soldiers'], refresh)

  // מנהל המערכת לא רואה את עצמו, וחיילי המגמה מנוהלים במסך החיילים.
  // גם מגמת הרבנות עצמה לא מופיעה כאן — כמו החיילים, היא מנוהלת במקומה.
  // שורה שאין הרשאה לפעול עליה פשוט לא מציגה כפתורי עריכה ומחיקה.
  // מה שהודגש בחיפוש שאושר ב-Enter: כל המשתמשים שהתאימו לאותה שאילתה
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set())

  /** Enter בחיפוש: מדגיש את כל מי שמתאים, כדי שיהיה קל לראות את הקבוצה */
  function applySearch() {
    const q = query.trim().toLowerCase()
    if (!q) {
      setHighlightIds(new Set())
      return
    }
    const ids = new Set(filteredUsers.map((u) => u.id))
    setHighlightIds(ids)
    // פותחים את כל הקבוצות, אחרת ההדגשה נסתרת בקבוצה מקופלת
    setCollapsed({})
    // גוללים לראשון שנמצא
    setTimeout(() => {
      const first = document.querySelector('[data-user-match="1"]')
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 120)
  }

  const visibleUsers = useMemo(
    () =>
      users.filter(
        (u) => u.id !== currentUserId && u.role !== 'super_admin' && !soldierUserIds.has(u.id)
      ),
    [users, currentUserId, soldierUserIds]
  )

  // חיפוש בעברית — סינון בצד הלקוח (Postgres ilike לא אמין עם עברית)
  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return visibleUsers
    return visibleUsers.filter((u) =>
      [u.full_name, u.personal_id, u.unit_symbol, u.military_rank, u.military_role, u.phone]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [visibleUsers, query])

  // קיבוץ לקטגוריות לפי סימול יחידה
  const groups = useMemo(() => {
    const map = new Map<string, AdminUserRow[]>()
    for (const u of filteredUsers) {
      const key = (u.unit_symbol || '').trim() || NO_UNIT
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(u)
    }
    return Array.from(map.entries())
      .map(([unit, list]) => ({
        unit,
        list: [...list].sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'he')),
      }))
      .sort((a, b) => {
        if (a.unit === NO_UNIT) return 1
        if (b.unit === NO_UNIT) return -1
        return a.unit.localeCompare(b.unit, 'he')
      })
  }, [filteredUsers])

  async function confirmDelete() {
    if (!deleteTarget) return
    setBusy(true)
    setDeleteError(null)
    const supabase = createClient()
    const { error } = await supabase.rpc('admin_delete_user', { p_user_id: deleteTarget.id })
    setBusy(false)
    if (error) {
      setDeleteError(error.message)
      return
    }
    setDeleteTarget(null)
    await refresh()
  }

  return (
    <section>
      {/* כותרת הפאנל + חיפוש */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-600 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setHighlightIds(new Set())
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  applySearch()
                }
                if (e.key === 'Escape') {
                  setQuery('')
                  setHighlightIds(new Set())
                }
              }}
              placeholder="חיפוש לפי שם, מ.א/מ. יחידה"
              aria-label="חיפוש משתמשים"
              className="w-full min-h-[44px] pr-10 pl-4 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold text-slate-600">
              {query.trim()
                ? `${filteredUsers.length} מתוך ${visibleUsers.length} מוצגים`
                : `${users.length} במערכת · ${visibleUsers.length} מוצגים`}
            </span>
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 bg-[#1E293B] hover:bg-[#0F172A] text-white font-bold text-sm rounded-lg transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              הוספת משתמש
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="text-red-600 text-sm bg-red-50 p-3 rounded-lg mb-4" role="alert">
          שגיאה בטעינת המשתמשים: {error}
        </div>
      )}

      {loading ? (
        <div className="animate-pulse space-y-3">
          <div className="h-20 bg-slate-200 rounded-xl" />
          <div className="h-20 bg-slate-200 rounded-xl" />
        </div>
      ) : groups.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
          <p className="text-slate-600">
            {query.trim() ? 'לא נמצאו משתמשים מתאימים לחיפוש' : 'אין משתמשים להצגה'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map(({ unit, list }) => {
            const isOpen = !collapsed[unit]
            return (
              <div key={unit}>
                {/* כותרת הקטגוריה — סימול יחידה */}
                <button
                  type="button"
                  onClick={() => setCollapsed((s) => ({ ...s, [unit]: isOpen }))}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-2 mb-2 px-1 min-h-[44px] text-right"
                >
                  <span className="flex items-center gap-2">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-600" />
                    ) : (
                      <ChevronLeft className="w-4 h-4 text-slate-600" />
                    )}
                    <span className={`font-bold ${unit === NO_UNIT ? 'text-amber-700' : 'text-slate-900'}`}>
                      {unit}:
                    </span>
                  </span>
                  <span className="text-sm text-slate-600">{list.length} חיילים</span>
                </button>

                {isOpen && (
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <div className="divide-y divide-slate-200">
                      {list.map((u) => (
                        <div
                          key={u.id}
                          data-user-match={highlightIds.has(u.id) ? '1' : undefined}
                          className={`flex items-center gap-3 px-5 py-4 transition-colors ${
                            highlightIds.has(u.id)
                              ? 'bg-blue-50 ring-2 ring-blue-400 ring-inset'
                              : ''
                          }`}
                        >
                          <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div>
                              <p className="text-xs text-slate-600">דרגה</p>
                              <p className="text-sm font-medium text-slate-900">{u.military_rank || '—'}</p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-600">שם</p>
                              <p className="text-sm font-medium text-slate-900">{u.full_name || '—'}</p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-600">קוד משתמש</p>
                              <p className="text-sm text-slate-900">
                                <span dir="ltr">{u.personal_id || '—'}</span>
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-600">טלפון</p>
                              <p className="text-sm text-slate-900">
                                <span dir="ltr">{u.phone || '—'}</span>
                              </p>
                            </div>
                          </div>

                          {/* כפתורי עריכה ומחיקה מופיעים רק כשיש הרשאה לפעול על השורה הזו */}
                          {canManageUser(currentRole, currentUserId, u) && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditUser(u)}
                                aria-label={`עריכת ${u.full_name || 'המשתמש'}`}
                                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                              >
                                <Pencil className="w-5 h-5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => { setDeleteTarget(u); setDeleteError(null) }}
                                aria-label={`הסרת ${u.full_name || 'המשתמש'}`}
                                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                              >
                                <Trash2 className="w-5 h-5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* מודאל עריכה */}
      {addOpen && (
        <UserCreateModal
          onClose={() => setAddOpen(false)}
          onCreate={async (vals) => {
            const supabase = createClient()
            // הקוד כבר נוצר מראש בטופס (next_user_code) ומוצג למשתמש — לא מגרילים אחד נוסף
            const { error } = await supabase.rpc('admin_create_user', {
              p_personal_id: vals.personal_id,
              p_full_name: vals.full_name,
              p_password: vals.password,
              p_phone: vals.phone || null,
              p_rank: vals.military_rank || null,
              p_role: vals.role,
              p_commander_id: null,
              p_unit_symbol: vals.unit_symbol,
              p_make_soldier: false,
            })
            if (error) return error.message
            // המודאל נשאר פתוח כדי להציג את הקוד והסיסמה להעתקה
            await refresh()
            return null
          }}
        />
      )}

      {editUser && (
        <UserFormModal
          key={editUser.id}
          user={editUser}
          onClose={() => setEditUser(null)}
          onSubmit={async (vals) => {
            setBusy(true)
            const supabase = createClient()
            const { error } = await supabase.rpc('admin_update_user', {
              p_user_id: editUser.id,
              p_full_name: vals.full_name,
              p_personal_id: vals.personal_id,
              p_unit_symbol: vals.unit_symbol,
              p_military_rank: vals.military_rank || null,
              p_military_role: vals.military_role || null,
              p_phone: vals.phone || null,
              p_role: vals.role,
            })
            setBusy(false)
            if (error) return error.message
            setEditUser(null)
            await refresh()
            return null
          }}
        />
      )}

      {/* אישור מחיקה דו-שלבי */}
      {deleteTarget && (
        <Modal open onClose={() => { setDeleteTarget(null); setDeleteError(null) }} label="אישור מחיקת משתמש">
          <div className="w-full max-w-sm bg-white p-6 rounded-xl border border-slate-200 shadow-xl space-y-4 relative max-h-[85dvh] overflow-y-auto">
            <div className="text-lg font-bold text-red-600">מחיקת משתמש?</div>
            <p className="text-sm text-slate-600">
              המשתמש &quot;{deleteTarget.full_name || deleteTarget.personal_id}&quot; יימחק מהמערכת. לא ניתן לשחזר.
            </p>
            {deleteError && (
              <div className="text-xs text-red-600 bg-red-50 p-2 rounded-lg" role="alert">{deleteError}</div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setDeleteTarget(null); setDeleteError(null) }}
                className="flex-1 min-h-[44px] rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 font-medium transition-colors"
              >
                ביטול
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={busy}
                className="flex-1 min-h-[44px] bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition-colors disabled:opacity-40"
              >
                {busy ? 'מוחק…' : 'מחק'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}

interface FormValues {
  full_name: string
  personal_id: string
  unit_symbol: string
  military_rank: string
  military_role: string
  phone: string
  role: string
}

function UserFormModal({
  user,
  onClose,
  onSubmit,
}: {
  user: AdminUserRow
  onClose: () => void
  onSubmit: (vals: FormValues) => Promise<string | null>
}) {
  const [fullName, setFullName] = useState(user.full_name ?? '')
  const [personalId, setPersonalId] = useState(user.personal_id ?? '')
  const [unitSymbol, setUnitSymbol] = useState(user.unit_symbol ?? '')
  const [militaryRank, setMilitaryRank] = useState(user.military_rank ?? '')
  const [militaryRole, setMilitaryRole] = useState(user.military_role ?? '')
  const [phone, setPhone] = useState(user.phone ?? '')
  const [role, setRole] = useState(user.role ?? 'user')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // כל השדות חובה: משתמש בלי טלפון או בלי דרגה אינו משתמש תקין במערכת
    const missing: string[] = []
    if (!fullName.trim()) missing.push('שם מלא')
    if (!personalId.trim()) missing.push('קוד משתמש')
    if (!unitSymbol.trim()) missing.push('סימול יחידה')
    if (!militaryRank.trim()) missing.push('דרגה')
    if (!militaryRole.trim()) missing.push('תפקיד צבאי')
    if (!phone.trim()) missing.push('טלפון')
    if (missing.length) {
      setError(`חסרים שדות חובה: ${missing.join(', ')}`)
      return
    }
    setLoading(true)
    setError(null)
    const err = await onSubmit({
      full_name: fullName.trim(),
      personal_id: personalId.trim(),
      unit_symbol: unitSymbol.trim(),
      military_rank: militaryRank.trim(),
      military_role: militaryRole.trim(),
      phone: phone.trim(),
      role,
    })
    setLoading(false)
    if (err) setError(err)
  }

  const inputClass =
    'w-full min-h-[44px] px-4 py-2 border border-slate-300 bg-white text-slate-900 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all'

  return (
    <Modal open onClose={onClose} label="עריכת משתמש">
      <form
        noValidate
        onSubmit={handleSubmit}
        className="bg-white rounded-xl p-6 w-full max-w-md space-y-4 border border-slate-200 max-h-[90dvh] overflow-y-auto relative"
      >
        <h2 className="font-serif text-xl font-bold text-slate-900 text-center px-10 pt-1">עריכת משתמש</h2>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">שם מלא</label>
          <input type="text" required dir="rtl" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">קוד משתמש</label>
          <input type="text" required inputMode="numeric" dir="rtl" value={personalId} onChange={(e) => setPersonalId(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">סימול יחידה</label>
          <input
            type="text"
            required
            dir="rtl"
            value={unitSymbol}
            onChange={(e) => setUnitSymbol(e.target.value)}
            placeholder="לדוגמה: תוכי 88"
            className={inputClass}
          />
          <p className="text-xs text-slate-600 mt-1">שדה חובה — בלעדיו לא ניתן לשמור את המשתמש</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">דרגה</label>
            <select required value={militaryRank} onChange={(e) => setMilitaryRank(e.target.value)} className={inputClass}>
              <option value="">— בחר דרגה —</option>
              {IDF_RANK_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.ranks.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">תפקיד צבאי</label>
            <input type="text" required dir="rtl" value={militaryRole} onChange={(e) => setMilitaryRole(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">טלפון</label>
          <input type="tel" required dir="rtl" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
        </div>


        {error && (
          <div className="text-red-600 text-sm bg-red-50 p-3 rounded-lg" role="alert">{error}</div>
        )}

        <div className="flex gap-2 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 min-h-[44px] bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-medium rounded-lg transition-colors"
          >
            {loading ? 'שומר...' : 'שמור'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-100 transition-colors"
          >
            ביטול
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface CreateValues {
  full_name: string
  personal_id: string
  password: string
  unit_symbol: string
  military_rank: string
  military_role: string
  phone: string
  role: string
}

function UserCreateModal({
  onClose,
  onCreate,
}: {
  onClose: () => void
  onCreate: (vals: CreateValues) => Promise<string | null>
}) {
  const [fullName, setFullName] = useState('')
  const [personalId, setPersonalId] = useState('')
  const [password, setPassword] = useState('')
  const [created, setCreated] = useState<{ code: string; password: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [unitSymbol, setUnitSymbol] = useState('')
  const [militaryRank, setMilitaryRank] = useState('')
  const [militaryRole, setMilitaryRole] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('user')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // קוד משתמש וסיסמה ראשונית נוצרים מראש ואינם ניתנים לעריכה:
  // הקוד מגיע מהמסד (next_user_code), והסיסמה אקראית ונפרדת ממנו.
  useEffect(() => {
    let alive = true
    void (async () => {
      const supabase = createClient()
      const { data } = await supabase.rpc('next_user_code')
      if (!alive) return
      const code = (data as string) || generateUserCode()
      setPersonalId(code)
      setPassword(generatePassword())
    })()
    return () => { alive = false }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // כל השדות חובה: משתמש בלי טלפון או בלי דרגה אינו משתמש תקין במערכת
    const missing: string[] = []
    if (!fullName.trim()) missing.push('שם מלא')
    if (!personalId.trim()) missing.push('קוד משתמש')
    if (!unitSymbol.trim()) missing.push('סימול יחידה')
    if (!militaryRank.trim()) missing.push('דרגה')
    if (!militaryRole.trim()) missing.push('תפקיד צבאי')
    if (!phone.trim()) missing.push('טלפון')
    if (missing.length) {
      setError(`חסרים שדות חובה: ${missing.join(', ')}`)
      return
    }
    if (!password.trim()) {
      setError('סיסמה ראשונית היא שדה חובה')
      return
    }
    setLoading(true)
    setError(null)
    const err = await onCreate({
      full_name: fullName.trim(),
      personal_id: personalId.trim(),
      password,
      unit_symbol: unitSymbol.trim(),
      military_rank: militaryRank.trim(),
      military_role: militaryRole.trim(),
      phone: phone.trim(),
      role,
    })
    setLoading(false)
    if (err) { setError(err); return }
    setCreated({ code: personalId.trim(), password })
    // הסיסמה נשמרת רק בכרטיס ההצגה, ולא במצב הטופס
    setPassword('')
  }

  const inputClass =
    'w-full min-h-[44px] px-4 py-2 border border-slate-300 bg-white text-slate-900 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all'

  return (
    <Modal open onClose={onClose} label="הוספת משתמש">
      {created ? (
        <div className="bg-white rounded-xl p-6 w-full max-w-md space-y-4 border border-slate-200 text-center">
          <h2 className="font-serif text-xl font-bold text-slate-900 mb-2">המשתמש נוצר</h2>
          <CredentialsCard
            title="פרטי התחברות"
            subtitle="העבר את הפרטים למשתמש. הסיסמה מוצגת כאן ואינה נשמרת במערכת."
            code={created.code}
            password={created.password}
            onClose={onClose}
          />
        </div>
      ) : (
      <form
        noValidate
        onSubmit={handleSubmit}
        className="bg-white rounded-xl p-6 w-full max-w-md space-y-4 border border-slate-200 max-h-[90dvh] overflow-y-auto relative"
      >
        <h2 className="font-serif text-xl font-bold text-slate-900 text-center px-10 pt-1">
          הוספת משתמש
        </h2>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">שם מלא</label>
          <input type="text" required dir="rtl" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">קוד משתמש</label>
          <input
            type="text" required inputMode="numeric" dir="rtl" value={personalId} readOnly
            aria-readonly="true"
            className={`${inputClass} bg-slate-50 text-slate-700`}
          />
          <p className="text-xs text-slate-600 mt-1">נוצר אוטומטית ואינו ניתן לשינוי</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">סיסמה ראשונית</label>
          <input
            type="text" required dir="rtl" value={password} readOnly
            aria-readonly="true"
            className={`${inputClass} bg-slate-50 text-slate-700 font-mono`}
          />
          <p className="text-xs text-slate-600 mt-1">נוצרת אוטומטית, שונה מקוד המשתמש, ומוצגת להעתקה בסיום</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">סימול יחידה</label>
          <input
            type="text"
            required
            dir="rtl"
            value={unitSymbol}
            onChange={(e) => setUnitSymbol(e.target.value)}
            placeholder="לדוגמה: תוכי 88"
            className={inputClass}
          />
          <p className="text-xs text-slate-600 mt-1">שדה חובה — בלעדיו לא ניתן לפתוח משתמש</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">דרגה</label>
            <select required value={militaryRank} onChange={(e) => setMilitaryRank(e.target.value)} className={inputClass}>
              <option value="">— בחר דרגה —</option>
              {IDF_RANK_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.ranks.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">תפקיד צבאי</label>
            <input type="text" required dir="rtl" value={militaryRole} onChange={(e) => setMilitaryRole(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">טלפון</label>
          <input type="tel" required dir="rtl" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
        </div>


        {error && (
          <div className="text-red-600 text-sm bg-red-50 p-3 rounded-lg" role="alert">{error}</div>
        )}

        <div className="flex gap-2 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 min-h-[44px] bg-[#1E293B] hover:bg-[#0F172A] disabled:bg-slate-400 text-white font-bold rounded-lg transition-colors"
          >
            {loading ? 'יוצר...' : 'יצירה'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 border border-slate-300 text-slate-700 font-medium rounded-lg hover:bg-slate-100 transition-colors"
          >
            ביטול
          </button>
        </div>
      </form>
      )}
    </Modal>
  )
}
