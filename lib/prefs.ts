// Client-safe types and defaults for dashboard customization and sync options.
import type { BadgeId, MilestoneId } from './milestones'

export const SECTIONS = {
  kpis: 'Key Metrics',
  history: 'History',
  funnel: 'Conversion',
  apps: 'Apps',
  forecast: 'Projections',
  map: 'World Map',
  reach: 'Global Reach',
  breakdowns: 'Breakdowns',
  store: 'Ratings & Rankings',
  territories: 'Territories',
  subscriptions: 'Subscriptions',
  reviews: 'Customer Reviews',
} as const
export type SectionId = keyof typeof SECTIONS

export const KPIS = {
  downloads: 'First-Time Downloads',
  redownloads: 'Redownloads',
  updates: 'Updates',
  iap: 'In-App Purchases',  // units, subscription renewals included
  proceeds: 'Proceeds',
  impressions: 'Impressions',
  pageViews: 'Product Page Views',
  activeSubs: 'Active Subscriptions',
  rating: 'Average Rating',
  ratingCount: 'Ratings',
  countries: 'Storefronts Available',
  reach: 'Countries Reached',
  bestRank: 'Best Chart Rank',
  // Worked out from the numbers above.
  conversion: 'Page Conversion',
  pageViewRate: 'Page View Rate',
  // Apple's own "Conversion Rate" in App Analytics is downloads ÷ impressions.
  impressionConversion: 'Conversion Rate',
  proceedsPerDownload: 'Proceeds per Download',
  purchasesPerDownload: 'Purchases per Download',
  redownloadShare: 'Redownload Share',
  downloadsPerDay: 'Downloads per Day',
  proceedsPerDay: 'Proceeds per Day',
} as const
export type KpiId = keyof typeof KPIS

/** The metrics in groups, for the pickers. */
export const KPI_GROUPS: { label: string; ids: KpiId[] }[] = [
  { label: 'Totals', ids: ['downloads', 'redownloads', 'updates', 'iap', 'proceeds', 'impressions', 'pageViews', 'activeSubs'] },
  { label: 'Rates & averages', ids: ['conversion', 'pageViewRate', 'impressionConversion', 'proceedsPerDownload', 'purchasesPerDownload', 'redownloadShare', 'downloadsPerDay', 'proceedsPerDay'] },
  { label: 'App Store', ids: ['rating', 'ratingCount', 'countries', 'reach', 'bestRank'] },
]

/** How each worked-out metric is calculated, for its tooltip. */
export const KPI_FORMULAS: Partial<Record<KpiId, string>> = {
  proceeds: 'Your net proceeds after Apple’s commission, converted at the latest exchange rates',
  iap: 'In-app purchase units, subscription renewals included',
  conversion: 'First-time downloads ÷ product page views. Downloads straight from search results skip the page, so this can pass 100%.',
  pageViewRate: 'Product page views ÷ impressions',
  impressionConversion: 'First-time downloads ÷ impressions (Apple’s Conversion Rate)',
  proceedsPerDownload: 'All proceeds (renewals from earlier customers too) ÷ first-time downloads',
  purchasesPerDownload: 'In-app purchase units, subscription renewals included ÷ first-time downloads',
  redownloadShare: 'Redownloads ÷ all downloads (first-time and redownloads)',
  downloadsPerDay: 'First-time downloads ÷ days Apple has reported in the range',
  proceedsPerDay: 'Proceeds ÷ days Apple has reported in the range',
}

// Metrics added after a dashboard was set up start hidden, except these.
const NEW_KPIS_SHOWN: KpiId[] = ['conversion', 'proceedsPerDownload']

export const TERRITORY_COLUMNS = {
  first_time: 'First-Time',
  redownloads: 'Redownloads',
  updates: 'Updates',
  iap: 'IAP Units',
  proceeds: 'Proceeds',
  share: '% of Downloads',
} as const
export type TerritoryColumn = keyof typeof TERRITORY_COLUMNS

// The Apps section: every app's numbers side by side (one day, or any range).
export const APP_COLUMNS = {
  first_time: 'First-Time',
  change: 'vs prev.',          // first-time downloads against the previous period
  redownloads: 'Redownloads',
  updates: 'Updates',
  iap: 'IAP Units',
  proceeds: 'Proceeds',
  impressions: 'Impressions',
  page_views: 'Page Views',
  conversion: 'Page Conversion',    // first-time downloads ÷ page views
} as const
export type AppColumn = keyof typeof APP_COLUMNS

export const STORE_COLUMNS = {
  rating: 'Rating',
  rating_count: 'Ratings',
  current_rating: 'Current Version',
  topfree: 'Top Free',
  toppaid: 'Top Paid',
  topgrossing: 'Top Grossing',
} as const
export type StoreColumn = keyof typeof STORE_COLUMNS

export const HISTORY_SERIES = {
  first_time: 'First-Time',
  redownloads: 'Redownloads',
  updates: 'Updates',
  iap: 'IAP Units',
  impressions: 'Impressions',
  page_views: 'Page Views',
  proceeds: 'Proceeds',
} as const
export type HistorySeries = keyof typeof HISTORY_SERIES

// Parts of sections that can be switched off one by one (Settings → Customize → Inside each section).
export const BREAKDOWN_TABS = {
  products: 'Products',
  devices: 'Devices',
  versions: 'Versions',
  prices: 'Price points',
} as const
export type BreakdownTab = keyof typeof BREAKDOWN_TABS

export const MAP_ITEMS = {
  downloads: 'First-time downloads view',
  proceeds: 'Proceeds view',
  rating: 'Rating view',
  rank: 'Rank view',
  topList: 'Top storefronts list',
} as const
export type MapItem = keyof typeof MAP_ITEMS

export const REACH_ITEMS = {
  map: 'Map',
  apps: 'Per-app comparison',
  missing: 'Countries not reached yet',
} as const
export type ReachItem = keyof typeof REACH_ITEMS

export const SUBSCRIPTION_ITEMS = {
  active: 'Active',
  paying: 'Paying',
  trials: 'Free trials',
  intro: 'Intro / promo',
  billingRetry: 'Billing retry',
  proceeds: 'Est. period proceeds',
  trend: 'Trend chart',
  bySubscription: 'By subscription',
  events: 'Events',
} as const
export type SubscriptionItem = keyof typeof SUBSCRIPTION_ITEMS

export const RANGES = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  '365d': 'Last 365 days',
  ytd: 'Year to date',
  all: 'All time',
} as const
export type RangeId = keyof typeof RANGES
/** A single calendar month, e.g. "m:2026-09". */
export type MonthRangeId = `m:${string}`
/** A single day, e.g. "d:2026-10-15" (Today and Yesterday have their own ids). */
export type DayRangeId = `d:${string}`

/** "m:2026-09" → "September 2026" */
export function monthRangeLabel(id: string, month: 'long' | 'short' = 'long') {
  const m = id.replace(/^m:/, '')
  return new Date(m + '-01T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month, year: 'numeric' })
}

// Share card designs.
export const SHARE_TEMPLATES = {
  overview: 'Overview',
  reach: 'Global Reach',
  map: 'World Map',
  rating: 'Rating',
  review: 'Review',
  milestone: 'Milestone',
} as const
export type ShareTemplateId = keyof typeof SHARE_TEMPLATES

// Share cards: the stat tiles you can pick, in the order they appear.
export const SHARE_STATS = {
  proceeds: 'Proceeds',
  rating: 'Average Rating',
  impressions: 'Impressions',
  pageViews: 'Product Page Views',
  redownloads: 'Redownloads',
  iap: 'In-App Purchases',  // units, subscription renewals included
  bestRank: 'Best Chart Rank',
  storefronts: 'Storefronts',
  updates: 'Updates',
  reach: 'Countries Reached',
} as const
export type ShareStatId = keyof typeof SHARE_STATS

// Stats Milestone: what the big number celebrates, and the tiles under it (any of them, in order).
export const STATS_MILESTONES = {
  downloads: 'First-time downloads',
  ratings: 'Ratings',
  rating: 'Average rating',
  years: 'Years on the App Store',
  apps: 'Apps (All Apps)',
  countries: 'Countries reached',
} as const
export type StatsMilestoneId = keyof typeof STATS_MILESTONES
export const STATS_TILES = {
  rating: 'Average rating',
  downloads: 'First-time downloads',
  ratings: 'Ratings',
  since: 'On the App Store since',
  apps: 'Apps',
  countries: 'Countries reached',
} as const
export type StatsTileId = keyof typeof STATS_TILES

// Stats Rating: what sits under the big rating.
export const RATING_PANELS = {
  breakdown: 'Review breakdown',
  storefronts: 'Top storefronts',
  both: 'Breakdown + storefronts',
  none: 'Nothing',
} as const
export type RatingPanelId = keyof typeof RATING_PANELS

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF', 'SEK', 'NOK', 'DKK', 'NZD', 'INR', 'BRL', 'MXN'] as const

export type SectionWidth = 'full' | 'half'

/** The big number (and chart) on share cards. */
export const SHARE_HEROES = {
  first_time: 'First-Time Downloads',
  downloads: 'Total Downloads',
  proceeds: 'Proceeds',
  impressions: 'Impressions',
  page_views: 'Product Page Views',
} as const
export type ShareHeroId = keyof typeof SHARE_HEROES

// Marketing: promo cards for one app, built from its App Store listing.
export const PROMO_TEMPLATES = {
  launch: 'Launch',
  hook: 'Hook',
  spotlight: 'Spotlight',
  cascade: 'Cascade',
  number: 'Big Number',
  quote: 'Quote Hook',
  update: "What's New",
  screens: 'Screenshots',
  feature: 'Features',
  store: 'App Store Page',
  loved: 'Loved By',
  reviews: 'Reviews',
  highlight: 'Review Highlight',
  rated: 'Top Rated',
  milestone: 'Milestone',
  download: 'Download',
  bleed: 'Full Screen',
  steps: 'How It Works',
  versus: 'Versus',
  notify: 'Notifications',
  wall: 'Screen Wall',
  offer: 'Price Tag',
} as const
export type PromoTemplateId = keyof typeof PROMO_TEMPLATES

export const PROMO_STYLES = {
  aura: 'Aura',
  ink: 'Ink',
  gradient: 'Gradient',
  bold: 'Bold',
  glow: 'Glow',
  light: 'Light',
  studio: 'Studio',
} as const

// Headline type: Inter Heavy, or an editorial serif whose accent words are set in italic.
export const PROMO_TYPES = {
  sans: 'Sans',
  serif: 'Serif',
} as const
export type PromoTypeId = keyof typeof PROMO_TYPES

// The figures a promo card may show beside the rating (chips, laurels, the App Store page's strip,
// the big number). Countries is off unless turned on.
export const PROMO_NUMBERS = {
  downloads: 'Downloads',
  countries: 'Countries',
  price: 'Price',
} as const
export type PromoNumberId = keyof typeof PROMO_NUMBERS
export const DEFAULT_PROMO_NUMBERS: PromoNumberId[] = ['downloads', 'price']
export type PromoStyleId = keyof typeof PROMO_STYLES

export const PROMO_FORMATS = {
  '1x1': '1:1 · 1080×1080',
  '4x5': '4:5 · 1080×1350',
  '9x16': '9:16 · 1080×1920',
  '16x9': '16:9 · 1920×1080',
} as const
export type PromoFormatId = keyof typeof PROMO_FORMATS

/** One promo card's own settings for one app; anything unset follows the toolbar (all cards). */
export interface PromoCardSettings {
  style?: PromoStyleId
  accent?: string              // #rrggbb, or 'auto' (the app icon's colour)
  type?: PromoTypeId
  format?: PromoFormatId
  frameColor?: string
  showBadge?: boolean
  showRating?: boolean
  numbers?: Partial<Record<PromoNumberId, boolean>> // each one on or off for this card; unset = all cards
  headline?: string
  tagline?: string
  cta?: string
  notes?: string
  eyebrow?: string             // the small capitals line (NEW ON THE APP STORE, WHAT'S NEW, MILESTONE)
  figure?: string              // the big number (Big Number, Milestone, Top Rated), e.g. "10K+"
  figureLabel?: string         // the words under it (Milestone, Top Rated)
  milestone?: MilestoneId      // Milestone: what it celebrates; Big Number / Top Rated: what the big figure shows
  badges?: BadgeId[]           // the badges (laurels, chips, info strip), in order; unset = Rating + Numbers
  shots?: string[]             // this card's screenshots, in order
  quotes?: number[]            // Reviews: which reviews, the first in front
  reviewCount?: ReviewCount    // Reviews: one review, or three fanned out
  review?: string              // Review Highlight: the review's id (unset = the best short 5★ one)
}

export const REVIEW_COUNTS = { 1: '1 review', 3: '3 reviews' } as const
export type ReviewCount = 1 | 3

// iPhone frame colours for the promo cards.
export const PROMO_FRAMES = {
  '#2c2c30': 'Black',
  '#d4d4d8': 'Silver',
  '#b8ad9e': 'Natural',
  '#c9a77c': 'Desert',
  '#34405a': 'Blue',
} as const

// How big the Marketing page draws its cards (S fits more on screen, L shows more detail).
/** Which cards the Marketing grid shows: every card is for the picked app. */
export const MARKETING_FILTERS = {
  all: 'All',
  promo: 'Promos',
  stats: 'Stats',
  animated: 'Animated',
} as const
export type MarketingFilterId = keyof typeof MARKETING_FILTERS

export const CARD_SIZES = { s: 'S', m: 'M', l: 'L' } as const
export type CardSizeId = keyof typeof CARD_SIZES

// 'auto' takes the colour from the app's icon.
export const AUTO_ACCENT = 'auto'
export const PROMO_ACCENTS = ['#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#f59e0b', '#10b981', '#06b6d4'] as const

// What an API token can open (Settings → Security → API tokens). Never the dashboard or settings.
export const TOKEN_SCOPES = {
  studio: { label: 'Screenshot studio', detail: 'Read and edit screenshot sets, preview and export' },
  marketing: { label: 'Marketing', detail: 'Render stats and promo cards, read the figures on them, the projections and ASO' },
  aso: { label: 'ASO changes', detail: 'Read ASO, track keywords and change App Store listings (keywords, subtitle, promotional text…) in App Store Connect' },
} as const
export type TokenScope = keyof typeof TOKEN_SCOPES

export type ThemeId = 'system' | 'light' | 'dark'

/** Interface size on every page: the root font size everything hangs off. 'auto' is bigger only on a large screen drawn at 1:1. */
export type UiScaleId = 'auto' | 1 | 1.25 | 1.5 | 1.75
export const UI_SCALES: UiScaleId[] = ['auto', 1, 1.25, 1.5, 1.75]

export interface UiPrefs {
  theme: ThemeId                 // 'system' follows the device's light/dark setting
  uiScale: UiScaleId             // interface size, on every page and in the studio
  sectionOrder: SectionId[]
  hiddenSections: SectionId[]
  sectionWidths: Partial<Record<SectionId, SectionWidth>>   // missing = full width; two halves side by side share a row
  kpiOrder: KpiId[]
  kpiColumns: 3 | 4 | 5 | 6
  navCollapsed: boolean          // the side bar folded down to icons
  hiddenKpis: KpiId[]
  hiddenTerritoryColumns: TerritoryColumn[]
  hiddenAppColumns: AppColumn[]
  hiddenStoreColumns: StoreColumn[]
  hiddenHistorySeries: HistorySeries[]
  hiddenBreakdowns: BreakdownTab[]
  hiddenMapItems: MapItem[]
  hiddenReachItems: ReachItem[]
  hiddenSubscriptionItems: SubscriptionItem[]
  range: RangeId | MonthRangeId | DayRangeId
  granularity: 'day' | 'week' | 'month' | 'year'
  chartType: 'area' | 'bar' | 'line'
  currency: string
  mapMetric: 'downloads' | 'proceeds' | 'rating' | 'rank'
  compareToPrevious: boolean
  forecast: {
    horizon: 30 | 90 | 365
    metric: 'first_time' | 'impressions' | 'page_views' | 'proceeds'
  }
  share: {
    format: '4x5' | '9x16'
    theme: 'dark' | 'light'
    range: '30d' | '90d' | '365d' | 'ytd' | 'all' | MonthRangeId
    template: ShareTemplateId    // which card design
    hero: ShareHeroId            // the big number and its chart (Overview)
    stats: ShareStatId[]         // tiles to show, in this order
    showList: boolean            // Top Markets (one app) / Top Apps (All Apps)
    milestone: {                 // the Milestone card
      celebrate: StatsMilestoneId
      tiles: StatsTileId[]       // in this order, up to 3
      eyebrow: string            // '' = MILESTONE
      label: string              // under the number; '' = what it counts
    }
    ratingPanel: RatingPanelId   // the Rating card, under the rating
    ratingStorefronts: boolean   // "… · 12 storefronts" under the rating
    reviewCountry: boolean       // the reviewer's country on the Review card
  }
  marketing: {
    filter: MarketingFilterId    // which cards the grid shows
    app: string                  // apple_id of the app the cards are about ('all' = All Apps: stats only; '' = the top app)
    style: PromoStyleId
    accent: string               // #rrggbb, or 'auto' (each app's icon colour)
    type: PromoTypeId
    format: PromoFormatId
    showBadge: boolean           // "Download on the App Store" button
    showRating: boolean
    numbers: PromoNumberId[]     // figures shown beside the rating (see PROMO_NUMBERS)
    frameColor: string           // iPhone frame, #rrggbb
    shots: Record<string, string[]> // picked screenshots per app, in order ("s:<studio slide>", "a:<App Store n>")
    // Text for every card of an app; empty means each template's own wording.
    copy: Record<string, { headline?: string; tagline?: string; cta?: string; notes?: string }>
    // Each card's own settings, per app and template (edited in the card's popup).
    cards: Record<string, Partial<Record<PromoTemplateId, PromoCardSettings>>>
    optionsOpen: boolean         // the settings panel beside the cards is shown (else folded away)
    cardSize: CardSizeId
  }
}

export const DEFAULT_PREFS: UiPrefs = {
  theme: 'dark',
  uiScale: 'auto',
  sectionOrder: Object.keys(SECTIONS) as SectionId[],
  hiddenSections: [],
  sectionWidths: {},
  kpiOrder: Object.keys(KPIS) as KpiId[],
  kpiColumns: 4,
  navCollapsed: false,
  hiddenKpis: ['updates', 'impressionConversion', 'purchasesPerDownload', 'redownloadShare', 'proceedsPerDay'],
  hiddenTerritoryColumns: [],
  hiddenAppColumns: ['updates'],
  hiddenStoreColumns: ['toppaid'],
  hiddenHistorySeries: ['updates', 'proceeds'],
  hiddenBreakdowns: [],
  hiddenMapItems: [],
  hiddenReachItems: [],
  hiddenSubscriptionItems: [],
  range: '90d',
  granularity: 'day',
  chartType: 'area',
  currency: 'USD',
  mapMetric: 'downloads',
  compareToPrevious: true,
  forecast: { horizon: 90, metric: 'first_time' },
  share: {
    format: '4x5',
    theme: 'dark',
    range: '30d',
    template: 'overview',
    hero: 'first_time',
    // Countries Reached and Storefronts are there to add, not on by default.
    stats: (Object.keys(SHARE_STATS) as ShareStatId[]).filter((s) => s !== 'reach' && s !== 'storefronts'),
    showList: true,
    milestone: { celebrate: 'downloads', tiles: ['rating', 'since'], eyebrow: '', label: '' },
    ratingPanel: 'breakdown',
    ratingStorefronts: false,
    reviewCountry: false,
  },
  marketing: {
    filter: 'all',
    app: '',
    style: 'aura',
    accent: AUTO_ACCENT,
    type: 'sans',
    format: '4x5',
    showBadge: true,
    showRating: true,
    numbers: DEFAULT_PROMO_NUMBERS,
    frameColor: '#2c2c30',
    shots: {},
    copy: {},
    cards: {},
    optionsOpen: true,
    cardSize: 'm',
  },
}

export function mergePrefs(saved: Partial<UiPrefs> | null | undefined): UiPrefs {
  const p = { ...DEFAULT_PREFS, ...(saved || {}) }
  if (!UI_SCALES.includes(p.uiScale)) p.uiScale = DEFAULT_PREFS.uiScale
  p.share = { ...DEFAULT_PREFS.share, ...(saved?.share || {}) }
  // Saved before the card settings existed: the country tiles come off once (they can be added back).
  if (saved?.share && !saved.share.milestone) p.share.stats = p.share.stats.filter((s) => s !== 'reach' && s !== 'storefronts')
  const ms = p.share.milestone
  p.share.milestone = {
    celebrate: ms?.celebrate in STATS_MILESTONES ? ms.celebrate : DEFAULT_PREFS.share.milestone.celebrate,
    tiles: Array.isArray(ms?.tiles) ? ms.tiles.filter((t) => t in STATS_TILES).slice(0, 3) : DEFAULT_PREFS.share.milestone.tiles,
    eyebrow: typeof ms?.eyebrow === 'string' ? ms.eyebrow.slice(0, 40) : '',
    label: typeof ms?.label === 'string' ? ms.label.slice(0, 60) : '',
  }
  if (!RATING_PANELS[p.share.ratingPanel]) p.share.ratingPanel = DEFAULT_PREFS.share.ratingPanel
  p.marketing = { ...DEFAULT_PREFS.marketing, ...(saved?.marketing || {}) }
  p.forecast = { ...DEFAULT_PREFS.forecast, ...(saved?.forecast || {}) }
  // Keep order valid if sections were added or removed since the prefs were saved.
  const known = Object.keys(SECTIONS) as SectionId[]
  const order = p.sectionOrder.filter((s) => known.includes(s))
  // Sections added since the prefs were saved go right after the one they follow by default.
  known.forEach((s, i) => {
    if (order.includes(s)) return
    const after = i > 0 ? order.indexOf(known[i - 1]) : -1
    order.splice(after + 1, 0, s)
  })
  p.sectionOrder = order
  const kpis = Object.keys(KPIS) as KpiId[]
  if (saved?.kpiOrder) {
    const added = kpis.filter((k) => !saved.kpiOrder!.includes(k) && !NEW_KPIS_SHOWN.includes(k) && !p.hiddenKpis.includes(k))
    p.hiddenKpis = [...p.hiddenKpis, ...added]
  }
  p.kpiOrder = [...p.kpiOrder.filter((k) => kpis.includes(k)), ...kpis.filter((k) => !p.kpiOrder.includes(k))]
  if (!SHARE_HEROES[p.share.hero]) p.share.hero = DEFAULT_PREFS.share.hero
  if (!SHARE_TEMPLATES[p.share.template]) p.share.template = DEFAULT_PREFS.share.template
  if (!PROMO_STYLES[p.marketing.style]) p.marketing.style = DEFAULT_PREFS.marketing.style
  if (!PROMO_FORMATS[p.marketing.format]) p.marketing.format = DEFAULT_PREFS.marketing.format
  if (!PROMO_TYPES[p.marketing.type]) p.marketing.type = DEFAULT_PREFS.marketing.type
  if (p.marketing.accent !== AUTO_ACCENT && !/^#[0-9a-f]{6}$/i.test(p.marketing.accent)) p.marketing.accent = DEFAULT_PREFS.marketing.accent
  if (!/^#[0-9a-f]{6}$/i.test(p.marketing.frameColor)) p.marketing.frameColor = DEFAULT_PREFS.marketing.frameColor
  p.marketing.numbers = Array.isArray(p.marketing.numbers) ? p.marketing.numbers.filter((n) => n in PROMO_NUMBERS) : DEFAULT_PROMO_NUMBERS
  if (!MARKETING_FILTERS[p.marketing.filter]) p.marketing.filter = DEFAULT_PREFS.marketing.filter
  delete (p.marketing as { mode?: unknown }).mode // was Stats cards / App promos, one or the other
  if (!CARD_SIZES[p.marketing.cardSize]) p.marketing.cardSize = DEFAULT_PREFS.marketing.cardSize
  // Loved By used to quote reviews: its picks move to the Reviews card, and it's the map alone now.
  p.marketing.cards = Object.fromEntries(Object.entries(p.marketing.cards).map(([app, cards]) => {
    const old = cards.loved as (PromoCardSettings & { lovedShow?: string }) | undefined
    if (!old || !('quotes' in old || 'lovedShow' in old)) return [app, cards]
    const { quotes, lovedShow: _, ...loved } = old
    const reviews = quotes?.length && !cards.reviews?.quotes ? { ...cards.reviews, quotes } : cards.reviews
    return [app, { ...cards, loved, ...(reviews ? { reviews } : {}) }]
  }))
  return p
}

export const CHARTS = {
  topfree: 'Top Free',
  toppaid: 'Top Paid',
  topgrossing: 'Top Grossing',
} as const
export type ChartId = keyof typeof CHARTS

export interface SyncConfig {
  autoSyncHours: number          // 0 = off
  storeSyncHours: number         // ratings + rankings; 0 = off
  syncSubscriptions: boolean
  syncReviews: boolean
  syncAnalytics: boolean         // impressions & product page views (Analytics Reports API)
  syncListings: boolean          // App Store listings (name, subtitle, keywords) for ASO; keyword ranks run with Ratings & Rankings
  trackListingKeywords: boolean  // track every keyword-field term in its locale's storefront
  rankCharts: ChartId[]
  rankOverall: boolean           // also check the all-categories charts
  storeCountries: 'all' | string[]
}

export const DEFAULT_SYNC_CONFIG: SyncConfig = {
  autoSyncHours: 6,
  storeSyncHours: 24,
  syncSubscriptions: true,
  syncReviews: true,
  syncAnalytics: true,
  syncListings: true,
  trackListingKeywords: true,
  rankCharts: ['topfree', 'topgrossing'],
  rankOverall: true,
  storeCountries: 'all',
}

/** Messages sent through a signal-cli-rest-api server. */
export interface NotifyConfig {
  signalUrl: string              // the REST API, e.g. http://signal-api:8080
  signalNumber: string           // the Signal account it sends from
  signalTo: string               // a phone number, a group.… id, or a group's name
  chartEntries: boolean          // as soon as an app enters a top 100 chart
  recap: boolean                 // a daily recap of every app
  recapTime: string              // HH:MM, in `timezone`
  timezone: string               // IANA, e.g. America/Chicago
}

export const DEFAULT_NOTIFY_CONFIG: NotifyConfig = {
  signalUrl: '',
  signalNumber: '',
  signalTo: '',
  chartEntries: true,
  recap: true,
  recapTime: '08:00',
  timezone: 'UTC',
}
