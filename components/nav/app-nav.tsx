import Link from 'next/link'
import { Images, LayoutDashboard, Megaphone, Search, Settings } from 'lucide-react'
import { cn } from '@/lib/utils'

export type NavPage = 'dashboard' | 'aso' | 'marketing' | 'studio' | 'settings'

// The same places, in the same order, on every page (components/nav/app-frame.tsx). The studio
// draws the same side bar in its own styles (components/studio/studio-nav.tsx); keep the two in step.
export const NAV_ITEMS = [
  { page: 'dashboard', href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { page: 'aso', href: '/aso', label: 'ASO', icon: Search },
  { page: 'marketing', href: '/marketing', label: 'Marketing', icon: Megaphone },
  { page: 'studio', href: '/studio', label: 'Studio', icon: Images },
] as const

/** The phone tab bar: the same places, and Settings. */
export const TAB_ITEMS = [...NAV_ITEMS, { page: 'settings', href: '/settings', label: 'Settings', icon: Settings }] as const

/** iOS-style tab bar along the bottom of a phone screen, clear of the home indicator. */
export function TabBar({ active }: { active: NavPage }) {
  return (
    <nav
      aria-label="Main"
      data-tab-bar
      className="fixed inset-x-0 bottom-0 z-40 select-none border-t border-border bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
    >
      <div className="mx-auto flex h-[50px] max-w-lg items-stretch">
        {TAB_ITEMS.map(({ page, href, label, icon: Icon }) => (
          <Link
            key={page}
            href={href}
            aria-current={active === page ? 'page' : undefined}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-0.5 pt-1 text-2xs font-medium [-webkit-touch-callout:none]',
              active === page ? 'text-tint' : 'text-muted-foreground'
            )}
          >
            <Icon className="h-[23px] w-[23px]" strokeWidth={active === page ? 2.25 : 1.75} />
            <span>{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  )
}
