// The milestones a Milestone card can celebrate, worked out from an app's figures. Pure, so the
// card (share-render/promo.tsx), its popup and the post kit (post-copy.ts) all show the same one.

export const MILESTONES = {
  auto: 'Automatic',
  downloads: 'Downloads',
  ratings: 'Ratings',
  rating: 'Average rating',
  reviews: 'Written reviews',
  countries: 'Countries',
  anniversary: 'Time on the App Store',
  version: 'New version',
} as const
export type MilestoneId = keyof typeof MILESTONES

export interface MilestoneFacts {
  downloads: number          // first-time, all time
  rating: number | null
  ratingCount: number
  reviews: number            // written reviews
  countries: number
  released: string | null    // YYYY-MM-DD, first on the App Store
  version: string | null
}

export interface Milestone {
  id: Exclude<MilestoneId, 'auto'>
  value: string              // the big figure: "5K+", "4.8★", "2"
  label: string              // under it, in capitals: "DOWNLOADS"
  phrase: string             // for a caption: "5K+ downloads", "2 years on the App Store"
}

/** A count rounded down to a brag-worthy figure: 12,345 → "12K+", 480 → "480+". */
export function roundedPlus(n: number, min = 100): string | null {
  if (n < min) return null;
  const pow = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  const v = Math.floor(n / pow) * pow;
  return `${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v)}+`;
}

/** Whole years (or, under a year, months) since the first release. */
function age(released: string | null, now = new Date()): { n: number; unit: 'year' | 'month' } | null {
  if (!released) return null;
  const d = new Date(`${released}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const months = (now.getUTCFullYear() - d.getUTCFullYear()) * 12 + (now.getUTCMonth() - d.getUTCMonth()) - (now.getUTCDate() < d.getUTCDate() ? 1 : 0);
  if (months >= 12) return { n: Math.floor(months / 12), unit: 'year' };
  if (months >= 1) return { n: months, unit: 'month' };
  return null;
}

/** One milestone, or null when the app hasn't reached it (too few downloads, no release date…). */
export function milestoneOf(id: Exclude<MilestoneId, 'auto'>, f: MilestoneFacts): Milestone | null {
  switch (id) {
    case 'downloads': {
      const v = roundedPlus(f.downloads);
      return v ? { id, value: v, label: 'DOWNLOADS', phrase: `${v} downloads` } : null;
    }
    case 'ratings': {
      const v = roundedPlus(f.ratingCount, 10);
      return v ? { id, value: v, label: 'RATINGS', phrase: `${v} ratings` } : null;
    }
    case 'rating':
      return f.rating != null && f.ratingCount >= 3
        ? { id, value: `${f.rating.toFixed(1)}★`, label: 'AVERAGE RATING', phrase: `a ${f.rating.toFixed(1)}★ average rating` }
        : null;
    case 'reviews': {
      const v = f.reviews >= 100 ? roundedPlus(f.reviews) : f.reviews >= 5 ? String(f.reviews) : null;
      return v ? { id, value: v, label: 'REVIEWS', phrase: `${v} reviews` } : null;
    }
    case 'countries':
      return f.countries > 1 ? { id, value: String(f.countries), label: 'COUNTRIES', phrase: `downloads in ${f.countries} countries` } : null;
    case 'anniversary': {
      const a = age(f.released);
      if (!a) return null;
      const unit = `${a.unit}${a.n === 1 ? '' : 's'}`;
      return { id, value: String(a.n), label: `${unit.toUpperCase()} ON THE APP STORE`, phrase: `${a.n} ${unit} on the App Store` };
    }
    case 'version':
      return f.version ? { id, value: f.version, label: 'IS HERE', phrase: `version ${f.version}` } : null;
  }
}

/**
 * The milestone a card shows. 'auto' takes downloads, else ratings, else the time on the App Store
 * (countries only when `countries` is on). A picked one the app hasn't reached falls back to auto.
 */
export function pickMilestone(id: MilestoneId | undefined, f: MilestoneFacts, opts: { downloads?: boolean; countries?: boolean } = {}): Milestone | null {
  if (id && id !== 'auto') {
    const m = milestoneOf(id, f);
    if (m) return m;
  }
  const order: Exclude<MilestoneId, 'auto'>[] = [
    ...(opts.downloads !== false ? (['downloads'] as const) : []),
    ...(opts.countries ? (['countries'] as const) : []),
    'ratings',
    'anniversary',
  ];
  for (const o of order) {
    const m = milestoneOf(o, f);
    if (m) return m;
  }
  return null;
}

// --- Badges --------------------------------------------------------------------------------
// The small figures a promo card can show (laurels, chips, the App Store page's info strip),
// picked and ordered per card.

export const BADGES = {
  rating: 'Rating',
  downloads: 'Downloads',
  ratings: 'Ratings',
  reviews: 'Reviews',
  price: 'Price',
  category: 'Category',
  anniversary: 'Time on the App Store',
  version: 'Version',
  countries: 'Countries',
} as const
export type BadgeId = keyof typeof BADGES

export interface BadgeFacts extends MilestoneFacts {
  price: string | null
  genre: string | null
}

export interface BadgeFigure {
  id: BadgeId
  value: string        // big: "4.8", "5K+", "Free"
  label: string        // small, under it: "downloads"
  chip: string         // as one line: "5K+ downloads"
  stars?: number       // the rating, for a row of stars
}

/** One badge, or null when the app has nothing to show for it. */
export function badgeOf(id: BadgeId, f: BadgeFacts): BadgeFigure | null {
  switch (id) {
    case 'rating':
      return f.rating != null && f.ratingCount > 0 ? { id, value: f.rating.toFixed(1), label: 'rating', chip: f.rating.toFixed(1), stars: f.rating } : null
    case 'ratings': {
      const v = roundedPlus(f.ratingCount, 10) ?? (f.ratingCount > 0 ? String(f.ratingCount) : null)
      return v ? { id, value: v, label: 'ratings', chip: `${v} ratings` } : null
    }
    case 'price':
      return f.price ? { id, value: f.price, label: f.price === 'Free' ? 'to download' : 'price', chip: f.price } : null
    case 'category':
      return f.genre ? { id, value: f.genre, label: 'category', chip: f.genre } : null
    case 'version':
      return f.version ? { id, value: f.version, label: 'version', chip: `Version ${f.version}` } : null
    case 'anniversary': {
      const m = milestoneOf('anniversary', f)
      if (!m) return null
      const unit = m.phrase.replace(/^\d+ /, '').replace(' on the App Store', '')
      return { id, value: m.value, label: `${unit} live`, chip: m.phrase }
    }
    default: {
      const m = milestoneOf(id, f)
      return m ? { id, value: m.value, label: m.label.toLowerCase(), chip: m.phrase.replace(/^downloads in /, '') } : null
    }
  }
}
