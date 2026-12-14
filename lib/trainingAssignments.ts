'use client'

import { createClient } from '@/lib/supabase/client'

export interface Assignment {
  request_id: string
  user_id: string
  assignment_role: 'officer' | 'instructor'
  is_lead_instructor: boolean
  full_name: string | null
  personal_id: string | null
  phone: string | null
  military_rank: string | null
  military_role: string | null
}

/**
 * השיבוצים של הבקשות האלה, מסוננים לפי מי שמסתכל.
 *
 * הסינון נעשה בשרת (training_assignments_visible), ולא כאן: מי שהזמין את
 * האימון מקבל רק את הקצין ואת החונך המוביל, ואילו הצוות והמשובצים מקבלים
 * את כל המשובצים. המסך רק מציג את מה שקיבל.
 */
export async function fetchVisibleAssignments(
  requestIds: string[] | null
): Promise<Record<string, Assignment[]>> {
  // null = כל מה שהמשתמש רשאי לראות (הסינון בשרת). כך אפשר לקרוא לזה
  // במקביל לרשימת הבקשות, בלי להמתין למזהים.
  if (requestIds !== null && requestIds.length === 0) return {}

  const supabase = createClient()
  const { data } = await supabase.rpc('training_assignments_visible', {
    p_request_ids: requestIds,
  })

  const grouped: Record<string, Assignment[]> = {}
  for (const a of (data as Assignment[]) || []) {
    if (!grouped[a.request_id]) grouped[a.request_id] = []
    grouped[a.request_id].push(a)
  }

  // הקצין ראשון, אחריו החונך המוביל, ואחריו שאר החונכים לפי שם
  for (const list of Object.values(grouped)) {
    list.sort((a, b) => {
      if (a.assignment_role !== b.assignment_role) return a.assignment_role === 'officer' ? -1 : 1
      if (a.is_lead_instructor !== b.is_lead_instructor) return a.is_lead_instructor ? -1 : 1
      return (a.full_name || '').localeCompare(b.full_name || '', 'he')
    })
  }

  return grouped
}
