'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { PanelLeft, Settings } from 'lucide-react'
import { NAV_ITEMS, TabBar, type NavPage } from './app-nav'
import { cn } from '@/lib/utils'

interface Props {
  active: NavPage
  /** The page's large title; also the small one in the phone's bar once it scrolls away. */
  title: React.ReactNode
  description?: React.ReactNode
  /** The page's own controls, to the right of the title. */
  actions?: React.ReactNode
  /** More of the side bar under the places, e.g. the app list. */
  sidebar?: React.ReactNode
  /** Option rows pinned above the content on wider screens (Marketing's). */
  toolbar?: React.ReactNode
  children: React.ReactNode
}

/**
 * Every page's frame, as in Coffer and Quire: a floating side bar with OpenConnect's places on
 * the grey canvas, and the page beside it under a large title. On phones the side bar gives way
 * to a tab bar along the bottom, and a small title fades into a bar at the top as the large
 * one scrolls away. Folding the side bar down to icons is saved with the other preferences;
 * the server writes it into <html data-nav>, so it never jumps on load.
 */
export function AppFrame({ active, title, description, actions, sidebar, toolbar, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const el = heading.current
    if (!el) return
    // The bar is 44px plus the notch; the title counts as gone once it's under it.
    const io = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div className="min-h-screen md:flex">
      <SideBar active={active}>{sidebar}</SideBar>

      <div className="min-w-0 flex-1">
        {/* Phones: a translucent bar under the status bar, with the small title. */}
        <div
          className={cn(
            'sticky top-0 z-30 border-b border-transparent bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 transition-colors duration-200 md:hidden',
            compact && 'border-border'
          )}
        >
          <div
            aria-hidden={!compact}
            className={cn('flex h-11 items-center justify-center truncate px-16 text-[0.9375rem] font-semibold transition-opacity duration-200', compact ? 'opacity-100' : 'opacity-0')}
          >
            {title}
          </div>
        </div>

        <div className="mx-auto w-full max-w-[1600px] px-4 pb-8 md:px-6 md:pt-7 lg:px-8 lg:pt-8">
          <header className="mb-6 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <h1 ref={heading} className="truncate text-[1.75rem] font-bold leading-tight tracking-tight md:text-[1.875rem] md:font-medium md:tracking-[-0.025em]">
                {title}
              </h1>
              {description && <div className="mt-1 text-sm text-muted-foreground">{description}</div>}
            </div>
            {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
          </header>
          {toolbar && (
            <div className="relative z-20 mb-6 overflow-hidden rounded-xl border border-border bg-card/90 backdrop-blur-xl supports-backdrop-filter:bg-card/80 md:sticky md:top-2 *:first:border-t-0">
              {toolbar}
            </div>
          )}
          {children}
        </div>
      </div>

      <TabBar active={active} />
    </div>
  )
}

const itemCls = (on: boolean) =>
  cn(
    'flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors nav-collapsed:w-8 nav-collapsed:justify-center nav-collapsed:px-0',
    '[&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0',
    on ? 'bg-sidebar-accent font-medium text-foreground' : 'text-foreground/80 hover:bg-sidebar-accent hover:text-foreground [&>svg]:text-muted-foreground'
  )

/** The floating side bar on wider screens: OpenConnect, its places, the page's part, Settings. */
function SideBar({ active, children }: { active: NavPage; children?: React.ReactNode }) {
  const toggle = () => {
    const root = document.documentElement
    const collapsed = root.dataset.nav !== 'collapsed'
    if (collapsed) root.dataset.nav = 'collapsed'
    else delete root.dataset.nav
    fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefs: { navCollapsed: collapsed } }) }).catch(() => {})
  }
  return (
    <aside className="sticky top-0 hidden h-svh w-64 shrink-0 p-2 pr-0 select-none md:block nav-collapsed:w-[4.5rem]">
      <div className="flex h-full flex-col rounded-xl border border-border bg-sidebar shadow-xs">
        <div className="flex items-center gap-1 px-3 pt-3 pb-1 nav-collapsed:justify-center nav-collapsed:px-0">
          <Link href="/" className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-0.5 nav-collapsed:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="h-6 w-6 shrink-0 rounded-md ring-1 ring-border" />
            <span className="truncate text-[0.9375rem] font-semibold tracking-tight">OpenConnect</span>
          </Link>
          <button onClick={toggle} title="Fold the side bar" aria-label="Fold the side bar" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground">
            <PanelLeft className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Main" className="flex flex-col gap-px px-2 pt-2 nav-collapsed:items-center">
          {NAV_ITEMS.map(({ page, href, label, icon: Icon }) => (
            <Link key={page} href={href} aria-current={active === page ? 'page' : undefined} title={label} className={itemCls(active === page)}>
              <Icon />
              <span className="truncate nav-collapsed:hidden">{label}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-2">{children}</div>

        <div className="flex flex-col border-t border-border p-2 nav-collapsed:items-center">
          <Link href="/settings" aria-current={active === 'settings' ? 'page' : undefined} title="Settings" className={itemCls(active === 'settings')}>
            <Settings />
            <span className="truncate nav-collapsed:hidden">Settings</span>
          </Link>
        </div>
      </div>
    </aside>
  )
}

/** A labelled group in the side bar, like Coffer's "Local" and "Cloud". Collapsed, just its items. */
export function SideGroup({ label, action, children }: { label: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex h-7 items-center justify-between px-2 text-xs font-medium text-muted-foreground nav-collapsed:hidden">
        {label}
        {action}
      </div>
      {children}
    </div>
  )
}
