import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'

/** אריח של פעולה מהירה במסך הבית — מבנה אחד לכל התפקידים. */
export interface QuickAction {
  href: string
  label: string
  icon: LucideIcon
}

export default function QuickActionTile({ href, label, icon: Icon }: QuickAction) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-1.5 rounded-xl bg-white border border-slate-200 min-h-[72px] py-3 hover:bg-slate-50 transition-colors"
    >
      <Icon className="h-5 w-5 text-slate-600" />
      <span className="text-[11px] font-bold text-slate-800">{label}</span>
    </Link>
  )
}
