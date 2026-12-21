// Marketing cards as PNG, for /api/marketing and for warming them up ahead of time (marketing-warm).
// Stats cards are styled like the dashboard; promo cards are made from an app's App Store listing.
// Every option is a URL parameter (see app/api/marketing/route.tsx).
//
// A card is looked for in memory, then on disk, and only then drawn (on the worker threads in
// pool.ts). Its key holds everything it shows, so a sync, a new day, a release or a new build
// re-draws it.

import * as crypto from 'crypto';
import {
  isShareRange, mapShare, milestoneShare, ratingShare, reachShare, reviewShare, SHARE_TEMPLATES, ShareData, ShareRange, ShareTemplate, shareData, shareDataVersion,
} from '@/lib/share';
import { FORMATS, Format, THEMES, Theme, inlineIcon, inlineLargeIcon } from './kit';
import { OverviewCard } from './overview';
import { MapCard, MilestoneCard, RatingCard, ReachCard, ReviewCard } from './templates';
import { LAYERS, PromoCard, PROMO_SIZES, PromoOptions } from './promo';
import { ANIMATED, encodeVideo } from './video';
import { drawCard } from './pool';
import { BADGES, MILESTONES, type BadgeId, type MilestoneId } from '@/lib/milestones';
import { backdrop, grain, iconAccent } from './backdrop';
import { RENDER_VERSION } from './version';
import { listing, promoData } from '@/lib/marketing';
import { PREVIEW_SHOT_WIDTH, promoScreens, promoShots, promoVersion, SHOT_WIDTH, statsVersion } from '@/lib/promo-screens';
import { prune, readCached, writeCached } from '@/lib/disk-cache';
import {
  AUTO_ACCENT, DEFAULT_PROMO_NUMBERS, PROMO_FORMATS, PROMO_NUMBERS, PromoNumberId, PROMO_STYLES, PROMO_TEMPLATES, PROMO_TYPES, PromoFormatId, PromoStyleId, PromoTemplateId, PromoTypeId, SHARE_HEROES, SHARE_STATS, ShareHeroId, ShareStatId, RATING_PANELS, STATS_MILESTONES, STATS_TILES, type RatingPanelId, type StatsMilestoneId, type StatsTileId,
} from '@/lib/prefs';

// --- Rendered PNG cache -------------------------------------------------------------

// A page of previews is about 2 MB, a full-size card under 1 MB: memory holds every card of
// several apps, both sizes; disk holds more, and survives a restart.
const MAX_CACHED_BYTES = 160 * 1024 * 1024;
const DISK_CARDS_BYTES = 400 * 1024 * 1024;
const pngCache = new Map<string, Buffer>();
let cachedBytes = 0;
let writes = 0;

function remember(key: string, png: Buffer) {
  const old = pngCache.get(key);
  if (old) {
    cachedBytes -= old.length;
    pngCache.delete(key);
  }
  pngCache.set(key, png);
  cachedBytes += png.length;
  while (cachedBytes > MAX_CACHED_BYTES && pngCache.size > 1) {
    const [oldest, buf] = pngCache.entries().next().value!;
    pngCache.delete(oldest);
    cachedBytes -= buf.length;
  }
}

/** The cached PNG, marked as recently used. */
function recall(key: string) {
  const png = pngCache.get(key);
  if (png) {
    pngCache.delete(key);
    pngCache.set(key, png);
  }
  return png;
}

// Identical requests under way (the grid, a popup and the warm-up asking at once) share one render.
const inFlight = new Map<string, Promise<Buffer | null>>();

/** From memory, else disk, else drawn now (and kept in both). */
function cachedPng(key: string, draw: () => Promise<Buffer | null>): Promise<Buffer | null> {
  // `next dev` reloads the drawing code without changing the key: always draw afresh there.
  if (process.env.NODE_ENV === 'development') return draw();
  const hit = recall(key);
  if (hit) return Promise.resolve(hit);
  let job = inFlight.get(key);
  if (!job) {
    job = (async () => {
      const saved = await readCached('cards', key, '.png');
      if (saved) {
        remember(key, saved);
        return saved;
      }
      const png = await draw();
      if (png) {
        remember(key, png);
        writeCached('cards', key, png, '.png');
        // Old cards (other builds, earlier data) are cleared out now and then.
        if (++writes % 200 === 1) prune('cards', DISK_CARDS_BYTES, 4);
      }
      return png;
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, job);
  }
  return job;
}

// --- Drawing -------------------------------------------------------------------------

interface Picks {
  template: ShareTemplate;
  pick: number; // which review the Review template shows
  hero: ShareHeroId;
  stats: ShareStatId[];
  showList: boolean;
  celebrate: StatsMilestoneId; // Milestone
  tiles: StatsTileId[];
  eyebrow?: string;
  label?: string;
  panel: RatingPanelId;        // Rating
  storefronts: boolean;
  reviewCountry: boolean;      // Review
}

// The Marketing page's grid shows cards at a fraction of their size, so its previews are rasterised
// smaller: `preview=1` at 0.6 (about a third of the pixels), `preview=s` (the S card size) at 0.4.
// Downloads and the popup get full size.
const PREVIEW_SCALES: Record<string, number> = { '1': 0.6, s: 0.4 };

const draw = (node: React.ReactNode, format: Format | PromoFormatId, scale: number) => {
  const { width, height } = format in FORMATS ? FORMATS[format as Format] : PROMO_SIZES[format as PromoFormatId];
  return drawCard(node, width, height, scale);
};

async function renderStats(appId: string | undefined, range: ShareRange, format: Format, theme: Theme, picks: Picks, scale: number): Promise<Buffer | null> {
  switch (picks.template) {
    case 'reach': {
      const data = reachShare(appId, range);
      if (!data) return null;
      const [icons, appIcons] = await Promise.all([Promise.all(data.icons.map(inlineIcon)), Promise.all(data.apps.map((a) => inlineIcon(a.icon)))]);
      return draw(<ReachCard data={data} icons={icons.length ? icons : [null]} appIcons={appIcons} format={format} theme={theme} />, format, scale);
    }
    case 'map': {
      const data = mapShare(appId, range);
      if (!data) return null;
      const icons = await Promise.all(data.icons.map(inlineIcon));
      return draw(<MapCard data={data} icons={icons.length ? icons : [null]} format={format} theme={theme} />, format, scale);
    }
    case 'rating': {
      const data = ratingShare(appId);
      if (!data) return null;
      const icons = await Promise.all(data.icons.map(inlineIcon));
      return draw(<RatingCard data={data} icons={icons.length ? icons : [null]} format={format} theme={theme} panel={picks.panel} storefronts={picks.storefronts} />, format, scale);
    }
    case 'review': {
      const data = reviewShare(appId, picks.pick);
      if (!data) return null;
      const [icons, reviewAppIcon] = await Promise.all([Promise.all(data.icons.map(inlineIcon)), inlineIcon(data.review?.appIcon ?? null)]);
      return draw(<ReviewCard data={data} icons={icons.length ? icons : [null]} reviewAppIcon={reviewAppIcon} format={format} theme={theme} country={picks.reviewCountry} />, format, scale);
    }
    case 'milestone': {
      const data = milestoneShare(appId);
      if (!data) return null;
      const icons = await Promise.all(data.icons.map(inlineIcon));
      return draw(<MilestoneCard data={data} icons={icons.length ? icons : [null]} format={format} theme={theme} o={picks} />, format, scale);
    }
  }
  const full = shareData(appId, range, picks.hero);
  if (!full) return null;
  // Only the tiles you picked, in the order you picked them.
  const stats = picks.stats.map((id) => full.stats.find((s) => s.id === id)).filter((s): s is ShareData['stats'][number] => !!s);
  const data = { ...full, stats, topApps: picks.showList ? full.topApps : [] };
  const [icons, topIcons] = await Promise.all([
    Promise.all(data.icons.map(inlineIcon)),
    Promise.all(data.topApps.map((a) => inlineIcon(a.icon))),
  ]);
  const withIcons = { ...data, topApps: data.topApps.map((a, i) => ({ ...a, iconData: topIcons[i] })) };
  return draw(<OverviewCard data={withIcons} icons={icons.length ? icons : [null]} format={format} theme={theme} showList={picks.showList} />, format, scale);
}

// --- Cards from URL parameters -------------------------------------------------------------

export type CardResult =
  | { ok: true; key: string; etag: string; current: boolean; png: () => Promise<Buffer | null> }
  | { ok: false; status: number; message: string };

const text = (v: string | null, max: number) => (v == null ? undefined : v.slice(0, max));
const etagOf = (key: string) => `"${crypto.createHash('sha1').update(key).digest('hex').slice(0, 20)}"`;

/** A promo card's options, screenshots and cache key, from its URL parameters. */
async function promoRequest(q: URLSearchParams, template: PromoTemplateId) {
  const appId = q.get('app');
  if (!appId || appId === 'all') return null;
  // No accent, or 'auto': the colour of the app's icon.
  const accentParam = q.get('accent') ?? AUTO_ACCENT;
  const accent = `#${accentParam}`;
  const own = /^#[0-9a-f]{6}$/i.test(accent) ? accent.toLowerCase() : null;
  const apps = own ? null : await promoData(appId);
  const iconForAccent = own ? null : await inlineLargeIcon(apps?.icon ?? null);
  const o: PromoOptions = {
    template,
    format: (q.get('format') && q.get('format')! in PROMO_FORMATS ? q.get('format') : '4x5') as PromoFormatId,
    style: (q.get('style') && q.get('style')! in PROMO_STYLES ? q.get('style') : 'aura') as PromoStyleId,
    type: (q.get('type') && q.get('type')! in PROMO_TYPES ? q.get('type') : 'sans') as PromoTypeId,
    accent: own ?? iconAccent(iconForAccent),
    frameColor: /^#[0-9a-f]{6}$/i.test(`#${q.get('frame')}`) ? `#${q.get('frame')}`.toLowerCase() : '#2c2c30',
    showBadge: q.get('badge') !== '0',
    showRating: q.get('rating') !== '0',
    // No `nums` (older links, scripts): downloads and price, not countries.
    numbers: q.has('nums')
      ? (q.get('nums')!.split(',').filter((n) => n in PROMO_NUMBERS) as PromoNumberId[])
      : DEFAULT_PROMO_NUMBERS,
    // Empty means "use the template's own wording".
    headline: text(q.get('h'), 120) || undefined,
    tagline: text(q.get('sub'), 240) || undefined,
    cta: text(q.get('cta'), 40) || undefined,
    notes: text(q.get('notes'), 1200) || undefined,
    eyebrow: text(q.get('eb'), 60) || undefined,
    figure: text(q.get('fig'), 12) || undefined,
    figureLabel: text(q.get('figl'), 60) || undefined,
    milestone: q.get('ms') && q.get('ms')! in MILESTONES ? (q.get('ms') as MilestoneId) : undefined,
    badges: (q.get('bdg') ?? '').split(',').filter((b) => b in BADGES).slice(0, 4) as BadgeId[],
    reviewCount: q.get('n') === '1' ? 1 : 3,
    quotes: (q.get('quotes') ?? '').split(',').filter((v) => /^\d{1,2}$/.test(v)).map(Number).slice(0, 3),
    review: /^[\w.-]{1,80}$/.test(q.get('review') ?? '') ? q.get('review')! : undefined,
  };
  const scale = PREVIEW_SCALES[q.get('preview') ?? ''] ?? 1;
  // The picked screenshots (studio screens or App Store ones), else the app's defaults; previews
  // embed smaller copies.
  const picked = (q.get('shots') ?? '').split(',').filter((id) => /^(s:[\w-]{1,40}|a:\d{1,2})$/.test(id)).slice(0, 10);
  const shots = await promoShots(appId, picked.length ? picked : (await promoScreens(appId)).defaults, scale < 1 ? PREVIEW_SHOT_WIDTH : SHOT_WIDTH);
  // The listing and the screenshots are part of the key, so a new release or screenshot re-renders.
  const l = await listing(appId);
  const key = [RENDER_VERSION, 'promo', shareDataVersion(), l?.version, l?.versionDate, appId, shots.key, scale, ...Object.values(o)].join('|');
  const current = q.get('v') === (await promoVersion(appId));
  /** The card's pieces, ready to draw (null: the app is gone). */
  const load = async () => {
    const [data, screenshots] = await Promise.all([promoData(appId), shots.load()]);
    if (!data) return null;
    const icon = await inlineLargeIcon(data.icon);
    const { width, height } = PROMO_SIZES[o.format];
    return { data, images: { icon, screenshots, backdrop: backdrop(o.style, o.accent, width, height), grain: grain(o.format, width, height) } };
  };
  return { appId, o, scale, key, current, load };
}

async function promoCard(q: URLSearchParams, template: PromoTemplateId): Promise<CardResult> {
  const r = await promoRequest(q, template);
  if (!r) return { ok: false, status: 400, message: 'Promo cards are for one app' };
  return {
    ok: true, key: r.key, etag: etagOf(r.key), current: r.current,
    png: () =>
      cachedPng(r.key, async () => {
        const c = await r.load();
        return c && draw(<PromoCard data={c.data} images={c.images} o={r.o} />, r.o.format, r.scale);
      }),
  };
}

// --- Animated promo cards ------------------------------------------------------------------

const DISK_VIDEOS_BYTES = 600 * 1024 * 1024;
const videoJobs = new Map<string, Promise<Buffer | null>>();

export type VideoResult =
  | { ok: true; key: string; etag: string; current: boolean; mp4: () => Promise<Buffer | null> }
  | { ok: false; status: number; message: string };

/** An animated promo card (MP4), from the same URL parameters as the still one. Always full size. */
export async function videoFor(q: URLSearchParams): Promise<VideoResult> {
  const t = q.get('t') as PromoTemplateId;
  if (!ANIMATED.includes(t)) return { ok: false, status: 400, message: `Animated cards: ${ANIMATED.join(', ')}` };
  const params = new URLSearchParams(q);
  params.delete('preview');
  const r = await promoRequest(params, t);
  if (!r) return { ok: false, status: 400, message: 'Promo cards are for one app' };
  const key = `video|${r.key}`;
  const dev = process.env.NODE_ENV === 'development';
  const mp4 = () => {
    let job = dev ? undefined : videoJobs.get(key);
    if (!job) {
      job = (async () => {
        const saved = dev ? null : await readCached('videos', key, '.mp4');
        if (saved) return saved;
        const c = await r.load();
        if (!c) return null;
        const { width, height } = PROMO_SIZES[r.o.format];
        // Every layer, drawn at once on the worker threads.
        const layers = await Promise.all(
          LAYERS.map(async (id) => ({ id, png: await draw(<PromoCard data={c.data} images={c.images} o={{ ...r.o, layer: id }} />, r.o.format, 1) })),
        );
        const video = await encodeVideo(layers, width, height);
        if (!dev) {
          writeCached('videos', key, video, '.mp4');
          prune('videos', DISK_VIDEOS_BYTES, 4);
        }
        return video;
      })().finally(() => videoJobs.delete(key));
      videoJobs.set(key, job);
    }
    return job;
  };
  return { ok: true, key, etag: etagOf(key), current: r.current, mp4 };
}

/** The card a request asks for: its key and ETag at once, its PNG when `png()` is called. */
export async function cardFor(q: URLSearchParams): Promise<CardResult> {
  const t = q.get('t');
  // Milestone is both a stats and a promo template: stats links say kind=stats (older ones have a
  // theme or range and no style).
  const stats = q.get('kind') === 'stats' || ((q.has('theme') || q.has('range')) && !q.has('style'));
  if (t && t in PROMO_TEMPLATES && !(stats && t in SHARE_TEMPLATES)) return promoCard(q, t as PromoTemplateId);
  const appParam = q.get('app');
  const appId = appParam && appParam !== 'all' ? appParam : undefined;
  const range: ShareRange = isShareRange(q.get('range')) ? (q.get('range') as ShareRange) : '30d';
  const format = (q.get('format') && q.get('format')! in FORMATS ? q.get('format') : '4x5') as Format;
  const themeId = (q.get('theme') && q.get('theme')! in THEMES ? q.get('theme') : 'dark') as keyof typeof THEMES;

  const statsParam = q.get('stats');
  const picks: Picks = {
    template: (q.get('t') && q.get('t')! in SHARE_TEMPLATES ? q.get('t') : 'overview') as ShareTemplate,
    pick: Math.max(0, Math.min(1000, Number(q.get('pick')) || 0)),
    stats: statsParam === null ? (Object.keys(SHARE_STATS) as ShareStatId[]) : (statsParam.split(',').filter((s) => s in SHARE_STATS) as ShareStatId[]),
    showList: q.get('list') !== '0',
    hero: (q.get('hero') && q.get('hero')! in SHARE_HEROES ? q.get('hero') : 'first_time') as ShareHeroId,
    // Milestone / Rating / Review: missing parameters give the defaults (no countries).
    celebrate: (q.get('ms') && q.get('ms')! in STATS_MILESTONES ? q.get('ms') : 'downloads') as StatsMilestoneId,
    tiles: q.has('tiles') ? (q.get('tiles')!.split(',').filter((t) => t in STATS_TILES).slice(0, 3) as StatsTileId[]) : ['rating', 'since'],
    eyebrow: text(q.get('eb'), 40) || undefined,
    label: text(q.get('lbl'), 60) || undefined,
    panel: (q.get('panel') && q.get('panel')! in RATING_PANELS ? q.get('panel') : 'breakdown') as RatingPanelId,
    storefronts: q.get('sf') === '1',
    reviewCountry: q.get('rc') === '1',
  };

  const scale = PREVIEW_SCALES[q.get('preview') ?? ''] ?? 1;
  const key = [RENDER_VERSION, shareDataVersion(), appId || 'all', range, format, themeId, picks.template, picks.pick, picks.hero, picks.stats.join(','), picks.showList, picks.celebrate, picks.tiles.join(','), picks.eyebrow, picks.label, picks.panel, picks.storefronts, picks.reviewCountry, scale].join('|');
  return {
    ok: true, key, etag: etagOf(key), current: q.get('v') === statsVersion(),
    png: () => cachedPng(key, () => renderStats(appId, range, format, THEMES[themeId], picks, scale)),
  };
}
