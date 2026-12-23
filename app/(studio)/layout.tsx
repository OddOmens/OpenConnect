import type { Metadata, Viewport } from 'next'
// The studio's own look (its CSS sets html, body and form controls), kept apart from the
// dashboard's: a separate root layout means a full page load between the two.
import '@studio/fonts'
import '@studio/styles.css'
// After the studio's styles: OpenConnect's colours and font over its chrome.
import './oc-look.css'
import { SessionWatcher } from '@/components/auth/session-watcher'
import { AppShell } from '@/components/nav/app-shell'
import { getUiPrefs } from '@/lib/config'
import { pwaMetadata, pwaViewport } from '@/lib/pwa'
import { UI_SCALE_SCRIPT } from '@/lib/theme'

// The theme is read per request so the page arrives in the right colours.
export const dynamic = 'force-dynamic'

/** OpenConnect's appearance settings (light/dark, interface size), which the studio follows. */
function dashboardPrefs() {
  try {
    return getUiPrefs()
  } catch {
    return { theme: 'system' as const, uiScale: 'auto' as const }
  }
}
const dashboardTheme = () => dashboardPrefs().theme

export function generateMetadata(): Metadata {
  return {
    title: 'Studio · OpenConnect',
    description: 'App Store screenshot studio',
    ...pwaMetadata(dashboardTheme()),
  }
}

export function generateViewport(): Viewport {
  return pwaViewport(dashboardTheme())
}

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  const { theme, uiScale } = dashboardPrefs()
  return (
    <html lang="en" data-oc-theme={theme} data-theme={theme === 'light' ? 'light' : theme === 'dark' ? 'dark' : undefined} data-ui-scale={uiScale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: UI_SCALE_SCRIPT }} />
      </head>
      <body>
        <SessionWatcher />
        <AppShell />
        {children}
      </body>
    </html>
  )
}
