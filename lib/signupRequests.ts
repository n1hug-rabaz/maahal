// בקשות הרשאות / הצטרפות סגל (מיגרציה 084) — טיפוס ושאילתה במקום אחד; ה-UI ב-/users.

export interface SignupRequest {
  id: string
  email: string
  full_name: string
  personal_id: string
  phone: string
  military_rank: string
  requested_role: 'admin' | 'instructor'
  status: 'pending' | 'approved' | 'rejected'
  note: string | null
  created_at: string
  handled_at: string | null
  /** מי טיפל — שם המאשר או הדוחה */
  handler?: { full_name: string | null } | null
}

export const SIGNUP_SELECT =
  'id,email,full_name,personal_id,phone,military_rank,requested_role,status,note,created_at,handled_at,handler:handled_by(full_name)'
