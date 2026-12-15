'use client'

import { useEffect, useState } from 'react'
import { LogOut } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { createClient } from '@/lib/supabase/client'

interface UserData {
  personal_id: string | null
  full_name: string | null
  role: string | null
  military_rank: string | null
  military_role: string | null
  phone: string | null
  base_name: string | null
  unit_symbol?: string | null
  unit_name?: string | null
  notifications_enabled?: boolean | null
}

interface ProfileSheetProps {
  open: boolean
  onClose: () => void
}

export function ProfileSheet({ open, onClose }: ProfileSheetProps) {
  const [userData, setUserData] = useState<UserData | null>(null)

  useEffect(() => {
    if (!open) return
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()
      
      if (error) {
        console.error('Profile fetch error:', error)
      }
      if (data) {
        setUserData(data)
      }
    })

  }, [open])



  return (
    <Sheet open={open} onClose={onClose} title="פרופיל">
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-600 mb-1">שם מלא</label>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">{userData?.full_name || '—'}</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-600 mb-1">דרגה</label>
              <p className="text-sm text-slate-900 dark:text-slate-100">{userData?.military_rank || '—'}</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-600 mb-1">תפקיד צבאי</label>
              <p className="text-sm text-slate-900 dark:text-slate-100">{userData?.military_role || '—'}</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-600 mb-1">קוד משתמש</label>
              <p className="text-sm text-slate-900 dark:text-slate-100 font-mono">{userData?.personal_id || '—'}</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-600 mb-1">טלפון</label>
              <p className="text-sm text-slate-900 dark:text-slate-100" dir="rtl">{userData?.phone || '—'}</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-600 mb-1">סימול יחידה</label>
              <p className="text-sm text-slate-900 dark:text-slate-100">{userData?.unit_symbol || userData?.unit_name || '—'}</p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            onClose()
            await createClient().auth.signOut()
            window.location.href = '/login'
          }}
          className="flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 text-sm font-medium transition-colors"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          התנתק
        </button>
      </div>
    </Sheet>
  )
}
