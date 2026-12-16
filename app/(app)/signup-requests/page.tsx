import { redirect } from 'next/navigation'

// נתיב ישן — אישור הרשאות אוחד לניהול משתמשים.
export default function SignupRequestsPage({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined }
}) {
  const focusRaw = searchParams?.focus
  const focus = typeof focusRaw === 'string' ? focusRaw : Array.isArray(focusRaw) ? focusRaw[0] : null
  redirect(focus ? `/users?focus=${encodeURIComponent(focus)}` : '/users')
}
