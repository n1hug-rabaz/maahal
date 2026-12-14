'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { AlertCircle, UserPlus, Users } from 'lucide-react'
import SoldierCard, { type SoldierNode } from './SoldierCard'
import SoldierDetailModal from './SoldierDetailModal'
import SoldierFormModal, { type SoldierFormValues } from './SoldierFormModal'
import Modal from '@/components/ui/Modal'
import {
  computeRelativeEfficiency,
  resolveRole,
  ROLE_LABELS,
  isOfficerRank,
  MAGMA_UNIT_SYMBOL,
} from '@/lib/roles'
import { canManageSoldier, canSeeEfficiency, isStaff } from '@/lib/permissions'
import { useRealtimeTable } from '@/lib/hooks/useRealtime'
import { buildSoldierNodes, loadRoster, type RosterBundle } from '@/lib/soldiers/rosterData'

// רוחב אחיד לכל הקוביות — בדיוק חמישית מהרוחב פחות הרווחים, כך ש-5 ממלאות שורה
// מלאה וכל כמות קטנה יותר יושבת ממורכזת בלי להימתח.
const CARD_W =
  'w-[calc((100%_-_1rem)/2)] sm:w-[calc((100%_-_2rem)/3)] lg:w-[calc((100%_-_4rem)/5)]'

interface RosterRow {
  soldier_id: string
  user_id: string
  rank: string
  commander_id: string | null
  photo_url: string | null
  full_name: string | null
  personal_id: string | null
  phone: string | null
  role: string | null
  military_role: string | null
}

interface TrainingCount {
  personal_id: string
  training_count: number | string
}

interface ConfirmState {
  soldier: SoldierNode
  children: number
}

export default function SoldiersClient({
  role,
  roleLoaded = true,
  initial,
}: {
  role?: string
  /** האם התפקיד האמיתי כבר ידוע. false = עדיין לא, ואסור להציג הרשאות שגויות */
  roleLoaded?: boolean
  /** נתוני השרת — מגיעים עם העמוד, ולכן אין שלושה גלי בקשות בכניסה */
  initial?: RosterBundle
}) {
  // התפקיד נקרא *ישירות מהפרופס*, לא נשמר ב-state.
  // שמירה ב-state הייתה תופסת את הערך שהיה בזמן הטעינה ונשארת תקועה עליו:
  // מי שנכנס מיד אחרי ההתחברות קיבל 'user' לרגע, ואז ההרשאות נראו שגויות
  // עד רענון מלא. פרופס מתעדכן — state לא.
  const myRole = role || 'user'

  const [soldiers, setSoldiers] = useState<SoldierNode[]>(() => (initial ? buildSoldierNodes(initial) : []))
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(initial?.error ?? null)
  // מי אני — רק המזהה. את התפקיד לוקחים מלמעלה
  const [meId, setMeId] = useState<string | null>(initial?.meId ?? null)

  const [detail, setDetail] = useState<SoldierNode | null>(null)
  const [form, setForm] = useState<{
    mode: 'create' | 'edit'
    isCommander: boolean
    parentCommanderId: string | null
    initial: SoldierNode | null
  } | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()
    setError(null)
    const withRatings = myRole === 'division_admin' || myRole === 'super_admin'
    const bundle = await loadRoster(supabase, withRatings)
    if (bundle.error) { setError(bundle.error); setLoading(false); return }
    setMeId(bundle.meId)
    setSoldiers(buildSoldierNodes(bundle))
    setLoading(false)
  }, [myRole])

  useEffect(() => {
    if (initial) return // הנתונים כבר כאן
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  // עדכון חי: הוספה/עריכה/מחיקה של חייל מתעדכנת כאן מיד.
  // שינוי בפרטי המשתמש של חייל תמיד נוגע גם בטבלת החיילים (הדרגה),
  // ולכן ההרשמה לטבלת החיילים מספיקה כדי לתפוס גם שינויי שם וטלפון.
  useRealtimeTable(['soldiers', 'users'], load)

  // ---- עץ ----
  const tree = useMemo(() => {
    const roots = soldiers.filter((s) => !s.commander_id)
    // מפקד המגמה הוא שורש העץ; אם אין — הרשומה מתחילה מהקצינים
    const commander = roots.find((r) => r.role === 'division_admin') || roots[0] || null
    const officers = soldiers.filter((s) => s.commander_id && s.commander_id === commander?.id)
    const officerIds = new Set(officers.map((o) => o.id))
    const rest = soldiers.filter((s) => s.id !== commander?.id && !officerIds.has(s.id))

    return { commander, officers, rest }
  }, [soldiers])

  const byId = useMemo(
    () => Object.fromEntries(soldiers.map((s) => [s.id, s])),
    [soldiers]
  )

  // יעילות יחסית — מול החונך המוביל. מפקד המגמה לא נכלל (אין לו מד יעילות).
  const gaugedList = [...tree.officers, ...tree.rest]
  // קצינים נמדדים מול קצינים, וחיילים מול חיילים — תפקיד שונה, קנה מידה שונה.
  const maxOfficer = tree.officers.reduce((m, s) => Math.max(m, s.trainingCount || 0), 0)
  const maxSoldier = tree.rest.reduce((m, s) => Math.max(m, s.trainingCount || 0), 0)
  const isOfficer = (s: SoldierNode) => s.role === 'admin'
  const groupMax = (s: SoldierNode) => (isOfficer(s) ? maxOfficer : maxSoldier)

  const effRelative = (s: SoldierNode) =>
    computeRelativeEfficiency(s.trainingCount, groupMax(s))

  // סדר החיילים = סדר המפקדים שלהם, כדי שכל חייל ייצא בצד של המפקד שלו.
  // מימין לשמאל: הקבוצה של הקצין הימני קודם, אחריה של הקצין השמאלי.
  const orderedSoldiers = useMemo(() => {
    const officerIndex: Record<string, number> = Object.fromEntries(
      tree.officers.map((o, i) => [o.id, i])
    )
    const key = (s: SoldierNode) =>
      s.commander_id && officerIndex[s.commander_id] !== undefined
        ? officerIndex[s.commander_id]
        : 99
    return [...tree.rest].sort((a, b) => key(a) - key(b))
  }, [tree.rest, tree.officers])

  // מקסימום 5 חיילים בשורה
  const soldierRows = useMemo(() => {
    const rows: SoldierNode[][] = []
    for (let i = 0; i < orderedSoldiers.length; i += 5) {
      rows.push(orderedSoldiers.slice(i, i + 5))
    }
    return rows
  }, [orderedSoldiers])

  // ---- פעולות ----
  async function handleCreate(values: SoldierFormValues, isCommander: boolean): Promise<string | null> {
    const supabase = createClient()
    const role = resolveRole(values.rank, isCommander)
    const { error } = await supabase.rpc('admin_create_user', {
      p_personal_id: values.personalId.trim(),
      p_full_name: values.fullName.trim(),
      p_password: values.password,
      p_phone: values.phone.trim() || null,
      p_rank: values.rank,
      p_role: role,
      p_commander_id: values.commanderId,
      // כל חיילי המגמה משתייכים לאותה יחידה
      p_unit_symbol: MAGMA_UNIT_SYMBOL,
      p_military_role: values.militaryRole.trim() || null,
      p_make_soldier: true,
    })
    if (error) return error.message
    await load()
    return null
  }

  async function handleEdit(values: SoldierFormValues, soldier: SoldierNode): Promise<string | null> {
    const supabase = createClient()
    const isRoot = !values.commanderId
    const role = resolveRole(values.rank, isRoot)
    const { error } = await supabase.rpc('admin_update_soldier', {
      p_soldier_id: soldier.id,
      p_full_name: values.fullName.trim(),
      p_personal_id: values.personalId.trim(),
      p_phone: values.phone.trim() || null,
      p_rank: values.rank,
      p_role: role,
      p_commander_id: values.commanderId,
      p_military_role: values.militaryRole.trim() || null,
      // עריכה מתקנת גם סימול יחידה שגוי שהצטבר לפני השינוי
      p_unit_symbol: MAGMA_UNIT_SYMBOL,
    })
    if (error) return error.message
    await load()
    return null
  }

  async function handleDelete(soldier: SoldierNode) {
    setDeleting(true)
    const supabase = createClient()
    const { error: e } = await supabase.rpc('admin_delete_user', { p_user_id: soldier.user_id })
    setDeleting(false)
    if (e) {
      setError('המחיקה נכשלה: ' + e.message)
      setConfirm(null)
      return
    }
    setConfirm(null)
    await load()
  }

  // ---- רינדור ----
  function renderCard(s: SoldierNode, variant: 'commander' | 'officer' | 'soldier') {
    // אותה מדיניות בדיוק כמו can_manage_soldier ב-DB — כאן רק מסתירים כפתורים
    const canManage = canManageSoldier(myRole, meId, {
      userId: s.user_id,
      role: s.role,
      rank: s.rank,
    })
    return (
      <SoldierCard
        key={s.id}
        soldier={s}
        efficiency={effRelative(s)}
        showRating={myRole === 'division_admin' || myRole === 'super_admin'}
        variant={variant}
        canManage={canManage}
        showEfficiency={canSeeEfficiency(myRole, s.role)}
        onOpen={() => setDetail(s)}
        onEdit={() => setForm({ mode: 'edit', isCommander: false, parentCommanderId: null, initial: s })}
        onDelete={() =>
          setConfirm({ soldier: s, children: soldiers.filter((c) => c.commander_id === s.id).length })
        }
      />
    )
  }

  const hasRoot = !!tree.commander
  // קצין רשאי להוסיף חיילים בלבד, ורק כשיש כבר מפקד מגמה —
  // הוא לא יוצר את השורש של העץ.
  const canAdd = isStaff(myRole) && (hasRoot || myRole !== 'admin')
  const openCreate = () =>
    setForm({
      mode: 'create',
      isCommander: !hasRoot,
      parentCommanderId: null,
      initial: null,
    })

  // כפתור ההוספה נשאר — הכותרת הוסרה לבקשת דוד
  const addButton = canAdd ? (
    <div>
      <button
        type="button"
        onClick={openCreate}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#1E293B] hover:bg-[#0F172A] text-white font-bold text-sm rounded-lg px-4 min-h-[44px] transition-colors"
      >
        <UserPlus size={17} />
        הוספת חייל
      </button>
    </div>
  ) : null

  return (
    <div className="space-y-3">
      {addButton}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 flex items-start gap-2">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !roleLoaded ? (
        <div className="text-slate-600 py-8 text-center">טוען חיילי מגמה…</div>
      ) : soldiers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
          <Users size={36} className="mx-auto text-slate-300 mb-2" />
          <p className="text-slate-600">
            {canAdd
              ? 'עדיין לא הוגדרו חיילי מגמה. לחץ "הוספת חייל" כדי להתחיל.'
              : 'עדיין לא הוגדרו חיילי מגמה.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* מפקד המגמה — במרכז הדף */}
          {tree.commander && (
            <div className="flex justify-center">
              <div className={CARD_W}>{renderCard(tree.commander, 'commander')}</div>
            </div>
          )}

          {/* קצינים — זוג צמוד סביב הציר של מפקד המגמה: כל אחד מתחיל מ-50% שלו */}
          {tree.officers.length > 0 && (
            <div className="flex flex-wrap justify-center gap-4">
              {tree.officers.map((o) => (
                <div key={o.id} className={CARD_W}>
                  {renderCard(o, 'officer')}
                </div>
              ))}
            </div>
          )}

          {/* חיילים — עד 5 בשורה, בגודל זהה לשאר הקוביות, מסודרים לפי המפקד שלהם */}
          {soldierRows.map((row, ri) => (
            <div key={ri} className="flex flex-wrap justify-center gap-4">
              {row.map((s) => (
                <div key={s.id} className={CARD_W}>
                  {renderCard(s, isOfficerRank(s.rank) ? 'officer' : 'soldier')}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <SoldierDetailModal
        open={!!detail}
        onClose={() => setDetail(null)}
        soldier={detail}
        showEfficiency={detail ? canSeeEfficiency(myRole, detail.role) : false}
        showRating={myRole === 'division_admin' || myRole === 'super_admin'}
        ratingAvg={detail?.ratingAvg ?? null}
        ratingCount={detail?.ratingCount ?? 0}
        relativeEfficiency={detail ? effRelative(detail) : 0}
        maxTrainingCount={detail ? groupMax(detail) : 0}
        commanderName={
          detail?.commander_id ? byId[detail.commander_id]?.full_name || null : null
        }
      />

      <SoldierFormModal
        open={!!form}
        onClose={() => setForm(null)}
        mode={form?.mode || 'create'}
        isCommander={form?.isCommander || false}
        parentCommanderId={form?.parentCommanderId ?? null}
        defaultCommanderId={tree.commander?.id ?? null}
        hasRoot={hasRoot}
        soldierRanksOnly={myRole === 'admin'}
        initial={form?.initial ?? null}
        soldiers={soldiers}
        onSubmit={(values) =>
          form?.mode === 'edit' && form.initial
            ? handleEdit(values, form.initial)
            : handleCreate(values, form?.isCommander || false)
        }
      />

      <Modal open={!!confirm} onClose={() => setConfirm(null)} label="אישור מחיקה">
        <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-2">מחיקת חייל</h2>
          <p className="text-sm text-slate-600 mb-1">
            למחוק את <strong>{confirm?.soldier.full_name}</strong> ({confirm?.soldier.rank})?
          </p>
          <p className="text-sm text-slate-600 mb-4">
            הפעולה תמחק את חשבון המשתמש שלו ואת כל בקשות האימון שלו — ואינה ניתנת לשחזור.
            {!!confirm?.children && (
              <>
                {' '}
                <strong>
                  {confirm.children}{' הפקודים שלו יישארו ללא מפקד ויופיעו תחת "ללא שיוך".'}
                </strong>
              </>
            )}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => confirm && handleDelete(confirm.soldier)}
              className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-lg py-2.5 min-h-[44px] transition-colors"
            >
              {deleting ? 'מוחק…' : 'מחיקה'}
            </button>
            <button
              type="button"
              onClick={() => setConfirm(null)}
              className="px-5 rounded-lg border border-slate-300 text-slate-600 font-semibold hover:bg-slate-50 min-h-[44px] transition-colors"
            >
              ביטול
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
