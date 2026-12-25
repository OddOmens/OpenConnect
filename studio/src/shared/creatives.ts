import type { App, Creative, CreativeArrangement, CreativeId, CreativeShot, CreativeTextPosition, DeviceId } from './types';
import { CREATIVE_ARRANGEMENTS, CREATIVE_TEXT_POSITIONS, DEVICE_IDS } from './types';

// From App Store Connect "Creative assets specifications" and Apple's creative asset templates
// (Sketch/Figma, October 2026): https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications/
// No alpha channel; .png or .jpeg. Shown on iOS 27 / iPadOS 27 and later.

export interface CreativeSpec {
  id: CreativeId;
  label: string;
  /** accepted image sizes, keyed by a stable label */
  sizes: Record<string, [number, number]>;
  defaultSize: string;
  /** "Art safe area" from Apple's template, centered, measured on the 3840-wide canvas */
  safe: [number, number];
  note: string;
}

export const CREATIVES: Record<CreativeId, CreativeSpec> = {
  header: {
    id: 'header',
    label: 'Product page header',
    sizes: { '21:9 3840 × 1646': [3840, 1646] },
    defaultSize: '21:9 3840 × 1646',
    safe: [1646, 661],
    note: 'The top of your product page. Cropped differently on iPhone, iPad and Mac — keep text and the focal point in the safe area.',
  },
  search: {
    id: 'search',
    label: 'Search results',
    sizes: { '3:2 3840 × 2560': [3840, 2560], '3:2 1920 × 1280': [1920, 1280] },
    defaultSize: '3:2 3840 × 2560',
    safe: [2168, 1030],
    note: 'Shown in Search before people reach your page. Make what the app does obvious; show the real interface.',
  },
};

/** The centered safe area at a given canvas size, scaled from Apple's 3840-wide template. */
export function safeArea(id: CreativeId, W: number, H: number) {
  const k = W / 3840;
  const [w, h] = CREATIVES[id].safe.map((v) => v * k);
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

export function newCreative(id: CreativeId, partial: Partial<Creative> = {}): Creative {
  return {
    enabled: false,
    headline: '',
    subtitle: '',
    lockup: true,
    textPosition: id === 'header' ? 'center' : 'left',
    arrangement: 'fan',
    shots: [],
    shotScale: id === 'header' ? 1.4 : 1.1,
    headlineScale: 1,
    textWidth: null,
    textOffsetY: 0,
    lockupScale: 1,
    colors: { text: '', subtitle: '', accent: '' },
    shotSpacing: 1,
    tilt: 0,
    shotOffsetX: 0,
    shotOffsetY: 0,
    frame: 'style',
    size: CREATIVES[id].defaultSize,
    linked: false,
    background: null,
    locales: {},
    ...partial,
  };
}

/**
 * A creative with every field present. The store backfills new fields on load, but the editor and render
 * page also see data mid-edit, so the renderer and panels read creatives through this.
 */
export function creativeOf(app: App, id: CreativeId): Creative {
  const c = app.creatives[id];
  const fresh = newCreative(id);
  if (!c) return fresh;
  const out: Creative = { ...fresh, ...c, colors: { ...fresh.colors, ...c.colors }, locales: c.locales ?? {} };
  if (!CREATIVES[id].sizes[out.size]) out.size = CREATIVES[id].defaultSize;
  if (!CREATIVE_TEXT_POSITIONS.includes(out.textPosition)) out.textPosition = fresh.textPosition;
  if (!CREATIVE_ARRANGEMENTS.includes(out.arrangement)) out.arrangement = 'fan';
  if (!['style', 'device', 'outline'].includes(out.frame)) out.frame = 'style';
  for (const k of ['headlineScale', 'textOffsetY', 'lockupScale', 'shotSpacing', 'tilt', 'shotOffsetX', 'shotOffsetY', 'shotScale'] as const)
    if (typeof out[k] !== 'number' || !Number.isFinite(out[k])) out[k] = fresh[k];
  if (out.textWidth !== null && (typeof out.textWidth !== 'number' || !(out.textWidth > 0))) out.textWidth = null;
  return out;
}

/** The size a creative exports at: its own choice when that size exists, else the default. */
export function creativeSize(app: App, id: CreativeId, sizeKey?: string): { key: string; size: [number, number] } {
  const spec = CREATIVES[id];
  const key = [sizeKey, app.creatives[id]?.size].find((k): k is string => !!k && !!spec.sizes[k]) ?? spec.defaultSize;
  return { key, size: spec.sizes[key] };
}

/**
 * The look of a creative: everything but its words, screenshots, export size and screenshot size (whose
 * defaults differ per asset). "Match the other asset" copies these; a linked pair keeps them in step.
 */
export const LOOK_KEYS = [
  'lockup',
  'textPosition',
  'arrangement',
  'headlineScale',
  'textWidth',
  'textOffsetY',
  'lockupScale',
  'colors',
  'shotSpacing',
  'tilt',
  'shotOffsetX',
  'shotOffsetY',
  'frame',
  'background',
] as const satisfies readonly (keyof Creative)[];

export function lookOf(c: Partial<Creative>): Partial<Creative> {
  const out: Partial<Creative> = {};
  for (const k of LOOK_KEYS) if (c[k] !== undefined) (out as Record<string, unknown>)[k] = structuredClone(c[k]);
  return out;
}

export const otherCreative = (id: CreativeId): CreativeId => (id === 'header' ? 'search' : 'header');

/** Ready-made layouts: where the text goes and how the screenshots are laid out. */
export interface CreativeLayout {
  id: string;
  label: string;
  title: string;
  set: { textPosition: CreativeTextPosition; arrangement: CreativeArrangement; tilt: number };
}
export const CREATIVE_LAYOUTS: CreativeLayout[] = [
  { id: 'left', label: 'Text left', title: 'Text on the left, a fan of screenshots on the right', set: { textPosition: 'left', arrangement: 'fan', tilt: 0 } },
  { id: 'center', label: 'Centered', title: 'Text in the middle, screenshots either side', set: { textPosition: 'center', arrangement: 'fan', tilt: 0 } },
  { id: 'right', label: 'Text right', title: 'Screenshots on the left, text on the right', set: { textPosition: 'right', arrangement: 'fan', tilt: 0 } },
  { id: 'hero', label: 'Big device', title: 'Text beside one large screenshot', set: { textPosition: 'left', arrangement: 'hero', tilt: 0 } },
  { id: 'rise', label: 'Rising', title: 'Screenshots rising from the bottom edge; their tops stay in the safe area', set: { textPosition: 'left', arrangement: 'rise', tilt: 0 } },
  { id: 'row', label: 'Row', title: 'Text beside a straight row of screenshots', set: { textPosition: 'left', arrangement: 'row', tilt: 0 } },
  { id: 'tilted', label: 'Tilted', title: 'Text beside a row of turned screenshots', set: { textPosition: 'left', arrangement: 'row', tilt: -12 } },
  { id: 'shots', label: 'Shots only', title: 'A row of screenshots, no text', set: { textPosition: 'none', arrangement: 'row', tilt: 0 } },
];

/** The ready-made layout a creative matches, if any. */
export function layoutOf(c: Creative): string | null {
  const tilted = Math.abs(c.tilt) >= 4;
  const hit = CREATIVE_LAYOUTS.find(
    (l) => l.set.textPosition === c.textPosition && l.set.arrangement === c.arrangement && (l.set.tilt !== 0) === tilted,
  );
  return hit?.id ?? null;
}

/**
 * Previews of how devices crop the assets. APPROXIMATIONS, not Apple's numbers: Apple publishes only the
 * canvas and the "art safe area" (the source at the top of this file) and says the header is "cropped
 * differently on iPhone, iPad and Mac". The safe area is what survives every crop, so each crop here is
 * centered and contains it: iPhone shows a narrow, full-height slice just wider than the safe area, iPad a
 * wider and shorter one, Mac nearly the full width and the shortest. The search results asset is shown in a
 * result card at a centered 16:9 crop that holds its safe area (narrower on iPhone than on iPad).
 * Sizes are fractions of the canvas, so they work at any export size.
 */
export interface CreativeCrop {
  label: string;
  w: number;
  h: number;
}
export const PREVIEW_CROPS: Record<CreativeId, CreativeCrop[]> = {
  header: [
    { label: 'iPhone', w: 1811 / 3840, h: 1 },
    { label: 'iPad', w: 2880 / 3840, h: 1157 / 1646 },
    { label: 'Mac', w: 1, h: 992 / 1646 },
  ],
  search: [
    { label: 'iPhone', w: 2560 / 3840, h: 1440 / 2560 },
    { label: 'iPad', w: 1, h: 2160 / 2560 },
  ],
};

/** A crop as a pixel rectangle on a W × H canvas, centered. */
export function cropRect(crop: CreativeCrop, W: number, H: number) {
  const w = crop.w * W;
  const h = crop.h * H;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

/**
 * "Set up": fills both assets from what the app already has, deterministically. Words already written stay;
 * empty ones come from the first slide's headline, the app's subtitle or its name. Screenshots are picked
 * from the slides (iPhone first), colors come from Style, each asset gets a layout that suits its shape,
 * and both are turned on for export. Returns a patch for `app.creatives`.
 */
export function setupCreatives(app: App): Record<CreativeId, Partial<Creative>> {
  const one = (s: string) => s.trim();
  const slideHeadline = app.slides.map((s) => one(s.headline)).find(Boolean) ?? '';
  const subtitle = one(app.subtitle ?? '');
  const name = one(app.name ?? '');
  // The device with screenshots to show: iPhone when there are any, else the first that has some.
  const has = (d: DeviceId) => app.slides.some((s) => s.shots[d] && app.assets[s.shots[d]!]);
  const device = (['iphone', ...DEVICE_IDS] as DeviceId[]).find(has) ?? null;
  const picks: CreativeShot[] = device
    ? app.slides.filter((s) => s.shots[device] && app.assets[s.shots[device]!]).map((s) => ({ slideId: s.id, device }))
    : [];
  const phone = device === 'iphone' || device === 'duo' || device === null;
  const look = (id: CreativeId): Partial<Creative> => {
    const fresh = newCreative(id);
    const keep = creativeOf(app, id);
    return {
      ...lookOf(fresh),
      enabled: true,
      lockup: true,
      shotScale: fresh.shotScale,
      size: keep.size,
      background: null,
      linked: false,
    };
  };
  const header = creativeOf(app, 'header');
  const search = creativeOf(app, 'search');
  const headerHeadline = header.headline.trim() ? header.headline : slideHeadline || subtitle || name;
  // Search must say what the app does; the App Store subtitle usually does exactly that.
  const searchHeadline = search.headline.trim() ? search.headline : subtitle || slideHeadline || name;
  return {
    header: {
      ...look('header'),
      // Phones fit either side of centered text; wide iPad and Mac screenshots read better as one large device.
      ...(phone ? { textPosition: 'center', arrangement: 'fan' } : { textPosition: 'left', arrangement: 'hero' }),
      headline: headerHeadline,
      subtitle: header.subtitle.trim() ? header.subtitle : headerHeadline !== subtitle && subtitle ? subtitle : '',
      shots: picks.slice(0, phone ? 2 : 1),
    },
    search: {
      ...look('search'),
      // Show the real interface: text beside two or three screenshots.
      ...(phone ? { textPosition: 'left', arrangement: 'fan' } : { textPosition: 'left', arrangement: 'hero' }),
      headline: searchHeadline,
      subtitle: search.subtitle,
      shots: picks.slice(0, phone ? 3 : 1),
    },
  };
}

/** Screenshots a creative shows: its own picks, or the first slides that have an iPhone screenshot. */
export function creativeShots(app: App, c: Creative): (CreativeShot & { assetId: string })[] {
  const picked = c.shots?.length
    ? c.shots
    : app.slides
        .filter((s) => s.shots.iphone)
        .slice(0, c.textPosition === 'center' ? 2 : 3)
        .map((s) => ({ slideId: s.id, device: 'iphone' as const }));
  return picked
    .map((p) => ({ ...p, assetId: app.slides.find((s) => s.id === p.slideId)?.shots[p.device] ?? '' }))
    .filter((p) => p.assetId && app.assets[p.assetId]);
}
