'use client'

import ForgotPasswordModal from '@/components/auth/ForgotPasswordModal'
import Image from 'next/image'
import Link from 'next/link'
import SkipLink from '@/components/layout/SkipLink'

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { User, Eye, EyeOff, ShieldCheck } from "lucide-react"
import GoogleIcon from "@/components/auth/GoogleIcon"

type GoogleKind = 'soldier' | 'staff'

const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled: 'הכניסה עם Google בוטלה. אפשר לנסות שוב.',
  google_failed: 'הכניסה עם Google לא הושלמה. נסה שוב.',
}

export default function LoginPage() {
  const router = useRouter()
  const [personalId, setPersonalId] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invalid, setInvalid] = useState<{ id?: boolean; pw?: boolean }>({})
  const [googleLoading, setGoogleLoading] = useState<GoogleKind | null>(null)

  // שגיאה שחזרה מ-/auth/callback. נקרא מה-URL ישירות ולא דרך useSearchParams,
  // כדי שהדף יישאר סטטי בבנייה.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error')
    if (code && OAUTH_ERRORS[code]) setError(OAUTH_ERRORS[code])
  }, [])

  async function handleGoogle(kind: GoogleKind) {
    setError(null)
    setGoogleLoading(kind)
    const supabase = createClient()
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?kind=${kind}`,
        // תמיד לאפשר בחירת חשבון — במכשיר משותף זה ההבדל בין שני אנשים
        queryParams: { prompt: 'select_account' },
      },
    })
    // בהצלחה הדפדפן כבר עובר ל-Google; מכאן ממשיכים רק בכישלון
    if (oauthError) {
      setError('לא ניתן להתחבר עם Google כרגע. נסה שוב מאוחר יותר.')
      setGoogleLoading(null)
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    // ולידציה בשדות עצמם — כדי שגם קורא מסך ידע מה חסר (3.3.1)
    const missing: { id?: boolean; pw?: boolean } = {}
    if (!personalId.trim()) missing.id = true
    if (!password) missing.pw = true
    setInvalid(missing)
    if (missing.id || missing.pw) {
      setError('יש להזין קוד משתמש וסיסמה')
      return
    }

    setLoading(true)

    try {
      const supabase = createClient()
      const id = personalId.trim()

      // מסך ההתחברות לא קורא את טבלת המשתמשים.
      // הסיבה: לפני ההתחברות אין הרשאה לקרוא אותה (והיא גם לא צריכה
      // להיות קריאה למפתח הגלוי בדפדפן). המייל נגזר מהקוד המשתמש,
      // וזו המוסכמה של כל המשתמשים במערכת: <קוד משתמש>@maal.com
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: `${id.toLowerCase()}@maal.com`,
        password: password,
      })

      if (authError || !data?.user) {
        // הודעה אחת גם למספר לא קיים וגם לסיסמה שגויה — בלי לחשוף מי קיים
        setError("קוד משתמש או סיסמה שגויים")
        setLoading(false)
        return
      }

      // מכאן המשתמש מחובר, ומותר לו לקרוא את הפרופיל של עצמו
      const { data: profileData } = await supabase
        .from("users")
        .select("role, must_change_password")
        .eq("id", data.user.id)
        .maybeSingle()

      if (!profileData) {
        await supabase.auth.signOut()
        setError("הפרופיל שלך חסר במערכת. פנה למנהל המערכת.")
        setLoading(false)
        return
      }

      if (profileData.must_change_password) {
        router.push("/change-password")
        return
      }

      router.push("/dashboard")
    } catch (err) {
      setError("אירעה שגיאה. נסה שוב.")
    }

    setLoading(false)
  }

  return (
    <>
      <SkipLink />
      <main id="main-content" className="min-h-screen flex items-center justify-center relative overflow-hidden bg-white">
      {/* Light background with blue/gray touches */}
      <div className="absolute inset-0 bg-gradient-to-br from-blue-50 via-white to-slate-50"></div>
      <div className="absolute inset-0 opacity-[0.03] bg-[url('/patterns/cubes.svg')]"></div>

      <div className="relative z-10 w-full max-w-md px-4">
        {/* Header / Logo */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-6">
            <Image
              src="/logo.png"
              alt="לוגו מגמת הרבנות"
              width={128}
              height={128}
              className="h-32 w-32 object-contain"
              priority
            />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-wider">
            {"מגמת הרבנות במא''ל"}
          </h1>
        </div>

        {/* Light Login Card */}
        <form onSubmit={handleLogin} noValidate className="bg-white rounded-2xl p-8 space-y-6 shadow-xl border border-slate-100">
          <div className="h-1 w-24 bg-gradient-to-r from-blue-600 to-slate-300 rounded-full mb-6 mx-auto"></div>

          <div>
            <label htmlFor="personalId" className="block text-sm font-bold text-slate-700 mb-2 text-right">
              קוד משתמש
            </label>
            <div className="relative">
              {/* User Icon on the Right */}
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                <User className="h-5 w-5 text-blue-600" />
              </div>
              <input
                id="personalId"
                type="text"
                required
                aria-invalid={invalid.id ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                value={personalId}
                onChange={(e) => setPersonalId(e.target.value)}
                dir="ltr"
                className="w-full min-h-[44px] pl-10 pr-12 py-2 border border-slate-300 bg-white text-slate-900 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-right placeholder:text-right"
                placeholder="הזן קוד משתמש"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-bold text-slate-700 mb-2 text-right">
              סיסמה
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                aria-invalid={invalid.pw ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
                className="w-full min-h-[44px] pl-10 pr-12 py-2 border border-slate-300 bg-white text-slate-900 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-right"
              />
              {/* Eye Icon on the Right */}
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "הסתר סיסמה" : "הצג סיסמה"}
                className="absolute inset-y-0 right-0 pr-3 flex items-center min-h-[44px] min-w-[44px] text-slate-600 hover:text-blue-600 focus:outline-none transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" />
                ) : (
                  <Eye className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div id="login-error" className="text-red-700 text-sm bg-red-50 p-3 rounded-lg border border-red-200" role="alert">
              {error}
            </div>
          )}

          <p className="text-xs text-slate-600 leading-5">
            הכניסה למערכת מהווה אישור ל
            <Link href="/privacy" className="text-blue-700 underline underline-offset-2">מדיניות הפרטיות</Link>
            {' '}ול
            <Link href="/terms" className="text-blue-700 underline underline-offset-2">תנאי השימוש</Link>.
          </p>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-sm tracking-wider rounded-lg transition-all shadow-lg hover:shadow-blue-500/20"
          >
            {loading ? "מתחבר..." : "כניסה"}
          </button>

          <div className="text-center text-sm">
            <button
              type="button"
              onClick={() => setForgotOpen(true)}
              className="inline-flex items-center justify-center min-h-[44px] px-3 text-slate-600 hover:text-blue-700 transition-colors font-medium"
            >
              שכחתי סיסמה
            </button>
          </div>

          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-600">או</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => handleGoogle('soldier')}
              disabled={googleLoading !== null || loading}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-bold text-sm transition-colors"
            >
              <GoogleIcon className="h-5 w-5" />
              {googleLoading === 'soldier' ? 'מעביר ל-Google...' : 'כניסה / הרשמה עם Google'}
            </button>

            <button
              type="button"
              onClick={() => handleGoogle('staff')}
              disabled={googleLoading !== null || loading}
              aria-describedby="staff-google-hint"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm transition-colors"
            >
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              {googleLoading === 'staff' ? 'מעביר ל-Google...' : 'כניסת סגל (קצין / חונך) עם Google'}
            </button>
            <p id="staff-google-hint" className="text-xs text-slate-600 text-center leading-5">
              הרשמת סגל נכנסת לתוקף רק לאחר אישור מפקד המגמה.
            </p>
          </div>

        </form>

        <nav aria-label="קישורי מערכת" className="text-center mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/privacy"
            className="inline-flex items-center justify-center min-h-[44px] px-3 text-xs text-slate-600 underline underline-offset-2"
          >
            מדיניות פרטיות
          </Link>
          <Link
            href="/terms"
            className="inline-flex items-center justify-center min-h-[44px] px-3 text-xs text-slate-600 underline underline-offset-2"
          >
            תנאי שימוש
          </Link>
          <Link
            href="/accessibility"
            className="inline-flex items-center justify-center min-h-[44px] px-3 text-xs text-slate-600 underline underline-offset-2"
          >
            הצהרת נגישות
          </Link>
        </nav>
      </div>

        {forgotOpen && <ForgotPasswordModal onClose={() => setForgotOpen(false)} />}
      </main>
    </>
  )
}
