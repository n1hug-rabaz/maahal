"use client"

import Image from 'next/image'

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

export default function ChangePasswordPage() {
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)
  const [validSession, setValidSession] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setValidSession(true)
        setChecking(false)
      }
    })
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setValidSession(true)
      setChecking(false)
    })
    const timeout = setTimeout(() => setChecking(false), 5000)
    return () => { subscription.unsubscribe(); clearTimeout(timeout) }
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirmPassword) {
      setError("הסיסמאות לא תואמות")
      return
    }
    if (password.length < 8) {
      setError("הסיסמה חייבת להיות לפחות 8 תווים")
      return
    }

    setLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(updateError.message)
        setLoading(false)
        return
      }

      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        // דרך פונקציה מאובטחת — כתיבה ישירה לטבלת users חסומה מהדפדפן
        const { error: markError } = await supabase.rpc('complete_password_change')
        if (markError) {
          setError('הסיסמה הוחלפה, אבל סימון השינוי נכשל: ' + markError.message)
          setLoading(false)
          return
        }
      }

      router.push("/dashboard")
      router.refresh()
    } catch (err) {
      setError("אירעה שגיאה. נסה שוב.")
      setLoading(false)
    }
  }

  if (checking) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-b from-slate-50 to-white dark:from-slate-900 dark:to-slate-800 px-4">
        <div className="text-slate-600 dark:text-slate-600" role="status" aria-live="polite">טוען...</div>
      </main>
    )
  }

  if (!validSession) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-b from-slate-50 to-white dark:from-slate-900 dark:to-slate-800 px-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-8 mt-6">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">המרכז לאימונים לוגיסטיים</h1>
            <p className="text-slate-600 dark:text-slate-600">איפוס סיסמה</p>
          </div>
          <div className="bg-white dark:bg-slate-800 shadow-lg rounded-xl p-8 border border-slate-200 dark:border-slate-700 text-center space-y-4">
            <div className="text-amber-600 text-5xl" aria-hidden="true">⚠</div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">הקישור לא תקף</h2>
            <p className="text-slate-600 dark:text-slate-600 text-sm">יש לבקש קישור חדש לאיפוס סיסמה.</p>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-[100dvh] flex items-center justify-center bg-gradient-to-b from-slate-50 to-white dark:from-slate-900 dark:to-slate-800 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-6">
            <Image
              src="/logo.png"
              alt="המרכז לאימונים לוגיסטיים"
              width={96}
              height={96}
              className="h-24 w-24 object-contain"
              priority
            />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            המרכז לאימונים לוגיסטיים
          </h1>
          <p className="text-slate-600 dark:text-slate-600 mt-2">שינוי סיסמה</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-800 shadow-lg rounded-xl p-8 space-y-6 border border-slate-200 dark:border-slate-700">
          <p className="text-slate-600 dark:text-slate-600 text-sm">בחר סיסמה חדשה (לפחות 8 תווים).</p>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              סיסמה חדשה
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
                style={{ textAlign: "left" }}
                className="w-full min-h-[44px] px-4 py-2 pr-12 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "הסתר סיסמה" : "הצג סיסמה"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-2 flex items-center justify-center min-h-[44px] min-w-[44px] text-slate-600 hover:text-slate-700 dark:hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-full transition-colors"
              >
                {showPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" xmlnsXlink="http://www.w3.org/1999/xlink" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              אישור סיסמה
            </label>
            <div className="relative">
              <input
                id="confirmPassword"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                dir="ltr"
                style={{ textAlign: "left" }}
                className="w-full min-h-[44px] px-4 py-2 pr-12 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "הסתר סיסמה" : "הצג סיסמה"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-2 flex items-center justify-center min-h-[44px] min-w-[44px] text-slate-600 hover:text-slate-700 dark:hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-full transition-colors"
              >
                {showPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" xmlnsXlink="http://www.w3.org/1999/xlink" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="text-red-600 text-sm bg-red-50 p-3 rounded-lg" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-medium rounded-lg transition-colors"
          >
            {loading ? "מעדכן..." : "עדכן סיסמה"}
          </button>
        </form>
      </div>
      <div className="fixed bottom-4 left-0 right-0 flex justify-center">
      </div>
    </main>
  )
}
