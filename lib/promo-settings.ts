// A promo card's settings: its own (from its popup) over the toolbar's, which apply to every card.
// Shared by the Marketing page; the render route reads the same names from the card's URL.

import type { BadgeId, MilestoneId } from './milestones'
import { PROMO_NUMBERS, type CardSizeId, type PromoCardSettings, type PromoNumberId, type ReviewCount, type PromoTemplateId, type UiPrefs } from './prefs'

type Marketing = UiPrefs['marketing']

/** What each template actually uses, so its popup only offers those. */
// `quotes`: picks up to three of the short 5★ reviews (Reviews); `review`: picks any one review (Review Highlight).
// `numbers`: shows downloads / countries / price (chips, laurels, the App Store strip, the big figure).
export type PromoTextKey = 'headline' | 'tagline' | 'eyebrow' | 'figure' | 'figureLabel' | 'cta' | 'notes'
type Uses = { text: PromoTextKey[]; shots: number; quotes: boolean; review: boolean; rating: boolean; numbers: boolean }
const u = (text: PromoTextKey[], shots: number, more: Partial<Omit<Uses, 'text' | 'shots'>> = {}): Uses =>
  ({ text, shots, quotes: false, review: false, rating: false, numbers: false, ...more })
export const PROMO_USES: Record<PromoTemplateId, Uses> = {
  launch: u(['headline', 'tagline', 'eyebrow', 'cta'], 3, { rating: true, numbers: true }),
  hook: u(['headline', 'tagline', 'cta'], 2, { rating: true, numbers: true }),
  spotlight: u(['headline', 'tagline', 'cta'], 1),
  cascade: u(['headline', 'tagline', 'cta'], 3, { rating: true, numbers: true }),
  number: u(['figure', 'headline', 'cta'], 2, { numbers: true }),
  quote: u(['headline', 'cta'], 2, { review: true }),
  update: u(['eyebrow', 'headline', 'notes', 'cta'], 1),
  screens: u(['headline', 'tagline', 'cta'], 4),
  loved: u(['headline', 'cta'], 0),
  reviews: u(['headline', 'cta'], 0, { quotes: true, rating: true, numbers: true }),
  highlight: u(['headline', 'cta'], 0, { review: true, numbers: true }),
  download: u(['headline', 'tagline', 'cta'], 0, { rating: true, numbers: true }),
  feature: u(['headline', 'tagline', 'notes', 'cta'], 1),
  store: u(['headline', 'tagline', 'cta'], 3, { rating: true, numbers: true }),
  rated: u(['figure', 'figureLabel', 'headline', 'tagline', 'cta'], 0, { numbers: true }),
  milestone: u(['eyebrow', 'figure', 'figureLabel', 'headline', 'tagline', 'cta'], 0, { numbers: true }),
  bleed: u(['headline', 'tagline', 'cta'], 1),
  steps: u(['headline', 'notes', 'cta'], 3),
  versus: u(['headline', 'eyebrow', 'notes', 'cta'], 0),
  notify: u(['headline', 'tagline', 'notes', 'cta'], 0),
  wall: u(['headline', 'tagline', 'cta'], 6),
  offer: u(['eyebrow', 'figure', 'figureLabel', 'headline', 'tagline', 'cta'], 2),
}

/** Templates whose notes are their own list (features, steps, rows, notifications), not the toolbar's release notes. */
export const OWN_NOTES: PromoTemplateId[] = ['feature', 'steps', 'versus', 'notify']

export interface ResolvedPromo {
  style: NonNullable<PromoCardSettings['style']>
  accent: string
  type: NonNullable<PromoCardSettings['type']>
  format: NonNullable<PromoCardSettings['format']>
  frameColor: string
  showBadge: boolean
  showRating: boolean
  numbers: PromoNumberId[]
  headline?: string
  tagline?: string
  cta?: string
  notes?: string
  eyebrow?: string
  figure?: string
  figureLabel?: string
  milestone?: MilestoneId
  badges?: BadgeId[]
  shots: string[]
  quotes?: number[]
  reviewCount: ReviewCount
  review?: string
}

const set = <T,>(v: T | undefined | null) => (v === undefined || v === null || (v as unknown) === '' ? undefined : v)

/**
 * The settings a card renders with: its own, else the toolbar's. `toolbarShots` are the screenshots
 * picked for all cards (or the app's defaults).
 */
export function resolvePromo(mk: Marketing, appId: string, t: PromoTemplateId, toolbarShots: string[]): ResolvedPromo {
  const own = mk.cards[appId]?.[t] ?? {}
  const all = mk.copy[appId] ?? {}
  return {
    style: set(own.style) ?? mk.style,
    accent: set(own.accent) ?? mk.accent,
    type: set(own.type) ?? mk.type,
    format: set(own.format) ?? mk.format,
    frameColor: set(own.frameColor) ?? mk.frameColor,
    showBadge: own.showBadge ?? mk.showBadge,
    showRating: own.showRating ?? mk.showRating,
    // Each number this card turned on or off, else the toolbar's.
    numbers: (Object.keys(PROMO_NUMBERS) as PromoNumberId[]).filter((n) => own.numbers?.[n] ?? mk.numbers.includes(n)),
    headline: set(own.headline) ?? set(all.headline),
    tagline: set(own.tagline) ?? set(all.tagline),
    cta: set(own.cta) ?? set(all.cta),
    // The toolbar's notes are release notes (What's New); Features', How It Works', Versus' and
    // Notifications' lists are their own.
    notes: t === 'update' ? set(own.notes) ?? set(all.notes) : OWN_NOTES.includes(t) ? set(own.notes) : undefined,
    eyebrow: set(own.eyebrow),
    figure: set(own.figure),
    figureLabel: set(own.figureLabel),
    milestone: t === 'milestone' || t === 'number' || t === 'rated' ? set(own.milestone) : undefined,
    badges: own.badges?.length ? own.badges : undefined,
    shots: own.shots?.length ? own.shots : toolbarShots,
    quotes: t === 'reviews' && own.quotes?.length ? own.quotes : undefined,
    reviewCount: own.reviewCount ?? 3,
    review: t === 'highlight' || t === 'quote' ? set(own.review) : undefined,
  }
}

/** The promo templates that also come as an animated MP4 (/api/marketing/video). */
export const ANIMATED_TEMPLATES: PromoTemplateId[] = ['hook', 'launch', 'spotlight', 'cascade', 'number', 'quote', 'bleed', 'steps', 'notify', 'wall', 'offer']

/** The animated card's URL: the still card's, on the video route. */
export const videoUrl = (cardUrl: string) => cardUrl.replace('/api/marketing?', '/api/marketing/video?').replace(/&preview=[^&]*/, '')

/** True when the card has any setting of its own. */
export function hasOwnSettings(mk: Marketing, appId: string, t: PromoTemplateId) {
  return Object.values(mk.cards[appId]?.[t] ?? {}).some(
    (v) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length) && !(v && typeof v === 'object' && !Object.keys(v).length),
  )
}

/** The `preview` parameter for the grid's images at a card size (S draws them smaller still). */
export const previewParam = (size: CardSizeId) => (size === 's' ? 's' : '1')

/** A stats card's image URL. `v` (the data's version) lets the browser keep it. */
export function statsUrl(appId: string, share: UiPrefs['share'], pick: number, v?: string) {
  const q = new URLSearchParams({
    app: appId,
    t: share.template,
    range: share.range,
    format: share.format,
    theme: share.theme,
    hero: share.hero,
    stats: share.stats.join(','),
    list: share.showList ? '1' : '0',
    pick: String(pick),
    kind: 'stats', // Milestone is a promo template too
  })
  // Each template's own settings, only on its cards (so the others keep their cache).
  if (share.template === 'milestone') {
    const m = share.milestone
    q.set('ms', m.celebrate)
    q.set('tiles', m.tiles.join(','))
    if (m.eyebrow) q.set('eb', m.eyebrow)
    if (m.label) q.set('lbl', m.label)
  }
  if (share.template === 'rating') {
    q.set('panel', share.ratingPanel)
    q.set('sf', share.ratingStorefronts ? '1' : '0')
  }
  if (share.template === 'review') q.set('rc', share.reviewCountry ? '1' : '0')
  if (v) q.set('v', v)
  return `/api/marketing?${q}`
}

/** The card's image URL. `v` (the app's promo version) lets the browser keep it. */
export function promoUrl(appId: string, t: PromoTemplateId, r: ResolvedPromo, v?: string) {
  const q = new URLSearchParams({
    app: appId,
    t,
    format: r.format,
    style: r.style,
    accent: r.accent.replace('#', ''),
    type: r.type,
    badge: r.showBadge ? '1' : '0',
    rating: r.showRating ? '1' : '0',
    frame: r.frameColor.replace('#', ''),
    nums: r.numbers.join(','),
  })
  if (r.shots.length) q.set('shots', r.shots.join(','))
  if (r.headline) q.set('h', r.headline)
  if (r.tagline) q.set('sub', r.tagline)
  if (r.cta) q.set('cta', r.cta)
  if (r.notes) q.set('notes', r.notes)
  if (r.eyebrow) q.set('eb', r.eyebrow)
  if (r.figure) q.set('fig', r.figure)
  if (r.figureLabel) q.set('figl', r.figureLabel)
  if (r.milestone && r.milestone !== 'auto') q.set('ms', r.milestone)
  if (r.badges?.length) q.set('bdg', r.badges.join(','))
  if (r.quotes?.length) q.set('quotes', r.quotes.join(','))
  if (t === 'reviews' && r.reviewCount === 1) q.set('n', '1')
  if (r.review) q.set('review', r.review)
  if (v) q.set('v', v)
  return `/api/marketing?${q}`
}
