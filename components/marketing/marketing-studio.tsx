'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AppFrame } from '@/components/nav/app-frame'
import { AppSelector, type App } from '@/components/dashboard/app-selector'
import { type PromoScreens } from './screen-thumb'
import { PromoCardEditor, PromoCardPanel } from './promo-card-editor'
import { AllCardsPanel, StatsCardEditor, StatsCardPanel, USES_RANGE } from './studio-panels'
import { ANIMATED_TEMPLATES, hasOwnSettings, previewParam, promoUrl, resolvePromo, statsUrl, type ResolvedPromo } from '@/lib/promo-settings'
import {
  AlertTriangle, Award, Clapperboard, Download, Globe, Heart, Images, LayoutDashboard, ListChecks, Loader2, Map as MapIcon, Maximize2, MessageSquareQuote, PartyPopper,
  Crosshair, Hash, Layers, Megaphone, Quote, TextQuote, Rocket, SlidersHorizontal, Smartphone, Sparkles, Star, Store, Trophy, X, Maximize, ListOrdered, Scale, BellRing, LayoutGrid, Tag,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { EmptyState, Segmented } from '@/components/dashboard/section'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AUTO_ACCENT, CARD_SIZES, CardSizeId, MARKETING_FILTERS, MarketingFilterId, PROMO_FORMATS, PROMO_TEMPLATES, PromoFormatId, PromoTemplateId,
  SHARE_TEMPLATES, ShareTemplateId, UiPrefs,
} from '@/lib/prefs'
import { cn } from '@/lib/utils'

type Marketing = UiPrefs['marketing']
type Copy = Marketing['copy'][string]

const STATS_ICONS: Record<ShareTemplateId, React.ElementType> = {
  overview: LayoutDashboard,
  reach: Globe,
  map: MapIcon,
  rating: Star,
  review: MessageSquareQuote,
  milestone: Trophy,
}

const PROMO_ICONS: Record<PromoTemplateId, React.ElementType> = {
  launch: Rocket,
  hook: Megaphone,
  spotlight: Crosshair,
  cascade: Layers,
  number: Hash,
  quote: TextQuote,
  update: Sparkles,
  screens: Images,
  loved: Heart,
  reviews: MessageSquareQuote,
  highlight: Quote,
  download: Smartphone,
  feature: ListChecks,
  store: Store,
  rated: Award,
  milestone: PartyPopper,
  bleed: Maximize,
  steps: ListOrdered,
  versus: Scale,
  notify: BellRing,
  wall: LayoutGrid,
  offer: Tag,
}

const ASPECT: Record<PromoFormatId, string> = {
  '1x1': 'aspect-square',
  '4x5': 'aspect-4/5',
  '9x16': 'aspect-9/16',
  '16x9': 'aspect-video',
}

// The narrowest a card gets in the grid, per shape and card size: the grid fits as many as it can,
// whether or not the settings panel is beside it.
type Shape = 'portrait' | 'tall' | 'wide'
const MIN_WIDTH: Record<Shape, Record<CardSizeId, number>> = {
  portrait: { s: 160, m: 240, l: 340 },
  tall: { s: 130, m: 190, l: 270 },
  wide: { s: 280, m: 400, l: 560 },
}
const shapeOf = (f: PromoFormatId): Shape => (f === '16x9' ? 'wide' : f === '9x16' ? 'tall' : 'portrait')

const SIZE: Record<PromoFormatId, string> = {
  '1x1': '1080x1080',
  '4x5': '1080x1350',
  '9x16': '1080x1920',
  '16x9': '1920x1080',
}

/** "4:5 · 1080×1350", or just "4:5" on a phone. */
function SizeLabel({ text }: { text: string }) {
  const [ratio, size] = text.split(' · ')
  return (
    <>
      {ratio}
      <span className="hidden 2xl:inline"> · {size}</span>
    </>
  )
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

/**
 * One preview. Until its first image is in it shows a spinner; after that a change of settings
 * keeps the last image up (with a small spinner) until the new one has loaded, so nothing blanks
 * out while you tweak. Hovering it fetches the full-size card, so the popup opens sharp.
 */
function Preview({ src, full, alt, aspect, selected, onSelect, onEnlarge }: {
  src: string
  full: string
  alt: string
  aspect: string
  selected: boolean
  onSelect: () => void
  onEnlarge: () => void
}) {
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    if (!shown || shown === src) return
    const next = new Image()
    next.onload = next.onerror = () => setShown(src)
    next.src = src
    return () => {
      next.onload = next.onerror = null
    }
  }, [src, shown])
  const hover = useRef<ReturnType<typeof setTimeout>>(undefined)
  const prefetch = () => {
    hover.current = setTimeout(() => {
      new Image().src = full
    }, 250)
  }
  useEffect(() => () => clearTimeout(hover.current), [])
  return (
    <div
      onPointerEnter={prefetch}
      onPointerLeave={() => clearTimeout(hover.current)}
      className={cn(
        'group relative w-full overflow-hidden rounded-lg border bg-card transition-shadow',
        selected ? 'border-primary ring-2 ring-primary' : 'border-border',
        aspect
      )}
    >
      <button onClick={onSelect} className="absolute inset-0 block h-full w-full" aria-label={`Customize ${alt}`} aria-pressed={selected}>
        {!shown && (
          <span className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </span>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shown ?? src} alt={alt} loading="lazy" onLoad={() => !shown && setShown(src)} className={cn('h-full w-full object-cover transition-opacity', shown ? 'opacity-100' : 'opacity-0')} />
      </button>
      {shown && shown !== src && (
        <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-background/80 p-1.5 text-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
        </span>
      )}
      <button
        onClick={onEnlarge}
        title="Enlarge"
        aria-label={`Enlarge ${alt}`}
        className="absolute right-2 top-2 rounded-md bg-background/80 p-1.5 text-foreground opacity-0 transition-opacity hover:bg-background focus-visible:opacity-100 group-hover:opacity-100"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </div>
  )
}

/** Saves settings a moment after the last change, so they're kept between visits. */
function useSaved<T>(key: 'share' | 'marketing', initial: T) {
  const [value, setValue] = useState<T>(initial)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const update = (patch: Partial<T>) =>
    setValue((prev) => {
      const next = { ...prev, ...patch }
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefs: { [key]: next } }) }).catch(() => {})
      }, 400)
      return next
    })
  return [value, setValue, update] as const
}

/** `value`, but only once it has stopped changing for `ms` (so typing doesn't re-render cards per key). */
function useSettled<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return settled
}

interface Card {
  key: string      // "p:<template>" or "s:<template>"
  kind: 'promo' | 'stats'
  name: string     // shown under the preview
  title: string    // dialog title / alt text
  url: string
  file: string
  aspect: string   // CSS aspect class
  icon: React.ElementType
  promo?: PromoTemplateId
  stats?: ShareTemplateId
  resolved?: ResolvedPromo
  edited?: boolean // a promo card with settings of its own
  animated?: boolean
}

/** What the server already knows when it sends the page (see app/(dashboard)/marketing/page.tsx). */
export interface MarketingInitial {
  share: UiPrefs['share']
  marketing: Marketing
  apps: App[]
  months: string[]
  screens: { app: string; data: PromoScreens } | null // the picked app's, when they were quick to get
  statsVersion: string // goes in the stats cards' URLs, so the browser can keep them
}

// window.isSecureContext never changes while the page is open: nothing to subscribe to.
const noSubscribe = () => () => {}
// The settings panel sits beside the cards from this width; narrower, settings open in a popup.
const WIDE = '(min-width: 1280px)'
const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}

export function MarketingStudio({ initial }: { initial: MarketingInitial }) {
  const { months } = initial
  const [apps, setApps] = useState(initial.apps)
  const [share, , updateShare] = useSaved<UiPrefs['share']>('share', initial.share)
  const [mk, , updateMk] = useSaved<Marketing>('marketing', initial.marketing)
  const [busy, setBusy] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null) // in the side panel
  const [dialogKey, setDialogKey] = useState<string | null>(null)     // in the popup
  const [allOpen, setAllOpen] = useState(false)                       // narrow screens: "All cards" in a popup
  // Browsers block file downloads on plain http:// pages (except localhost).
  const secure = useSyncExternalStore(noSubscribe, () => window.isSecureContext, () => true)
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true)
  const panelOpen = mk.optionsOpen
  const showPanel = wide && panelOpen

  // --- The app: one app (its promos and stats cards) or All Apps (stats cards only) --------
  const visible = apps.filter((a) => !a.hidden)
  const app = mk.app === 'all' ? null : visible.find((a) => a.apple_id === mk.app) ?? visible[0] ?? null
  const appId = app?.apple_id ?? null
  const appName = app ? app.name.split(':')[0] : null
  const statsTarget = appId ?? 'all'
  const toggleApp = async (id: string) => {
    // A hidden app leaves the list: don't stay on it.
    if (id === appId) updateMk({ app: '' })
    await fetch('/api/apps', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apple_id: id }) }).catch(() => {})
    setApps((list) => list.map((a) => (a.apple_id === id ? { ...a, hidden: true } : a)))
  }

  // --- Stats cards: every stats design for the app (or All Apps) ---------------------------
  // Which review the Review card shows ("Another review" steps through them), per app.
  const [picks, setPicks] = useState<Record<string, number>>({})
  // Typed text (Milestone's lines) re-renders the cards once typing stops.
  const statsShare = { ...share, milestone: useSettled(share.milestone, 700) }
  const statsLabel = appName ?? 'All Apps'
  const statsCards: Card[] = (Object.keys(SHARE_TEMPLATES) as ShareTemplateId[]).map((t) => ({
    key: `s:${t}`,
    kind: 'stats',
    name: SHARE_TEMPLATES[t],
    title: `${statsLabel} · ${SHARE_TEMPLATES[t]}`,
    url: statsUrl(statsTarget, { ...statsShare, template: t }, t === 'review' ? picks[statsTarget] ?? 0 : 0, initial.statsVersion),
    file: `${slug(statsLabel)}-${t}${USES_RANGE.includes(t) ? `-${share.range.replace('m:', '')}` : ''}-${share.format === '4x5' ? '1080x1350' : '1080x1920'}.png`,
    aspect: ASPECT[share.format],
    icon: STATS_ICONS[t],
    stats: t,
  }))

  // --- Promo cards: the app in every promo template ----------------------------------------
  const copy: Copy = (appId && mk.copy[appId]) || {}
  const setCopy = (patch: Copy) => appId && updateMk({ copy: { ...mk.copy, [appId]: { ...copy, ...patch } } })
  const settledCopy = useSettled(copy, 700)
  const settledAccent = useSettled(mk.accent, 300)

  // Screenshots the cards can show: the app's studio screens and its App Store ones. The picked
  // ones (in order) are kept per app; until some are picked the cards use the defaults.
  const [loadedScreens, setLoadedScreens] = useState<{ app: string; data: PromoScreens } | null>(initial.screens)
  // Only the answer for the app on screen counts (switching apps shows "Loading…" until it's in).
  const screens = loadedScreens && loadedScreens.app === appId ? loadedScreens.data : null
  const haveScreens = !!screens
  useEffect(() => {
    if (!appId || haveScreens) return
    let live = true
    fetch(`/api/marketing/promo?app=${appId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && d && setLoadedScreens({ app: appId, data: d }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [appId, haveScreens])
  // 'auto' is the app icon's colour: the server works it out; the swatches show the same one.
  const iconAccent = screens?.iconAccent ?? '#3b82f6'
  const shownAccent = mk.accent === AUTO_ACCENT ? iconAccent : mk.accent
  const pickedShots = (appId && mk.shots[appId]) || []
  const available = new Set(screens?.screens.map((x) => x.id) ?? [])
  const shownShots = (pickedShots.length ? pickedShots : screens?.defaults ?? []).filter((id) => !screens || available.has(id))
  const toggleShot = (id: string) => {
    if (!appId) return
    const next = shownShots.includes(id) ? shownShots.filter((x) => x !== id) : [...shownShots, id]
    updateMk({ shots: { ...mk.shots, [appId]: next } })
  }
  const resetShots = () => {
    if (!appId) return
    const rest = { ...mk.shots }
    delete rest[appId]
    updateMk({ shots: rest })
  }
  // The cards' URLs name only picked screenshots: left out, the server uses the defaults itself, so
  // a card's URL doesn't change (and load twice) when the screenshot list arrives.
  const settledShots = useSettled(pickedShots.length ? shownShots.join(',') : '', 400)
  // Text and colour settle before the cards re-render (no render per keystroke).
  const mkForCards = { ...mk, accent: settledAccent, copy: appId ? { ...mk.copy, [appId]: settledCopy } : mk.copy }
  const toolbarShots = settledShots ? settledShots.split(',') : []
  // Promo cards wait for the app's version (with its screenshots, usually sent with the page), so
  // each card is asked for once, by the URL the browser can keep.
  const promoCards: Card[] = appId && appName && screens
    ? (Object.keys(PROMO_TEMPLATES) as PromoTemplateId[]).map((t) => {
        const r = resolvePromo(mkForCards, appId, t, toolbarShots)
        return {
          key: `p:${t}`,
          kind: 'promo',
          name: PROMO_TEMPLATES[t],
          title: `${appName} · ${PROMO_TEMPLATES[t]}`,
          url: promoUrl(appId, t, r, screens.version),
          file: `${slug(appName)}-${t}-${r.style}-${SIZE[r.format]}.png`,
          aspect: ASPECT[r.format],
          icon: PROMO_ICONS[t],
          promo: t,
          resolved: r,
          edited: hasOwnSettings(mk, appId, t),
          animated: ANIMATED_TEMPLATES.includes(t),
        }
      })
    : []

  // --- What the grid shows -----------------------------------------------------------------
  const filter = mk.filter
  const shownPromos = filter === 'stats' ? [] : filter === 'animated' ? promoCards.filter((c) => c.animated) : promoCards
  const shownStats = filter === 'all' || filter === 'stats' ? statsCards : []
  const cards = [...shownPromos, ...shownStats]
  const everyCard = [...promoCards, ...statsCards]
  // Looked up live, so an open card's preview and settings follow what's changed.
  const selected = everyCard.find((c) => c.key === selectedKey) ?? null
  const dialog = everyCard.find((c) => c.key === dialogKey) ?? null
  const preview = previewParam(mk.cardSize)
  const small = mk.cardSize === 's'
  const waiting = !!appId && !screens && filter !== 'stats'
  const promosForOneApp = !appId && (filter === 'promo' || filter === 'animated')

  // Wide: a card's settings go in the side panel. Narrow (or with the panel folded): a popup.
  const choose = (c: Card) => (showPanel ? setSelectedKey(c.key === selectedKey ? null : c.key) : setDialogKey(c.key))
  // Stats cards come in 4:5 and 9:16; the size picker sets theirs too when it can.
  const setFormat = (f: PromoFormatId) => {
    updateMk({ format: f })
    if (f === '4x5' || f === '9x16') updateShare({ format: f })
  }

  // Full size: straight from the server's cache if the card was opened, else drawn now (the grid's
  // previews are smaller).
  const download = async (card: Card) => {
    if (!secure) {
      // No download possible here: open the full-size PNG so it can be saved from the tab.
      window.open(card.url, '_blank', 'noopener')
      return
    }
    const res = await fetch(card.url)
    if (!res.ok) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(await res.blob())
    a.download = card.file
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // Every card's PNG is fetched at once (the server draws a few at a time), then saved in order.
  const downloadAll = async (list: Card[]) => {
    const files = list.map((c) => fetch(c.url).then((r) => (r.ok ? r.blob() : null)).catch(() => null))
    for (let i = 0; i < list.length; i++) {
      const blob = await files[i]
      if (!blob) continue
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = list[i].file
      a.click()
      URL.revokeObjectURL(a.href)
    }
  }

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try {
      await fn()
    } finally {
      setBusy(null)
    }
  }

  const allCards = (
    <AllCardsPanel
      mk={mk}
      updateMk={updateMk}
      share={share}
      updateShare={updateShare}
      months={months}
      appName={appName}
      copy={copy}
      setCopy={setCopy}
      iconAccent={iconAccent}
      shownAccent={shownAccent}
      screens={screens}
      shownShots={shownShots}
      pickedShots={pickedShots.length > 0}
      onToggleShot={toggleShot}
      onResetShots={resetShots}
    />
  )

  // One card's settings, in the side panel or the popup.
  const statsPanel = (c: Card) => ({
    template: c.stats!,
    share,
    updateShare,
    months,
    onAnother: c.stats === 'review' ? () => setPicks((p) => ({ ...p, [statsTarget]: (p[statsTarget] ?? 0) + 1 })) : undefined,
    busy: busy === c.key,
    onDownload: () => run(c.key, () => download(c)),
  })
  const promoPanel = (c: Card) => ({
    template: c.promo!,
    appId: appId!,
    mk,
    updateMk,
    info: screens,
    toolbarShots: shownShots,
    resolved: c.resolved!,
    url: c.url,
    busy: busy === c.key,
    onDownload: () => run(c.key, () => download(c)),
  })

  const grid = (list: Card[], format: PromoFormatId) => (
    <div className="grid gap-5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${MIN_WIDTH[shapeOf(format)][mk.cardSize]}px, 100%), 1fr))` }}>
      {list.map((c) => {
        const Icon = c.icon
        return (
          <figure key={c.key} className="min-w-0 space-y-2">
            <Preview
              src={`${c.url}&preview=${preview}`}
              full={c.url}
              alt={c.title}
              aspect={c.aspect}
              selected={showPanel && c.key === selectedKey}
              onSelect={() => choose(c)}
              onEnlarge={() => setDialogKey(c.key)}
            />
            <figcaption className="flex items-center gap-1.5">
              <button onClick={() => choose(c)} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{c.name}</span>
                {c.animated && (
                  <span title="Also comes animated (MP4)" className="shrink-0 text-muted-foreground"><Clapperboard className="h-3.5 w-3.5" /></span>
                )}
                {c.edited && (small
                  ? <span title="Has its own settings" className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  : <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px]">Own settings</Badge>)}
              </button>
              <Button variant="ghost" size="sm" className={cn('h-7 shrink-0 gap-1 text-xs', small ? 'w-7 px-0' : 'px-2')} disabled={!!busy} onClick={() => run(c.key, () => download(c))} title="Download the full-size PNG" aria-label={`Download ${c.title} PNG`}>
                {busy === c.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {!small && 'PNG'}
              </Button>
            </figcaption>
          </figure>
        )
      })}
    </div>
  )

  const heading = (title: string, n: number, note?: string) => (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <h2 className="text-sm font-semibold">{title}</h2>
      <span className="text-xs tabular-nums text-muted-foreground">{n}</span>
      {note && <span className="text-xs text-muted-foreground">· {note}</span>}
    </div>
  )

  const appSelector = (variant: 'side' | 'inline') => (
    <AppSelector variant={variant} apps={apps} selectedAppId={appId} onSelect={(id) => updateMk({ app: id ?? 'all' })} onToggleVisibility={toggleApp} />
  )

  return (
    <AppFrame
      active="marketing"
      title={appName ? `Marketing · ${appName}` : 'Marketing · All Apps'}
      description={appName ? 'Promo and stats cards for this app' : 'Stats cards for all your apps together. Pick an app for its promos.'}
      sidebar={appSelector('side')}
      actions={
        <Button size="sm" onClick={() => run('all-cards', () => downloadAll(cards))} disabled={!!busy || !secure || !cards.length} title={secure ? 'Every card shown' : 'Needs https://'} className="gap-1.5">
          {busy === 'all-cards' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">Download all</span>
        </Button>
      }
      toolbar={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <Segmented
            value={filter}
            onChange={(f: MarketingFilterId) => updateMk({ filter: f })}
            options={(Object.keys(MARKETING_FILTERS) as MarketingFilterId[]).map((f) => ({ value: f, label: MARKETING_FILTERS[f] }))}
          />
          <Segmented
            value={mk.format}
            onChange={setFormat}
            options={(Object.keys(PROMO_FORMATS) as PromoFormatId[]).map((f) => ({ value: f, label: <SizeLabel text={PROMO_FORMATS[f]} /> }))}
          />
          <div className="ml-auto flex items-center gap-2">
            <Segmented
              value={mk.cardSize}
              onChange={(cardSize: CardSizeId) => updateMk({ cardSize })}
              options={(Object.keys(CARD_SIZES) as CardSizeId[]).map((sz) => ({ value: sz, label: CARD_SIZES[sz] }))}
            />
            <Button
              variant={wide && panelOpen ? 'secondary' : 'outline'}
              size="sm"
              className="h-7 gap-1.5 px-2.5 text-xs"
              aria-expanded={wide ? panelOpen : allOpen}
              onClick={() => (wide ? updateMk({ optionsOpen: !panelOpen }) : setAllOpen(true))}
              title={wide ? (panelOpen ? 'Fold the settings away to see more of the cards' : 'Show the settings beside the cards') : 'Settings for all cards'}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Customize
            </Button>
          </div>
        </div>
      }
    >
      <div className="mb-6 md:hidden">{appSelector('inline')}</div>
      {!secure && (
        <div className="mb-6 flex gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <div className="font-medium">Downloads need https://</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Your browser blocks downloads on http:// pages. Open OpenConnect at its Tailscale address
              (https://openconnect.&lt;your-tailnet&gt;.ts.net) to download. Until then, PNG opens the full-size card
              in a new tab: right-click it and choose Save image as.
            </div>
          </div>
        </div>
      )}

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1 space-y-8">
          {promosForOneApp && (
            <div className="rounded-lg border border-border">
              <EmptyState>Promo cards are made for one app. Pick an app to see them.</EmptyState>
            </div>
          )}
          {(shownPromos.length > 0 || waiting) && (
            <section>
              {heading(filter === 'animated' ? 'Animated promos' : 'Promos', shownPromos.length, filter === 'animated' ? 'select one, then Download MP4' : `from ${appName}'s App Store listing`)}
              {waiting ? (
                <div className="grid gap-5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${MIN_WIDTH[shapeOf(mk.format)][mk.cardSize]}px, 100%), 1fr))` }}>
                  {[0, 1, 2].map((i) => <Skeleton key={i} className={cn('w-full rounded-lg', ASPECT[mk.format])} />)}
                </div>
              ) : (
                grid(shownPromos, mk.format)
              )}
            </section>
          )}
          {shownStats.length > 0 && (
            <section>
              {heading('Stats', shownStats.length, (mk.format === '1x1' || mk.format === '16x9') && filter !== 'stats' ? `stats cards come in 4:5 and 9:16, so these are ${share.format.replace('x', ':')}` : `${statsLabel}'s numbers`)}
              {grid(shownStats, share.format)}
            </section>
          )}
        </main>

        {showPanel && (
          <aside className="sticky top-20 flex max-h-[calc(100svh-6rem)] w-[360px] shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center gap-1 border-b border-border p-1.5">
              <button
                onClick={() => setSelectedKey(null)}
                className={cn('rounded-md px-2.5 py-1 text-xs font-medium transition-colors', !selected ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground')}
              >
                All cards
              </button>
              {selected ? (
                <span className="flex min-w-0 items-center gap-1 rounded-md bg-accent py-1 pl-2.5 pr-1 text-xs font-medium">
                  <span className="truncate">{selected.name}</span>
                  <button onClick={() => setSelectedKey(null)} className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="Back to all cards">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ) : (
                <span className="truncate px-2 text-[11px] text-muted-foreground">Select a card for its own settings</span>
              )}
            </div>
            {selected?.kind === 'promo' && appId ? (
              <PromoCardPanel key={`${appId}-${selected.promo}`} {...promoPanel(selected)} />
            ) : selected?.kind === 'stats' ? (
              <StatsCardPanel {...statsPanel(selected)} />
            ) : (
              allCards
            )}
          </aside>
        )}
      </div>

      {/* w-max: centred with left: 50%, an auto width would stop at half the window. */}
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialogKey(null)}>
        <DialogContent className="w-max max-w-[95vw] gap-0 overflow-hidden p-0 sm:max-w-[95vw]">
          <DialogTitle className="sr-only">{dialog?.title}</DialogTitle>
          {dialog?.kind === 'promo' && appId ? (
            <PromoCardEditor key={`${appId}-${dialog.promo}`} {...promoPanel(dialog)} placeholder={`${dialog.url}&preview=${preview}`} aspect={dialog.aspect} />
          ) : dialog?.kind === 'stats' ? (
            <StatsCardEditor key={dialog.key} {...statsPanel(dialog)} url={dialog.url} placeholder={`${dialog.url}&preview=${preview}`} alt={dialog.title} aspect={dialog.aspect} />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Narrow screens: the settings for all cards. */}
      <Dialog open={allOpen && !wide} onOpenChange={setAllOpen}>
        <DialogContent className="flex max-h-[85vh] w-[min(95vw,420px)] flex-col gap-0 overflow-hidden p-0">
          <DialogTitle className="border-b border-border px-4 py-3 text-sm font-semibold">All cards</DialogTitle>
          {allCards}
        </DialogContent>
      </Dialog>
    </AppFrame>
  )
}
