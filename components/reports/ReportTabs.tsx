'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** מעבר בין הדוחות — כרטיסיות בראש כל מסך דוח. */
const TABS = [
  { href: '/reports/trainings', label: 'אימונים' },
  { href: '/reports/soldiers', label: 'חיילים' },
  { href: '/reports/reasons', label: 'ביטולים' },
  { href: '/reports/response', label: 'זמני תגובה' },
  { href: '/reports/zones', label: 'גזרות' },
  { href: '/reports/units', label: 'יחידות' },
  { href: '/reports/completion', label: 'לומדות' },
  { href: '/reports/feedback', label: 'משובים' },
]

export default function ReportTabs() {
  const pathname = usePathname()

  return (
    <nav className="grid grid-cols-3 gap-2 mb-4" aria-label="מעבר בין דוחות">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname?.startsWith(tab.href + '/')
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex items-center justify-center min-h-[44px] rounded-xl border px-2 text-sm font-bold transition-colors ${
              active
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
