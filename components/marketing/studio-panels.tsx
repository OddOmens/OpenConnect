'use client'

// The Marketing page's settings, as columns for the side panel beside the cards (and the popups
// on narrower screens): the settings every card shares, and one stats card's.

import { useState } from 'react'
import Link from 'next/link'
import { Download, Loader2, RefreshCw, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Segmented, Toggle } from '@/components/dashboard/section'
import { inputCls, selectSmCls, textareaCls } from '@/components/ui/field'
import {
  AUTO_ACCENT, PROMO_ACCENTS, PROMO_FRAMES, PROMO_NUMBERS, PROMO_STYLES, PROMO_TYPES, RATING_PANELS, SHARE_HEROES, SHARE_STATS, SHARE_TEMPLATES, STATS_MILESTONES, STATS_TILES,
  monthRangeLabel, type PromoNumberId, type PromoStyleId, type PromoTypeId, type RatingPanelId, type ShareHeroId, type ShareStatId, type ShareTemplateId, type StatsMilestoneId,
  type StatsTileId, type UiPrefs,
} from '@/lib/prefs'
import { cn } from '@/lib/utils'
import { Row, Section } from './promo-card-editor'
import { ScreenThumb, type PromoScreens } from './screen-thumb'

type Share = UiPrefs['share']
type Marketing = UiPrefs['marketing']
type Copy = Marketing['copy'][string]

export const RANGES = {
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  '365d': 'Last 12 months',
  ytd: 'Year to date',
  all: 'All time',
} as const

/** The stats templates whose figures are for a date range. */
export const USES_RANGE: ShareTemplateId[] = ['overview', 'reach', 'map']

export const TEMPLATE_NOTES: Record<ShareTemplateId, string> = {
  overview: 'The headline figures for the date range, with the top markets or apps.',
  reach: 'How many of the 175 App Store storefronts the app has been downloaded in, all time. The range decides what counts as newly reached.',
  map: 'Where first-time downloads came from in the chosen range, with the top markets.',
  rating: 'The App Store rating with its stars, and under it the breakdown of written reviews or the storefronts with the most ratings.',
  review: 'One of the best recent 5★ written reviews as a quote.',
  milestone: 'A milestone, big, with up to three tiles under it.',
}

// What each style looks like, for its picker button.
export const STYLE_SWATCH: Record<PromoStyleId, (accent: string) => string> = {
  aura: (a) => `radial-gradient(circle at 20% 15%, ${a}88, transparent 60%), radial-gradient(circle at 60% 100%, ${a}, #f6f5f4 75%)`,
  ink: (a) => `radial-gradient(circle at 50% 110%, ${a}, #07070a 70%)`,
  studio: () => '#09090b',
  light: (a) => `linear-gradient(180deg, #ffffff, ${a}22)`,
  gradient: (a) => `linear-gradient(155deg, #000000aa, ${a})`,
  bold: (a) => a,
  glow: (a) => `radial-gradient(circle at 50% 0%, ${a}, #050507 75%)`,
}

const hint = 'text-[11px] text-muted-foreground'

function RangeSelect({ value, months, onChange }: { value: Share['range']; months: string[]; onChange: (r: Share['range']) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Share['range'])} className={selectSmCls} aria-label="Date range">
      {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => <option key={r} value={r}>{RANGES[r]}</option>)}
      {months.length > 0 && (
        <optgroup label="Month">
          {months.map((m) => <option key={m} value={`m:${m}`}>{monthRangeLabel(m)}</option>)}
        </optgroup>
      )}
    </select>
  )
}

/** Toggles that keep the order they were turned on in, numbered. */
function OrderedToggles<T extends string>({ all, picked, onToggle }: { all: Record<T, string>; picked: T[]; onToggle: (id: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {(Object.keys(all) as T[]).map((id) => {
        const position = picked.indexOf(id)
        return (
          <Toggle key={id} active={position >= 0} onClick={() => onToggle(id)}>
            {position >= 0 && <span className="tabular-nums text-muted-foreground">{position + 1}</span>}
            {all[id]}
          </Toggle>
        )
      })}
    </div>
  )
}

export interface AllCardsProps {
  mk: Marketing
  updateMk: (patch: Partial<Marketing>) => void
  share: Share
  updateShare: (patch: Partial<Share>) => void
  months: string[]
  appName: string | null // null: All Apps (no promo cards)
  copy: Copy
  setCopy: (patch: Copy) => void
  iconAccent: string
  shownAccent: string
  screens: PromoScreens | null
  shownShots: string[]
  pickedShots: boolean
  onToggleShot: (id: string) => void
  onResetShots: () => void
}

/** The settings every card shares: the promo look, text and screenshots, and the stats cards' look. */
export function AllCardsPanel(p: AllCardsProps) {
  const { mk, updateMk, share, updateShare } = p
  const group = (source: 'studio' | 'store') => p.screens?.screens.filter((x) => x.source === source) ?? []
  const thumbs = (list: PromoScreens['screens']) => (
    <div className="flex flex-wrap gap-2.5 pt-1">
      {list.map((x) => <ScreenThumb key={x.id} shot={x} order={p.shownShots.indexOf(x.id) + 1} frame={mk.frameColor} onClick={() => p.onToggleShot(x.id)} />)}
    </div>
  )
  const swatch = (on: boolean) => cn('h-6 w-6 rounded-full border-2 transition-transform', on ? 'scale-110 border-foreground' : 'border-transparent hover:scale-110')
  const copySet = Object.values(p.copy).some(Boolean)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {p.appName == null ? (
        <p className="border-b border-border px-4 py-4 text-xs text-muted-foreground">Promo cards are made for one app. Pick an app to see them and their settings.</p>
      ) : (
        <>
          <Section title="Promo look">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PROMO_STYLES) as PromoStyleId[]).map((s) => (
                <button
                  key={s}
                  onClick={() => updateMk({ style: s })}
                  aria-pressed={mk.style === s}
                  className={cn(
                    'flex items-center gap-2 rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                    mk.style === s ? 'border-foreground/40 bg-accent text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span className="h-4 w-4 rounded border border-border" style={{ background: STYLE_SWATCH[s](p.shownAccent) }} />
                  {PROMO_STYLES[s]}
                </button>
              ))}
            </div>
            <Row label="Accent">
              <button
                onClick={() => updateMk({ accent: AUTO_ACCENT })}
                title="Match the app icon"
                aria-label="Accent: match the app icon"
                aria-pressed={mk.accent === AUTO_ACCENT}
                className={cn(
                  'flex h-6 items-center gap-1.5 rounded-full border px-1 pr-2 text-[11px] font-medium transition-colors',
                  mk.accent === AUTO_ACCENT ? 'border-foreground text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
                )}
              >
                <span className="h-4 w-4 rounded-full" style={{ background: p.iconAccent }} />
                Icon
              </button>
              {PROMO_ACCENTS.map((c) => <button key={c} onClick={() => updateMk({ accent: c })} aria-label={`Accent ${c}`} className={swatch(mk.accent === c)} style={{ background: c }} />)}
              <label className="relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border border-border" title="Custom color" style={{ background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)' }}>
                <input type="color" value={p.shownAccent} onChange={(e) => updateMk({ accent: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Custom accent color" />
              </label>
            </Row>
            <Row label="Type">
              <Segmented value={mk.type} options={(Object.keys(PROMO_TYPES) as PromoTypeId[]).map((t) => ({ value: t, label: PROMO_TYPES[t] }))} onChange={(t) => updateMk({ type: t as PromoTypeId })} />
            </Row>
            <Row label="iPhone">
              {(Object.keys(PROMO_FRAMES) as (keyof typeof PROMO_FRAMES)[]).map((c) => (
                <button
                  key={c}
                  onClick={() => updateMk({ frameColor: c })}
                  title={PROMO_FRAMES[c]}
                  aria-label={`${PROMO_FRAMES[c]} iPhone`}
                  className={swatch(mk.frameColor === c)}
                  style={{ background: `linear-gradient(135deg, ${c}, ${c}cc)` }}
                />
              ))}
            </Row>
            <div className="space-y-1.5">
              <span className="text-xs text-muted-foreground">Show</span>
              <div className="flex flex-wrap gap-1.5">
                <Toggle active={mk.showBadge} onClick={() => updateMk({ showBadge: !mk.showBadge })}>App Store button</Toggle>
                <Toggle active={mk.showRating} onClick={() => updateMk({ showRating: !mk.showRating })}>Rating</Toggle>
                {(Object.keys(PROMO_NUMBERS) as PromoNumberId[]).map((n) => (
                  <Toggle key={n} active={mk.numbers.includes(n)} onClick={() => updateMk({ numbers: mk.numbers.includes(n) ? mk.numbers.filter((x) => x !== n) : [...mk.numbers, n] })}>
                    {PROMO_NUMBERS[n]}
                  </Toggle>
                ))}
              </div>
            </div>
          </Section>

          <Section
            title="Promo text"
            aside={copySet && (
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => p.setCopy({ headline: '', tagline: '', cta: '', notes: '' })}>
                <RotateCcw className="h-3 w-3" /> Reset
              </Button>
            )}
          >
            <p className={hint}>For every {p.appName} promo. Empty uses each template&apos;s own; a card&apos;s own text (select it) wins.</p>
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">Headline</span>
              <input value={p.copy.headline ?? ''} onChange={(e) => p.setCopy({ headline: e.target.value })} placeholder="Each template's own" maxLength={120} className={inputCls} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">Tagline</span>
              <textarea value={p.copy.tagline ?? ''} onChange={(e) => p.setCopy({ tagline: e.target.value })} placeholder="First sentence of the App Store description" maxLength={240} rows={2} className={cn(textareaCls, 'resize-y')} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">Button text</span>
              <input value={p.copy.cta ?? ''} onChange={(e) => p.setCopy({ cta: e.target.value })} placeholder="Download on the App Store" maxLength={40} className={inputCls} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">What&apos;s New: release notes</span>
              <textarea
                value={p.copy.notes ?? ''}
                onChange={(e) => p.setCopy({ notes: e.target.value })}
                placeholder="Empty uses the release notes of the current App Store version. One point per line."
                maxLength={1200}
                rows={3}
                className={cn(textareaCls, 'resize-y')}
              />
            </label>
          </Section>

          <Section
            title="Screenshots"
            aside={p.pickedShots && <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={p.onResetShots}>Reset</Button>}
          >
            <p className={hint}>{!p.screens ? 'Loading…' : p.shownShots.length ? `The cards use ${p.shownShots.length}, in this order. Click to add or remove.` : 'Pick the screens the cards should show.'}</p>
            {p.screens && (
              <>
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Studio{p.screens.studio ? ` · ${p.screens.studio.name}` : ''}
                    {p.screens.studio && <Link href={`/studio?app=${p.screens.studio.id}`} className="ml-2 underline-offset-2 hover:underline">Edit in Studio</Link>}
                  </div>
                  {group('studio').length ? thumbs(group('studio')) : (
                    <p className="py-1 text-[11px] text-muted-foreground">
                      {p.screens.studio ? 'This studio project has no iPhone screenshots yet.' : <>No studio project for this app. <Link href="/studio" className="underline-offset-2 hover:underline">Make one in Studio</Link> to use its screens.</>}
                    </p>
                  )}
                </div>
                {group('store').length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-muted-foreground">App Store <span className="font-normal">· often already designed, so they can look framed twice</span></div>
                    {thumbs(group('store'))}
                  </div>
                )}
              </>
            )}
          </Section>
        </>
      )}

      <Section title="Stats cards">
        <Row label="Theme">
          <Segmented value={share.theme} onChange={(t: Share['theme']) => updateShare({ theme: t })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
        </Row>
        <Row label="Date range">
          <RangeSelect value={share.range} months={p.months} onChange={(range) => updateShare({ range })} />
        </Row>
        <p className={hint}>The range is for Overview, Global Reach and World Map. Select a stats card for its own settings; they&apos;re the same for every app.</p>
      </Section>
    </div>
  )
}

export interface StatsPanelProps {
  template: ShareTemplateId
  share: Share
  updateShare: (patch: Partial<Share>) => void
  months: string[]
  onAnother?: () => void // Review: show the next review
  busy: boolean
  onDownload: () => void
}

/** One stats design's settings (the same for every app's card), and its download. */
export function StatsCardPanel({ template, share, updateShare, months, onAnother, busy, onDownload }: StatsPanelProps) {
  const setMilestone = (patch: Partial<Share['milestone']>) => updateShare({ milestone: { ...share.milestone, ...patch } })
  const toggleTile = (id: StatsTileId) => {
    const t = share.milestone.tiles
    setMilestone({ tiles: t.includes(id) ? t.filter((x) => x !== id) : [...t, id].slice(-3) })
  }
  const toggleStat = (id: ShareStatId) => updateShare({ stats: share.stats.includes(id) ? share.stats.filter((s) => s !== id) : [...share.stats, id] })

  return (
    <>
      <div className="border-b border-border px-4 py-3">
        <div className="text-sm font-semibold">{SHARE_TEMPLATES[template]}</div>
        <div className="text-xs text-muted-foreground">Stats card · these settings are the same for every app</div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title="Card">
          <p className={hint}>{TEMPLATE_NOTES[template]}</p>
          <Row label="Theme">
            <Segmented value={share.theme} onChange={(t: Share['theme']) => updateShare({ theme: t })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} />
          </Row>
          {USES_RANGE.includes(template) && (
            <Row label="Date range">
              <RangeSelect value={share.range} months={months} onChange={(range) => updateShare({ range })} />
            </Row>
          )}

          {template === 'overview' && (
            <>
              <Row label="Big number">
                <select value={share.hero} onChange={(e) => updateShare({ hero: e.target.value as ShareHeroId })} className={selectSmCls} aria-label="Big number">
                  {(Object.keys(SHARE_HEROES) as ShareHeroId[]).map((h) => <option key={h} value={h}>{SHARE_HEROES[h]}</option>)}
                </select>
              </Row>
              <div className="space-y-1.5">
                <span className="text-xs text-muted-foreground">Tiles</span>
                <OrderedToggles all={SHARE_STATS} picked={share.stats} onToggle={toggleStat} />
                <p className={hint}>In the order you turn them on. 4:5 shows up to 4, 9:16 up to 6.</p>
              </div>
              <Row label="Top Markets / Top Apps">
                <Toggle active={share.showList} onClick={() => updateShare({ showList: !share.showList })}>{share.showList ? 'Shown' : 'Hidden'}</Toggle>
              </Row>
            </>
          )}

          {template === 'milestone' && (
            <>
              <Row label="Celebrate">
                <select value={share.milestone.celebrate} onChange={(e) => setMilestone({ celebrate: e.target.value as StatsMilestoneId })} className={selectSmCls} aria-label="Milestone">
                  {(Object.keys(STATS_MILESTONES) as StatsMilestoneId[]).map((m) => <option key={m} value={m}>{STATS_MILESTONES[m]}</option>)}
                </select>
              </Row>
              <div className="space-y-1.5">
                <span className="text-xs text-muted-foreground">Tiles</span>
                <OrderedToggles all={STATS_TILES} picked={share.milestone.tiles} onToggle={toggleTile} />
                <p className={hint}>Up to 3, in the order you turn them on. A card falls back to first-time downloads when its app has no such milestone yet.</p>
              </div>
              <label className="block space-y-1">
                <span className="text-xs text-muted-foreground">Small line on top</span>
                <input value={share.milestone.eyebrow} onChange={(e) => setMilestone({ eyebrow: e.target.value })} placeholder="MILESTONE" maxLength={40} className={inputCls} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-muted-foreground">Under the number</span>
                <input value={share.milestone.label} onChange={(e) => setMilestone({ label: e.target.value })} placeholder="What it counts (e.g. first-time downloads)" maxLength={60} className={inputCls} />
              </label>
            </>
          )}

          {template === 'rating' && (
            <>
              <Row label="Under the rating">
                <select value={share.ratingPanel} onChange={(e) => updateShare({ ratingPanel: e.target.value as RatingPanelId })} className={selectSmCls} aria-label="Under the rating">
                  {(Object.keys(RATING_PANELS) as RatingPanelId[]).map((id) => <option key={id} value={id}>{RATING_PANELS[id]}</option>)}
                </select>
              </Row>
              <Row label="Storefront count">
                <Toggle active={share.ratingStorefronts} onClick={() => updateShare({ ratingStorefronts: !share.ratingStorefronts })}>{share.ratingStorefronts ? 'Shown' : 'Hidden'}</Toggle>
              </Row>
            </>
          )}

          {template === 'review' && (
            <>
              <Row label="Reviewer's country">
                <Toggle active={share.reviewCountry} onClick={() => updateShare({ reviewCountry: !share.reviewCountry })}>{share.reviewCountry ? 'Shown' : 'Hidden'}</Toggle>
              </Row>
              {onAnother && (
                <Button variant="outline" size="sm" className="gap-1.5" onClick={onAnother}>
                  <RefreshCw className="h-3.5 w-3.5" /> Another review
                </Button>
              )}
            </>
          )}
        </Section>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
        <Button size="sm" className="gap-1.5" disabled={busy} onClick={onDownload}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          Download PNG
        </Button>
      </div>
    </>
  )
}

/** A stats card's popup: the full-size card and, beside it, its settings. */
export function StatsCardEditor({ url, placeholder, alt, aspect, ...panel }: StatsPanelProps & { url: string; placeholder: string; alt: string; aspect: string }) {
  const [shown, setShown] = useState(placeholder)
  return (
    <div className="flex max-h-[90vh] w-[min(95vw,1100px)] flex-col overflow-hidden md:flex-row">
      <div className="flex min-h-0 flex-1 items-center justify-center bg-muted/30 p-4">
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown} alt={alt} className={cn('max-h-[50vh] w-auto max-w-full rounded-md shadow-xs md:max-h-[84vh]', aspect)} />
          {shown !== url && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="hidden" onLoad={() => setShown(url)} onError={() => setShown(url)} />
              <span className="absolute right-2 top-2 rounded-md bg-background/80 p-1.5">
                <Loader2 className="h-4 w-4 animate-spin" />
              </span>
            </>
          )}
        </div>
      </div>
      <aside className="flex w-full shrink-0 flex-col border-t border-border md:w-[340px] md:border-l md:border-t-0">
        <StatsCardPanel {...panel} />
      </aside>
    </div>
  )
}
