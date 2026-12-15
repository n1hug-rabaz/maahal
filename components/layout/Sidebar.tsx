'use client'
import Link from 'next/link'
import { navHref, isNavActive } from '@/lib/navigation'
import { usePathname } from 'next/navigation'
import { Home, Calendar, BookOpen, Users, BarChart3, ClipboardList, UserCog, MoreHorizontal, KeyRound, UserPlus } from 'lucide-react'
import { navItemsFor, navLabelFor, type NavKey } from '@/lib/permissions'

interface SidebarProps {
  role?: string
}

const ICONS: Record<NavKey, typeof Home> = {
  home: Home,
  trainings: Calendar,
  lectures: BookOpen,
  soldiers: Users,
  'my-trainings': ClipboardList,
  users: UserCog,
  more: MoreHorizontal,
  reports: BarChart3,
  'password-requests': KeyRound,
  'signup-requests': UserPlus,
}

export default function Sidebar({ role }: SidebarProps) {
  const pathname = usePathname()
  const items = navItemsFor(role)
  
  return (
    <aside className="hidden md:flex flex-col w-64 bg-slate-800 h-screen fixed right-0 top-0 z-20 shadow-xl">
      <div className="flex flex-col gap-0 p-0 h-full overflow-y-auto pt-20">
        {items.map((item) => {
          const Icon = ICONS[item.key]
          const isActive = isNavActive(item.href, pathname)
          return (
            <Link
              key={item.key}
              href={navHref(item.href, pathname)}
              className={`relative flex items-center gap-3 px-4 py-3 border-b border-slate-700 transition-all ${
                isActive
                  ? 'bg-slate-700 text-blue-300 font-bold'
                  : 'text-slate-300 hover:bg-slate-700/50 hover:text-blue-200'
              }`}
            >
              {isActive && <div className="absolute right-0 top-0 bottom-0 w-1 bg-blue-400"></div>}
              <Icon className="w-5 h-5" />
              <span>{navLabelFor(item, role)}</span>
            </Link>
          )
        })}
      </div>
    </aside>
  )
}
