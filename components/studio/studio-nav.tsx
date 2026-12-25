import Link from 'next/link'
import { Settings } from 'lucide-react'
import { NAV_ITEMS, TAB_ITEMS } from '@/components/nav/app-nav'
import type { RailHost } from '@studio/components/AppRail'
import styles from './studio-nav.module.css'

/**
 * On wider screens the editor's own side panel is the side bar: OpenConnect and its places on
 * top, the studio's apps and layers under them, Settings at the foot, the same as on the other
 * pages (components/nav/app-frame.tsx). The studio's styles draw it, since this page has no Tailwind.
 */
export const STUDIO_HOST: RailHost = {
  brand: (
    <Link href="/" className={styles.brand}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" width={24} height={24} />
      <span>OpenConnect</span>
    </Link>
  ),
  places: (
    <nav aria-label="Main" className={styles.places}>
      {NAV_ITEMS.map(({ page, href, label, icon: Icon }) => (
        <Link key={page} href={href} className={styles.item} title={label} aria-current={page === 'studio' ? 'page' : undefined}>
          <Icon size={16} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  ),
  foot: (
    <div className={styles.foot}>
      <Link href="/settings" className={styles.item} title="Settings">
        <Settings size={16} />
        <span>Settings</span>
      </Link>
    </div>
  ),
}

/** The studio page: the editor fills the window; on phones, a title on top and the tab bar below. */
export function StudioFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.frame}>
      <header className={styles.bar}>Studio</header>
      {children}
      <nav aria-label="Main" className={styles.tabBar}>
        {TAB_ITEMS.map(({ page, href, label, icon: Icon }) => (
          <Link key={page} href={href} className={styles.tabBarItem} aria-current={page === 'studio' ? 'page' : undefined}>
            <Icon size={23} strokeWidth={page === 'studio' ? 2.25 : 1.75} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
