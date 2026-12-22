// Data for the marketing promo cards: one app's App Store listing (screenshots, version,
// release notes, price) plus the numbers worth bragging about (rating, downloads, reach).

import { cached } from './cache';
import { readCachedSync, writeCached } from './disk-cache';
import { listApps, reach, reviews, storePresence } from './queries';
import type { PromoTemplateId } from './prefs';

export interface Listing {
  version: string | null;
  versionDate: string | null;    // YYYY-MM-DD of the current version
  released?: string | null;      // YYYY-MM-DD, first on the App Store (missing from older cached copies)
  releaseNotes: string;
  description: string;
  price: string;                 // "Free", "$2.99"
  genre: string | null;
  seller: string | null;
  storeUrl: string | null;
  screenshots: { url: string; ratio: number }[]; // ratio = height / width
}

// The listing changes only on an App Store release, so a few hours is plenty. It's kept on disk
// too: after that a card never waits for Apple. An older copy is used at once while a new one is
// fetched in the background.
const LISTING_TTL = 6 * 60 * 60 * 1000;
const listingCache = new Map<string, { at: number; listing: Listing | null }>();
// Lookups under way, so the cards that load together share one.
const listingLoads = new Map<string, Promise<Listing | null>>();

/** Screenshot URL at a size that's sharp on a 1080 px card without being a megabyte PNG. */
function screenshotUrl(url: string) {
  return url.replace(/\/\d+x\d+bb\.\w+$/, '/600x1300bb.jpg');
}

function ratioOf(url: string) {
  const m = url.match(/\/(\d+)x(\d+)bb\.\w+$/);
  return m ? Number(m[2]) / Number(m[1]) : 2.165;
}

export function listing(appId: string): Promise<Listing | null> {
  let hit = listingCache.get(appId);
  if (!hit) {
    const saved = readCachedSync('listings', appId, '.json');
    if (saved) {
      try {
        hit = JSON.parse(saved.toString('utf8')) as { at: number; listing: Listing | null };
        listingCache.set(appId, hit);
      } catch {
        // unreadable: looked up again below
      }
    }
  }
  const fresh = hit && Date.now() - hit.at < LISTING_TTL;
  if (fresh) return Promise.resolve(hit!.listing);
  let load = listingLoads.get(appId);
  if (!load) {
    load = lookup(appId, hit?.listing ?? null).finally(() => listingLoads.delete(appId));
    listingLoads.set(appId, load);
  }
  // Stale but known: use it now, the new one is on its way.
  return hit?.listing ? Promise.resolve(hit.listing) : load;
}

async function lookup(appId: string, previous: Listing | null): Promise<Listing | null> {
  let result: Listing | null = null;
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(appId)}&country=us&entity=software`, {
      cache: 'no-store',
      headers: { 'User-Agent': 'OpenConnect/1.0' },
    });
    const r = res.ok ? (await res.json())?.results?.[0] : null;
    if (r) {
      // iPhone screenshots only: the cards draw them in iPhones.
      const shots: string[] = r.screenshotUrls || [];
      result = {
        version: r.version || null,
        versionDate: r.currentVersionReleaseDate ? String(r.currentVersionReleaseDate).slice(0, 10) : null,
        released: r.releaseDate ? String(r.releaseDate).slice(0, 10) : null,
        releaseNotes: r.releaseNotes || '',
        description: r.description || '',
        price: r.formattedPrice || (r.price === 0 ? 'Free' : ''),
        genre: r.primaryGenreName || null,
        seller: r.sellerName || null,
        storeUrl: r.trackViewUrl ? String(r.trackViewUrl).split('?')[0] : null,
        screenshots: shots.slice(0, 10).map((u) => ({ url: screenshotUrl(u), ratio: ratioOf(u) })),
      };
    }
  } catch {
    // Not on the store (yet), or offline: the cards fall back to what the database knows.
  }
  if (result) {
    const entry = { at: Date.now(), listing: result };
    listingCache.set(appId, entry);
    writeCached('listings', appId, JSON.stringify(entry), '.json');
  } else {
    // Keep a copy we had; don't hold on to a failed lookup for long.
    listingCache.set(appId, { at: Date.now() - LISTING_TTL + 60_000, listing: previous });
  }
  return result ?? previous;
}

// The card font has no emoji, so they're dropped from quoted text rather than drawn as boxes.
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}‍️⃣]/gu;
export const plain = (text: string) => text.replace(EMOJI, '').replace(/[ \t]{2,}/g, ' ').trim();

/** Release notes as short bullet points: one per line or sentence, list markers removed. */
export function noteBullets(notes: string, max: number): string[] {
  const lines = plain(notes)
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:[-•*–·]|\d+[.)])\s*/, '').trim())
    .filter((l) => l && !/^(what'?s new|new in|changes|bug fixes and improvements:?)$/i.test(l));
  // One long paragraph: split it into sentences instead.
  const items = lines.length === 1 ? lines[0].split(/(?<=[.!?])\s+(?=[A-Z])/) : lines;
  return items.map((l) => l.replace(/[.:]$/, '')).filter(Boolean).slice(0, max);
}

// A description's feature list: lines that start with a bullet, a check or an emoji.
const BULLET = /^\s*(?:[-•*–·✓✔★☆▶►●○▪■◆◇➤→]|\p{Extended_Pictographic})/u;

/** Features from the App Store description: its bulleted lines, else the sentences after the first. */
export function featureList(description: string, max = 6): string[] {
  const lines = description.split(/\n+/);
  const bulleted = lines.filter((l) => BULLET.test(l)).map((l) => plain(l).replace(/^[\s\-•*–·✓✔★☆▶►●○▪■◆◇➤→:]+/u, '').trim());
  const items = bulleted.filter((l) => l.length >= 3 && l.length <= 90);
  if (items.length >= 2) return items.slice(0, max);
  const sentences = plain(description).split(/(?<=[.!?])\s+|\n+/).slice(1);
  return sentences.map((l) => l.replace(/[.!]$/, '').trim()).filter((l) => l.length >= 12 && l.length <= 90).slice(0, max);
}

/**
 * The Hook card's line: the description's first sentence, its last two words as the accent
 * ("Your habits deserve better than a *simple checklist.*").
 */
export function hookLine(description: string): string {
  const first = firstSentence(description, 90);
  if (!first || first.endsWith('…')) return '';
  const words = first.split(' ');
  if (words.length < 4) return first;
  return `${words.slice(0, -2).join(' ')} *${words.slice(-2).join(' ')}*`;
}

/** Spotlight's line: the description's first feature, when it's short enough to be a headline. */
function spotlightLine(data: PromoData): string {
  let first = featureList(data.listing?.description ?? '', 1)[0];
  if (!first || first.length > 60) return '';
  // Shouted (ALL CAPS) description lines read better in sentence case on a card.
  if (first === first.toUpperCase()) first = first.charAt(0) + first.slice(1).toLowerCase();
  const words = first.replace(/[.:]$/, '').split(' ');
  return words.length < 3 ? first : `${words.slice(0, -2).join(' ')} *${words.slice(-2).join(' ')}*`;
}

/** Big Number's words under the figure, for what it counts (see bigNumber in share-render/promo.tsx). */
export function numberLine(
  data: { name: string },
  kind: 'downloads' | 'countries' | 'rating' | 'ratings' | 'reviews' | 'version' | `anniversary:${string}` | 'custom',
): string {
  if (kind === 'downloads') return `downloads of *${data.name}* and counting`;
  if (kind === 'countries') return `countries use *${data.name}*`;
  if (kind === 'rating') return `average rating for *${data.name}*`;
  if (kind === 'ratings') return `ratings for *${data.name}* and counting`;
  if (kind === 'reviews') return `people reviewed *${data.name}*`;
  if (kind === 'version') return `the newest *${data.name}* is here`;
  // "2" + "years of Afternoon on the App Store"
  if (kind.startsWith('anniversary:')) return `${kind.slice(12).split(' ')[0].toLowerCase()} of *${data.name}* on the App Store`;
  return `*${data.name}*`;
}

/** The first sentence of the description: a ready-made tagline. */
export function firstSentence(text: string, max = 110): string {
  const first = plain(text).split(/\n/)[0]?.split(/(?<=[.!?])\s/)[0] ?? '';
  return first.length > max ? first.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : first;
}

export interface PromoData {
  appId: string;
  name: string;
  icon: string | null;
  listing: Listing | null;
  rating: number | null;
  ratingCount: number;
  downloads: number;            // first-time, all time
  countries: number;
  reached: string[];            // storefronts (country codes) with downloads, all time
  storefronts: number;          // how many App Store storefronts there are
  quotes: { title: string; body: string; reviewer: string; rating: number }[]; // up to 12; the Reviews card picks from these
  reviews: HighlightReview[];   // every written review, newest first; Review Highlight picks one
}

export interface HighlightReview {
  id: string;
  title: string;
  body: string;
  reviewer: string;
  rating: number;
  country: string | null;      // storefront code
  date: string | null;         // YYYY-MM-DD
}

/** The review Review Highlight shows until one is picked: the newest short-enough 5★ one. */
export function defaultHighlight(list: HighlightReview[]): HighlightReview | null {
  const five = list.filter((r) => r.rating === 5);
  return five.find((r) => r.body.length >= 40 && r.body.length <= 300) ?? five[0] ?? list[0] ?? null;
}

/**
 * The card's data. The database part is worked out once per data version (a sync, a new day), not
 * once per card: reach() reads every download, and a page of cards asks for it ten times.
 */
export async function promoData(appId: string): Promise<PromoData | null> {
  const known = cached(`promo-data|${appId}`, () => {
    const app = (listApps() as any[]).find((a) => a.apple_id === appId);
    if (!app) return null;
    const store = storePresence(appId).summary;
    const r = cached('promo-reach', () => reach({}));
    // Short, glowing reviews quote best on a card.
    const quotes = (reviews({ appId, rating: 5, limit: 100, offset: 0 }).items as any[])
      .map((q) => ({ title: plain(q.title || ''), body: plain(q.body || ''), reviewer: plain(q.reviewer || '') || 'App Store reviewer', rating: q.rating }))
      .filter((q) => q.body.length >= 20 && q.body.length <= 220)
      .slice(0, 12);
    const all = (reviews({ appId, limit: 300, offset: 0 }).items as any[])
      .map((q) => ({
        id: String(q.id),
        title: plain(q.title || ''),
        body: plain(q.body || ''),
        reviewer: plain(q.reviewer || '') || 'App Store reviewer',
        rating: q.rating,
        country: q.country_code || null,
        date: q.created_date ? String(q.created_date).slice(0, 10) : null,
      }))
      .filter((q) => q.body.length > 0);
    return {
      appId,
      name: app.name.split(':')[0],
      icon: app.icon_url ?? null,
      rating: store.rating,
      ratingCount: store.rating_count,
      downloads: app.first_time_downloads,
      countries: r.apps[appId]?.count ?? 0,
      reached: Object.keys(r.apps[appId]?.countries ?? {}),
      storefronts: r.total,
      quotes,
      reviews: all,
    };
  });
  return known && { ...known, listing: await listing(appId) };
}

/** Each template's own wording, used where a card's text is left empty. */
export function defaultCopy(t: PromoTemplateId, data: PromoData) {
  const version = data.listing?.version;
  // *Stars* mark the accent words (see Headline in share-render/promo.tsx).
  const headline = {
    launch: `Meet *${data.name}*`,
    hook: hookLine(data.listing?.description ?? '') || `Meet *${data.name}*`,
    spotlight: spotlightLine(data) || `See *${data.name}*\nup close`,
    cascade: `*${data.name}*\nat a glance`,
    number: numberLine(data, data.downloads >= 100 ? 'downloads' : data.rating != null && data.ratingCount >= 3 ? 'rating' : 'custom'),
    quote: '',
    update: version ? `Version\n*${version}*\nIs Here!` : `*${data.name}* just got better`,
    screens: `See *${data.name}*\nIn Action`,
    loved: `Loved Around\n*The World*`,
    reviews: `People Love\n*${data.name}*`,
    highlight: '',
    download: `Get *${data.name}*${data.listing?.price === 'Free' ? ' free' : ''}`,
    feature: `Why\n*${data.name}*?`,
    store: 'Now On The\n*App Store*',
    rated: data.rating != null && data.rating >= 4.5 && data.ratingCount > 0 ? '*Top Rated*\nOn The App Store' : `People Love\n*${data.name}*`,
    milestone: 'Thank *You!*',
    bleed: hookLine(data.listing?.description ?? '') || `This is *${data.name}*`,
    steps: `How *${data.name}*\nworks`,
    versus: `*${data.name}*\nvs. the rest`,
    notify: `Stay on top with\n*${data.name}*`,
    wall: `Everything in\n*${data.name}*`,
    offer: `Try *${data.name}*\ntoday`,
  }[t];
  const description = data.listing?.description ?? '';
  const tagline =
    t === 'hook' || t === 'spotlight' || t === 'cascade' || t === 'number' || t === 'quote' || t === 'bleed' || t === 'steps' || t === 'versus'
      ? ''
      : t === 'milestone'
      ? `To everyone using ${data.name}.`
      : firstSentence(description);
  // Features lists the description's bullet points; What's New, the release notes.
  const notes = t === 'feature' || t === 'steps' || t === 'versus' || t === 'notify' ? featureList(description).join('\n') : data.listing?.releaseNotes ?? '';
  return { headline, tagline, cta: '', notes };
}
