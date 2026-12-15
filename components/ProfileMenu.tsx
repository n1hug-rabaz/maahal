
'use client'

import { useState } from 'react'
import { LogOut, User, KeyRound, Bell } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import CloseButton from '@/components/ui/CloseButton'
import { createClient } from '@/lib/supabase/client'
import { Sheet } from '@/components/ui/Sheet'
import { ProfileSheet } from '@/components/layout/ProfileSheet'
import NotificationSettings from '@/components/notifications/NotificationSettings'

export function ProfileMenu({
  fullName,
  role,
  militaryRank,
  militaryRole,
  loaded = true,
}: {
  fullName?: string
  role?: string
  militaryRank?: string | null
  militaryRole?: string | null
  loaded?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [permissionsOpen, setPermissionsOpen] = useState(false)
  const supabase = createClient()
  const initial = fullName?.charAt(0).toUpperCase() || ''

  const handleLogout = async () => {
    await supabase.auth.signOut()
    window.location.href = '/login'
  }

  return (
    <>
      <div className="relative flex items-center gap-2">
        <button
          onClick={() => setOpen(!open)}
          className="relative h-11 w-11 rounded-full bg-slate-800 border border-yellow-600 text-white font-bold flex items-center justify-center hover:bg-slate-700 transition-colors shadow-lg"
          aria-label="תפריט משתמש"
          aria-expanded={open}
          aria-haspopup="menu"
        >
          {loaded ? initial : (
            <span className="h-4 w-4 rounded-full bg-slate-600 animate-pulse" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 sm:px-3 rounded-lg border border-red-400/40 bg-red-500/10 text-red-200 hover:bg-red-500/20 hover:text-red-100 text-sm font-medium transition-colors"
          aria-label="התנתק"
          title="התנתק"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">התנתק</span>
        </button>

        {open && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              role="menu"
              className="absolute top-12 right-0 w-60 max-w-[calc(100vw-1rem)] rounded-xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 py-2 z-50 overflow-hidden"
            >
              {/* Gold Accent Header */}
              <div className="h-1 w-full bg-gradient-to-l from-yellow-600 to-transparent mb-2"></div>
              
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {militaryRole && <span className="text-yellow-600 ml-2">{militaryRole}</span>}
                  {militaryRank && <span className="text-yellow-600 ml-2">{militaryRank}</span>}
                  {fullName || 'משתמש'}
                </p>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => { setOpen(false); setProfileOpen(true) }}
                className="flex items-center gap-3 w-full px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm text-slate-900 dark:text-slate-100 transition-colors border-b border-slate-100 dark:border-slate-700"
              >
                <User className="w-4 h-4 text-slate-600" />
                פרופיל
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => { setOpen(false); setPermissionsOpen(true) }}
                className="flex items-center gap-3 w-full px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm text-slate-900 dark:text-slate-100 transition-colors border-b border-slate-100 dark:border-slate-700"
              >
                <Bell className="w-4 h-4 text-slate-600" />
                הרשאות
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => { setOpen(false); setPasswordOpen(true) }}
                className="flex items-center gap-3 w-full px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm text-slate-900 dark:text-slate-100 transition-colors"
              >
                <KeyRound className="w-4 h-4 text-slate-600" />
                שינוי סיסמה
              </button>


              <div className="p-2">
                <button
                  onClick={handleLogout}
                  type="button"
                  role="menuitem"
                  className="flex items-center gap-3 w-full px-3 py-2.5 hover:bg-red-50 dark:hover:bg-red-900/20 text-sm text-red-600 dark:text-red-400 transition-colors rounded-lg border border-red-100 dark:border-red-900/30"
                >
                  <LogOut className="w-4 h-4" />
                  התנתק
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
      <Sheet open={permissionsOpen} onClose={() => setPermissionsOpen(false)} title="הרשאות">
        <NotificationSettings />
      </Sheet>
    </>
  )
}

function ChangePasswordModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    if (!currentPassword) {
      setError('הזן את הסיסמה הנוכחית')
      return
    }
    if (newPassword.length < 8) {
      setError('הסיסמה החדשה חייבת להכיל לפחות 8 תווים')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('הסיסמאות החדשות אינן תואמות')
      return
    }

    setLoading(true)
    const supabase = createClient()

    const { data: { user } } = await supabase.auth.getUser()
    const userEmail = user?.email

    if (!userEmail) {
      setError('לא אותר משתמש מחובר')
      setLoading(false)
      return
    }

    // ודא שהסיסמה הנוכחית נכונה
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: userEmail,
      password: currentPassword,
    })

    if (signInError) {
      setError('הסיסמה הנוכחית שגויה')
      setLoading(false)
      return
    }

    // שנה סיסמה
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    })

    setLoading(false)
    if (updateError) {
      setError(updateError.message || 'אירעה שגיאה')
      return
    }

    setSuccess(true)
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
  }

  const inputType = showPassword ? 'text' : 'password'
  const eyeButton = (
    <button
      type="button"
      onClick={() => setShowPassword(!showPassword)}
      aria-label={showPassword ? 'הסתר סיסמה' : 'הצג סיסמה'}
      className="absolute inset-y-0 right-2 flex items-center justify-center min-h-[44px] min-w-[44px] text-slate-600 hover:text-yellow-600 focus:outline-none transition-colors"
    >
      {showPassword ? (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
      )}
    </button>
  )

  return (
    <Modal open={open} onClose={onClose} label="שינוי סיסמה">
      <div className="bg-white dark:bg-slate-800 rounded-xl p-6 w-full max-w-md border border-slate-200 dark:border-slate-700 relative max-h-[85dvh] overflow-y-auto shadow-xl">
        <div className="h-1 w-24 bg-gradient-to-r from-yellow-600 to-transparent rounded-full mb-6"></div>
        <CloseButton onClick={onClose} />
        <h2 className="font-serif text-xl font-bold text-slate-900 dark:text-slate-100 mb-4 text-center px-10 pt-1">
          שינוי סיסמה
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-600">
            לאחר שינוי הסיסמה, כל המכשירים האחרים יתנתקו מהחשבון.
          </p>
          <div>
            <label htmlFor="pw_current" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              סיסמה נוכחית
            </label>
            <div className="relative">
              <input
                id="pw_current"
                type={inputType}
                required
                dir="ltr"
                style={{ textAlign: 'left' }}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full min-h-[44px] px-4 py-2 pr-12 border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-1 focus:ring-yellow-600 focus:border-yellow-600 transition-all"
              />
              {eyeButton}
            </div>
          </div>
          <div>
            <label htmlFor="pw_new" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              סיסמה חדשה
            </label>
            <div className="relative">
              <input
                id="pw_new"
                type={inputType}
                required
                dir="ltr"
                style={{ textAlign: 'left' }}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full min-h-[44px] px-4 py-2 pr-12 border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-1 focus:ring-yellow-600 focus:border-yellow-600 transition-all"
              />
              {eyeButton}
            </div>
          </div>
          <div>
            <label htmlFor="pw_confirm" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              אימות סיסמה חדשה
            </label>
            <div className="relative">
              <input
                id="pw_confirm"
                type={inputType}
                required
                dir="ltr"
                style={{ textAlign: 'left' }}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full min-h-[44px] px-4 py-2 pr-12 border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:ring-1 focus:ring-yellow-600 focus:border-yellow-600 transition-all"
              />
              {eyeButton}
            </div>
          </div>
          {error && (
            <div className="text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-900/20 p-3 rounded-lg border border-red-200 dark:border-red-900/30" role="alert">
              {error}
            </div>
          )}
          {success && (
            <div className="text-green-700 dark:text-green-400 text-sm bg-green-50 dark:bg-green-900/20 p-3 rounded-lg border border-green-200 dark:border-green-900/30" role="status">
              הסיסמה שונתה בהצלחה
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[44px] bg-yellow-600 hover:bg-yellow-700 disabled:bg-slate-500 text-white font-bold rounded-lg transition-all shadow-lg"
            >
              {loading ? 'מעדכן...' : 'שנה סיסמה'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              ביטול
            </button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
