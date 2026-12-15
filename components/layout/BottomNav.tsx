
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { navHref, isNavActive } from '@/lib/navigation'
import { usePathname } from 'next/navigation'
import {
  Home, Calendar, BookOpen, Users, BarChart3, ClipboardList, UserCog, MoreHorizontal, KeyRound, UserPlus,
} from 'lucide-react'
import { bottomNavItemsFor, moreItemsFor, shortLabelFor, type NavKey } from '@/lib/permissions'

interface BottomNavProps {
  role?: string
}

const ICONS: Record<NavKey, typeof Home> = {
  home: Home,
  'my-trainings': ClipboardList,
  soldiers: Users,
  users: UserCog,
  trainings: Calendar,
  lectures: BookOpen,
  reports: BarChart3,
  'password-requests': KeyRound,
  'signup-requests': UserPlus,
  more: MoreHorizontal,
}

/**
 * סרגל הניווט במובייל: ארבעה פריטים קבועים לפי התפקיד, וכל השאר ב"עוד".
 * כך הסרגל נשאר מרווח ונוח לאצבע גם לתפקידים עם הרבה הרשאות.
 */
export default function BottomNav({ role }: BottomNavProps) {
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  const items = bottomNavItemsFor(role)
  const more = moreItemsFor(role)

  // Esc סוגר את התפריט — כמו כל תפריט במערכת
  useEffect(() => {
    if (!moreOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [moreOpen])

  return (
    <>
      <nav className="fixed bottom-0 right-0 left-0 bg-white border-t border-slate-200 z-40 md:hidden">
        <div className="flex justify-around items-center h-16">
          {items.map((item) => {
            const Icon = ICONS[item.key]
            const isActive = isNavActive(item.href, pathname)
            return (
              <Link
                key={item.key}
                href={navHref(item.href, pathname)}
                className={`flex flex-col items-center justify-center gap-1 w-full h-full min-h-[56px] transition-colors ${
                  isActive ? 'text-blue-600' : 'text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{shortLabelFor(item, role)}</span>
              </Link>
            )
          })}

          {more.length > 0 && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="עוד"
              className="flex flex-col items-center justify-center gap-1 w-full h-full min-h-[56px] text-slate-600 transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
              <span className="text-[10px] font-medium">עוד</span>
            </button>
          )}
        </div>
      </nav>

      {/* "עוד" נפתח כלפי מעלה, תופס רק את החלק התחתון, ונסגר בלחיצה בכל מקום אחר */}
      {moreOpen && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/20 md:hidden"
            onClick={() => setMoreOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed bottom-16 right-2 left-2 z-40 md:hidden bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-zoom-in">
            {more.map((item) => {
              const Icon = ICONS[item.key]
              return (
                <Link
                  key={item.key}
                  href={navHref(item.href, pathname)}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 min-h-[56px] px-4 hover:bg-slate-50 active:bg-slate-100 transition-colors border-b border-slate-100 last:border-b-0"
                >
                  <Icon className="w-5 h-5 text-slate-600" />
                  <span className="font-medium text-slate-800">{item.label}</span>
                </Link>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
