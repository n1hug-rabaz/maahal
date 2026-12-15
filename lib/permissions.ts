// מקור אמת יחיד להרשאות ולניווט.
// חשוב: קובץ זה נטען גם ב-middleware (Edge), לכן אין כאן imports של React/אייקונים.
// האייקונים ממופים בצד ה-UI לפי ה-key.
//
// הפונקציות כאן MUST לשקף את פונקציות ה-SQL במיגרציה 015
// (can_manage_user / can_manage_soldier / can_assign_role).
// ה-UI מסתיר כפתורים, אבל האכיפה האמיתית היא ב-DB — כאן רק אותה מדיניות.

import { isOfficerRank, type AppRole } from './roles'

export type Role = AppRole

export const ALL_ROLES: Role[] = ['super_admin', 'division_admin', 'admin', 'instructor', 'user']

/** כל מי שרואה את מסך חיילי המגמה. */
export const STAFF_ROLES: Role[] = ['super_admin', 'division_admin', 'admin']

/**
 * מי רואה את מסך חיילי המגמה — הצוות *וגם* חייל מגמה.
 * חשוב: זו הרשאת *צפייה* בלבד. הפעולות (הוספה/עריכה/מחיקה) נקבעות
 * בנפרד ב-canManageSoldier ובפונקציות ה-SQL, ולכן חייל רואה בלי לפעול.
 */
export const SOLDIERS_VIEW_ROLES: Role[] = [...STAFF_ROLES, 'instructor']

/**
 * מי רואה את דף האימונים המלא: הצוות (שם זה "אימונים שהוזמנו"),
 * וקצין או חייל (שם זה "האימונים שלי" — רק מה שהם משובצים אליו).
 * משתמש רגיל אינו משובץ לאימונים ואינו צריך דף ייעודי.
 */
export const TRAININGS_PAGE_ROLES: Role[] = [...STAFF_ROLES, 'instructor', 'user']

/** מפקד המגמה ומעלה — רואים גם משתמשים וגם דוחות. */
export const DIVISION_ROLES: Role[] = ['super_admin', 'division_admin']

export type NavKey =
  | 'home'
  | 'trainings'
  | 'lectures'
  | 'soldiers'
  | 'my-trainings'
  | 'users'
  | 'reports'
  | 'password-requests'
  | 'signup-requests'
  | 'more'

export interface NavItem {
  key: NavKey
  label: string
  /** תווית חלופית לתפקידים מסוימים. למשל: לצוות זה "אימונים שהוזמנו" */
  labelsByRole?: Partial<Record<Role, string>>
  shortLabel: string
  /** תווית קצרה למובייל, לפי תפקיד */
  shortLabelsByRole?: Partial<Record<Role, string>>
  href: string
  roles: Role[]
  /** פריט שאינו יושב בסרגל התחתון אלא בתוך "עוד" */
  moreOnly?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { key: 'home', label: 'מסך הבית', shortLabel: 'בית', href: '/dashboard', roles: ALL_ROLES },
  {
    key: 'my-trainings',
    label: 'האימונים שלי',
    labelsByRole: { super_admin: 'אימונים שהוזמנו', division_admin: 'אימונים שהוזמנו', user: 'הבקשות שלי' },
    shortLabel: 'האימונים שלי',
    shortLabelsByRole: { super_admin: 'הזמנות', division_admin: 'הזמנות', admin: 'שיבוצים', instructor: 'שיבוצים', user: 'בקשות' },
    href: '/my-trainings',
    roles: TRAININGS_PAGE_ROLES,
  },
  { key: 'soldiers', label: 'חיילי המגמה', shortLabel: 'חיילים', href: '/soldiers', roles: SOLDIERS_VIEW_ROLES },
  { key: 'users', label: 'ניהול משתמשים', shortLabel: 'משתמשים', href: '/users', roles: DIVISION_ROLES, moreOnly: true },

  // ===== פריטים שנמצאים ב"עוד" =====
  { key: 'reports', label: 'דוחות', shortLabel: 'דוחות', href: '/reports/trainings', roles: DIVISION_ROLES },
  { key: 'trainings', label: 'תפריט אימונים', shortLabel: 'אימונים', href: '/trainings', roles: ALL_ROLES, moreOnly: true },
  { key: 'lectures', label: 'לומדות', shortLabel: 'לומדות', href: '/lectures', roles: ALL_ROLES, moreOnly: true },
  { key: 'password-requests', label: 'איפוסי סיסמה', shortLabel: 'איפוסים', href: '/password-requests', roles: DIVISION_ROLES, moreOnly: true },
  { key: 'signup-requests', label: 'בקשות הצטרפות', shortLabel: 'הצטרפות', href: '/signup-requests', roles: DIVISION_ROLES, moreOnly: true },
]

/** התווית הקצרה למובייל, לפי התפקיד */
export function shortLabelFor(item: NavItem, role?: string | null): string {
  return item.shortLabelsByRole?.[normalizeRole(role)] || item.shortLabel
}

/** סדר ההעדפה לפריטים שמשלימים את הסרגל, לפי תפקיד */
const BAR_PREFERENCE: Partial<Record<Role, NavKey[]>> = {
  division_admin: ['home', 'my-trainings', 'soldiers', 'reports'],
  super_admin: ['home', 'my-trainings', 'soldiers', 'reports'],
  admin: ['trainings', 'lectures'],
  instructor: ['trainings', 'lectures'],
  user: ['my-trainings', 'lectures', 'trainings'],
}

/**
 * הסרגל התחתון: הפריטים הקבועים של התפקיד, ובמידה ויש פחות מארבעה —
 * משלימים לפי סדר ההעדפה של אותו תפקיד, כדי שהסרגל תמיד יהיה נוח לאצבע.
 */
export function bottomNavItemsFor(role?: string | null): NavItem[] {
  const r = normalizeRole(role)
  const primary = NAV_ITEMS.filter((item) => !item.moreOnly && item.roles.includes(r))
  const extras = NAV_ITEMS.filter((item) => item.moreOnly && item.roles.includes(r))
  const order = BAR_PREFERENCE[r]
  const ranked = order
    ? [...extras].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    : extras
  const all = [...primary, ...ranked]
  // אם כל הפריטים של התפקיד נכנסים בחמישה מקומות — אין צורך ב'עוד':
  // הסרגל מציג את כולם. רק מעל חמישה משאירים ארבעה + 'עוד'.
  if (all.length <= 5) return all
  return all.slice(0, 4)
}

/** מה שנשאר ונכנס ל"עוד" */
export function moreItemsFor(role?: string | null): NavItem[] {
  const r = normalizeRole(role)
  const bar = bottomNavItemsFor(r)
  const inBar = new Set(bar.map((i) => i.key))
  return NAV_ITEMS.filter((item) => item.roles.includes(r) && !inBar.has(item.key))
}

// נתיבים מוגנים לפי prefix (כולל נתיבים מקוננים)
export const PROTECTED_ROUTES: { prefix: string; roles: Role[] }[] = [
  { prefix: '/soldiers', roles: SOLDIERS_VIEW_ROLES },
  { prefix: '/users', roles: DIVISION_ROLES },
  { prefix: '/my-trainings', roles: TRAININGS_PAGE_ROLES },
  { prefix: '/notifications', roles: ALL_ROLES },
  { prefix: '/reports',  roles: DIVISION_ROLES },
  { prefix: '/password-requests', roles: DIVISION_ROLES },
  { prefix: '/signup-requests', roles: DIVISION_ROLES },
  { prefix: '/decisions', roles: DIVISION_ROLES },
]

export function normalizeRole(role?: string | null): Role {
  return (ALL_ROLES as string[]).includes(role || '') ? (role as Role) : 'user'
}

export function isStaff(role?: string | null): boolean {
  return STAFF_ROLES.includes(normalizeRole(role))
}

export function isDivisionPlus(role?: string | null): boolean {
  return DIVISION_ROLES.includes(normalizeRole(role))
}

/**
 * מי רשאי לפתוח בקשת אימון.
 *
 * משתמש שאינו חייל במגמה מזמין כרגיל. בתוך חיילי המגמה — רק צוות:
 * קצין, מפקד מגמה ומגמת הרבנות. חונך וחייל במגמה אינם מזמינים.
 */
export function canOrderTraining(role: string | null | undefined, isUnitSoldier: boolean): boolean {
  if (!isUnitSoldier) return true
  return isStaff(role)
}

/** התווית שמוצגת בפועל — לפי התפקיד אם הוגדרה תווית חלופית */
export function navLabelFor(item: NavItem, role?: string | null): string {
  return item.labelsByRole?.[normalizeRole(role)] || item.label
}

export function navItemsFor(role?: string | null): NavItem[] {
  const r = normalizeRole(role)
  return NAV_ITEMS.filter((item) => item.roles.includes(r))
}

export function canAccess(pathname: string, role?: string | null): boolean {
  const r = normalizeRole(role)
  const rule = PROTECTED_ROUTES.find(
    (p) => pathname === p.prefix || pathname.startsWith(p.prefix + '/')
  )
  if (!rule) return true
  return rule.roles.includes(r)
}

// ---------------------------------------------------------------
// הרשאות פעולה — מקבילות ל-can_* ב-SQL (מיגרציה 015)
// ---------------------------------------------------------------

/** ניהול שורה במסך ניהול המשתמשים. */
export function canManageUser(
  actor: string | null | undefined,
  actorId: string | null | undefined,
  target: { id: string; role?: string | null } | null | undefined
): boolean {
  if (!target) return false
  const a = normalizeRole(actor)
  if (a === 'super_admin') return true
  if (a === 'division_admin') {
    if (target.id === actorId) return false
    return !DIVISION_ROLES.includes(normalizeRole(target.role))
  }
  return false
}

/** ניהול כרטיס במסך חיילי המגמה. */
export function canManageSoldier(
  actor: string | null | undefined,
  actorId: string | null | undefined,
  target: { userId: string; role: string; rank: string } | null | undefined
): boolean {
  if (!target) return false
  const a = normalizeRole(actor)
  if (a === 'super_admin') return true
  if (a === 'division_admin') return target.userId !== actorId
  if (a === 'admin') return normalizeRole(target.role) === 'instructor' && !isOfficerRank(target.rank)
  return false
}

/**
 * מדדי יעילות — לפי מי שמסתכל:
 *  - מגמת הרבנות ומפקד המגמה רואים אצל כולם
 *  - קצין רואה רק אצל חיילים (חונכים), לא אצל קצינים אחרים
 *  - חייל לא רואה מדדי יעילות בכלל, גם לא את שלו
 *
 * אותו כלל בדיוק קיים ב-SQL כ-can_see_efficiency (מיגרציה 021), כדי
 * שגם המספר שממנו נגזר המדד לא יגיע למי שאסור לו לראות אותו.
 */
export function canSeeEfficiency(
  viewer: string | null | undefined,
  targetRole: string | null | undefined
): boolean {
  const v = normalizeRole(viewer)
  const t = normalizeRole(targetRole)
  // למפקד המגמה אין מד יעילות בכלל — לא מציגים אותו לאף אחד
  if (t === 'division_admin') return false
  if (v === 'super_admin' || v === 'division_admin') return true
  if (v === 'admin') return t === 'instructor'
  return false
}
