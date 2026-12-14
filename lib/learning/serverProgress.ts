import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * התקדמות הלומדה של המשתמש — נשלפת בשרת לפני שהנגן נשלח לדפדפן.
 *
 * שני הנתונים שהנגן צריך מיד עם העלייה: אילו פרקים הושלמו, והאם המבחן
 * עבר. בלי זה הנגן מבקש אותם בעצמו, וזה מה שהאט כל כניסה ללומדה.
 */
export async function loadModuleProgress(
  supabase: SupabaseClient,
  moduleKey: string
): Promise<{ doneUnits: number[]; examPassed: boolean }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth?.user) return { doneUnits: [], examPassed: false }

  const [{ data: progress }, { data: attempts }] = await Promise.all([
    supabase
      .from('learning_progress')
      .select('unit_id')
      .eq('user_id', auth.user.id)
      .eq('module_key', moduleKey),
    supabase
      .from('exam_attempts')
      .select('passed')
      .eq('user_id', auth.user.id)
      .eq('module_key', moduleKey)
      .order('taken_at', { ascending: false })
      .limit(1),
  ])

  return {
    doneUnits: ((progress || []) as { unit_id: number }[]).map((r) => r.unit_id),
    examPassed: Boolean((attempts || [])[0]?.passed),
  }
}

/**
 * נתוני שער הזכאות למבחן הרב־לומדות: מה הושלם, מה עבר, ומספר הפרקים בכל לומדה.
 * נשלף בשרת כדי שהנגן לא יבקש אותו בעצמו בכניסה למבחן.
 */
export async function loadGateData(supabase: SupabaseClient) {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth?.user) {
    return { done: [] as string[], progressCounts: {}, passed: [] as string[], chapters: {} as Record<string, number> }
  }

  const [enrollments, results, progress, courses] = await Promise.all([
    supabase.from('learning_enrollments').select('module_key,completed_at').eq('user_id', auth.user.id),
    supabase.from('exam_results_current').select('module_key,passed').eq('user_id', auth.user.id),
    supabase.from('learning_progress').select('module_key,unit_id').eq('user_id', auth.user.id),
    supabase.from('courses').select('key,chapters'),
  ])

  const done = ((enrollments.data || []) as { module_key: string; completed_at: string | null }[])
    .filter((r) => r.completed_at)
    .map((r) => r.module_key)

  const progressCounts: Record<string, number> = {}
  for (const r of (progress.data || []) as { module_key: string }[]) {
    progressCounts[r.module_key] = (progressCounts[r.module_key] || 0) + 1
  }

  const chapters: Record<string, number> = {}
  for (const c of (courses.data || []) as { key: string; chapters: number }[]) {
    chapters[c.key] = c.chapters
  }

  const passed = ((results.data || []) as { module_key: string; passed: boolean }[])
    .filter((r) => r.passed)
    .map((r) => r.module_key)

  return { done, progressCounts, passed, chapters }
}
