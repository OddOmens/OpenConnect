// Marketing promo cards: Launch, What's New, Screenshots, Features, App Store Page, Loved By,
// Reviews, Review Highlight, Top Rated, Milestone, Download, Full Screen, How It Works, Versus,
// Notifications, Screen Wall and Price Tag. Unlike the
// stats cards these are made to sell the app, so they come in several styles and an accent
// colour, and their wording can be overridden.

import type { PromoFormatId, PromoNumberId, PromoStyleId, PromoTemplateId, PromoTypeId } from '@/lib/prefs';
import { badgeOf, milestoneOf, pickMilestone, roundedPlus, type BadgeFigure, type BadgeId, type MilestoneFacts, type MilestoneId } from '@/lib/milestones';
import { defaultCopy, defaultHighlight, featureList, noteBullets, numberLine, type PromoData } from '@/lib/marketing';
import { DottedWorld, Icon, STAR_PATH, STAR_COLOR, WORLD_H, WORLD_W, fmtCompact, fmtDay } from './kit';
import { TERRITORIES, TERRITORY_BY_CODE } from '@/lib/territories';
import { phoneShadow } from './backdrop';

export const PROMO_SIZES: Record<PromoFormatId, { width: number; height: number }> = {
  '1x1': { width: 1080, height: 1080 },
  '4x5': { width: 1080, height: 1350 },
  '9x16': { width: 1080, height: 1920 },
  '16x9': { width: 1920, height: 1080 },
};

export interface PromoOptions {
  template: PromoTemplateId;
  style: PromoStyleId;
  accent: string;
  type: PromoTypeId;
  format: PromoFormatId;
  frameColor: string;  // iPhone frame
  showBadge: boolean;
  showRating: boolean;
  numbers: PromoNumberId[]; // downloads / countries / price: which may show (chips, laurels, figures)
  headline?: string;
  tagline?: string;
  cta?: string;
  notes?: string;
  eyebrow?: string;    // the small capitals line, in place of the template's own
  figure?: string;     // the big number, in place of the one worked out (Big Number, Milestone, Top Rated)
  figureLabel?: string; // the words under it (Milestone, Top Rated)
  milestone?: MilestoneId; // Milestone: what it celebrates; Big Number / Top Rated: what the figure shows
  badges?: BadgeId[];  // the card's own badges, in order (else Rating + Numbers)
  quotes?: number[];   // Reviews: which of data.quotes, the first in front
  reviewCount?: 1 | 3; // Reviews: one review, or three fanned out
  review?: string;     // Review Highlight / Quote Hook: the review's id (else the default one)
  layer?: LayerId;     // video: draw only this part of the card (see Part)
}

/**
 * The parts an animated card is split into: each is drawn alone on a transparent card (the
 * background alone for 'bg'), in the same place, and video.ts moves them. Unanimated templates
 * never set a layer.
 */
export const LAYERS = ['bg', 'brand', 'head', 'extra', 'sub', 'phone3', 'phone2', 'phone1'] as const;
export type LayerId = (typeof LAYERS)[number];

/** The app's images, inlined by the route before rendering. */
export interface PromoImages {
  icon: string | null;
  screenshots: { src: string; ratio: number }[];
  backdrop?: string | null; // Aura / Ink: the mesh of colour behind everything
  grain?: string | null;    // film grain over the background
}

// --- Colour ----------------------------------------------------------------------------

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (hex: string, to: string, t: number) => {
  const a = rgb(hex);
  const b = rgb(to);
  return toHex(a.map((v, i) => v + (b[i] - v) * t));
};
const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${a})`;
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

interface Palette {
  background: string;   // backgroundColor
  image?: string;       // backgroundImage (gradients)
  fg: string;
  muted: string;
  accent: string;       // eyebrows, checkmarks, highlights
  onAccent: string;     // drawn on top of accent
  surface: string;      // cards and chips
  border: string;
  badgeBg: string;
  badgeFg: string;
  frame: string;        // iPhone frame (metal) colour
  highlight: string;    // *accent words* in headlines
  marker?: string;      // …drawn on a block of this colour instead (Gradient, Bold)
  grain: number;        // film grain opacity (0 = none)
  serif: boolean;       // headline type
  backdropSrc?: string | null; // pictures behind everything (PromoImages)
  grainSrc?: string | null;
  layer?: LayerId;
}

/** Hides a part when one layer is being drawn (video). Same layout either way. */
const vis = (p: Palette, id: LayerId): React.CSSProperties => (p.layer && p.layer !== id ? { opacity: 0 } : {});

/** A wrapper that's one layer of an animated card. `wide` stretches it across its column. */
function Part({ id, p, children, wide = false }: { id: LayerId; p: Palette; children: React.ReactNode; wide?: boolean }) {
  return <div style={{ display: 'flex', flexShrink: 0, ...(wide ? { alignSelf: 'stretch', justifyContent: 'center' } : {}), ...vis(p, id) }}>{children}</div>;
}

function palette(style: PromoStyleId, accent: string, frame: string, type: PromoTypeId = 'sans'): Palette {
  const c = colours(style, accent);
  const serif = type === 'serif';
  const extra: Pick<Palette, 'highlight' | 'marker' | 'grain'> = (() => {
    switch (style) {
      case 'aura': return { highlight: mix(accent, '#000000', 0.12), grain: 0.05 };
      case 'ink': return { highlight: mix(accent, '#ffffff', 0.3), grain: 0.07 };
      case 'gradient': return serif ? { highlight: '#ffffff', grain: 0.06 } : { highlight: mix(accent, '#000000', 0.25), marker: '#ffffff', grain: 0.06 };
      case 'bold': return serif ? { highlight: c.fg, grain: 0.05 } : { highlight: accent, marker: c.fg, grain: 0.05 };
      case 'glow': return { highlight: mix(accent, '#ffffff', 0.3), grain: 0.06 };
      case 'light': return { highlight: mix(accent, '#000000', 0.12), grain: 0 };
      default: return { highlight: accent, grain: 0 };
    }
  })();
  return { ...c, ...extra, frame, serif };
}

function colours(style: PromoStyleId, accent: string): Omit<Palette, 'frame' | 'highlight' | 'marker' | 'grain' | 'serif'> {
  switch (style) {
    case 'aura': // soft mesh of the accent on warm white (the backdrop image)
      return {
        background: '#f6f5f4', fg: '#0b0b0f', muted: '#3f3f46', accent: mix(accent, '#000000', 0.12), onAccent: '#ffffff',
        surface: 'rgba(255,255,255,0.62)', border: 'rgba(0,0,0,0.08)', badgeBg: '#0b0b0f', badgeFg: '#ffffff',
      };
    case 'ink': // near-black with the accent glowing up from below (the backdrop image)
      return {
        background: '#07070a', fg: '#fafafa', muted: 'rgba(250,250,250,0.66)', accent: mix(accent, '#ffffff', 0.3), onAccent: '#09090b',
        surface: 'rgba(255,255,255,0.07)', border: 'rgba(255,255,255,0.12)', badgeBg: '#fafafa', badgeFg: '#09090b',
      };
    case 'light':
      return {
        background: '#fafafa', image: `linear-gradient(180deg, #ffffff 0%, ${mix(accent, '#ffffff', 0.9)} 100%)`,
        fg: '#09090b', muted: '#52525b', accent: mix(accent, '#000000', 0.08), onAccent: '#ffffff', surface: '#ffffff', border: '#e4e4e7',
        badgeBg: '#09090b', badgeFg: '#ffffff',
      };
    case 'gradient':
      return {
        background: accent, image: `linear-gradient(155deg, ${mix(accent, '#000000', 0.55)} 0%, ${accent} 55%, ${mix(accent, '#ffffff', 0.3)} 100%)`,
        fg: '#ffffff', muted: 'rgba(255,255,255,0.78)', accent: '#ffffff', onAccent: mix(accent, '#000000', 0.2), surface: 'rgba(255,255,255,0.13)', border: 'rgba(255,255,255,0.24)',
        badgeBg: '#000000', badgeFg: '#ffffff',
      };
    case 'bold': {
      const dark = luminance(accent) > 0.3; // light accents (amber, cyan) need dark text
      return {
        background: accent,
        fg: dark ? '#0a0a0a' : '#ffffff', muted: dark ? 'rgba(0,0,0,0.68)' : 'rgba(255,255,255,0.82)', accent: dark ? '#0a0a0a' : '#ffffff', onAccent: accent,
        surface: dark ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.14)', border: dark ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.28)',
        badgeBg: dark ? '#0a0a0a' : '#ffffff', badgeFg: dark ? '#ffffff' : '#0a0a0a',
      };
    }
    case 'glow':
      return {
        background: '#050507', image: `radial-gradient(circle at 50% 50%, ${rgba(accent, 0.55)} 0%, ${rgba(accent, 0.12)} 45%, rgba(5,5,7,0) 75%)`,
        fg: '#fafafa', muted: '#a1a1aa', accent: mix(accent, '#ffffff', 0.25), onAccent: '#09090b', surface: 'rgba(255,255,255,0.05)', border: 'rgba(255,255,255,0.12)',
        badgeBg: '#fafafa', badgeFg: '#09090b',
      };
    default: // studio: the dashboard's own dark look
      return {
        background: '#09090b', fg: '#fafafa', muted: '#a1a1aa', accent, onAccent: '#ffffff', surface: '#0e0e11', border: '#27272a',
        badgeBg: '#fafafa', badgeFg: '#09090b',
      };
  }
}

// --- Pieces ----------------------------------------------------------------------------

/** Headline text without its *accent word* markers. */
export const unmark = (text: string) => text.replace(/\*/g, '');

/** "Meet *Afternoon*" → [["Meet ", false], ["Afternoon", true]]. An unclosed * runs to the end. */
function marked(text: string): [string, boolean][] {
  return text.split('*').map((part, i) => [part, i % 2 === 1] as [string, boolean]).filter(([t]) => t);
}

// Headline type is set tight (negative tracking): a character is about half an em wide.
const HEAD_EM = 0.54;

/**
 * Headline size that shrinks for longer lines, and further until it fits `width`: each line typed
 * with a break stays on one line, and text without breaks wraps to at most `clamp` lines.
 */
const headlineSize = (raw: string, base: number, width: number, clamp: number, long = false) => {
  const text = unmark(raw);
  const lines = text.split('\n');
  const n = Math.max(...lines.map((l) => l.length));
  // `long`: a sentence meant to wrap (Hook) keeps its size and only shrinks to fit its lines.
  const size = long ? base : n > 48 ? base * 0.68 : n > 30 ? base * 0.8 : n > 18 ? base * 0.9 : base;
  // Short accent phrases never break (headlineUnits), so they count as one word.
  const longestWord = Math.max(...headlineUnits(raw, Math.floor((width * 0.8) / (base * HEAD_EM))).map((u) => (u ? u.pieces.reduce((n, [t]) => n + t.length, 0) : 0)));
  const fits = (fs: number) =>
    longestWord * fs * HEAD_EM <= width &&
    (lines.length > 1 ? n * fs * HEAD_EM <= width : Math.ceil((n * fs * HEAD_EM * 1.08) / width) <= clamp);
  let fs = size;
  while (fs > base * 0.5 && !fits(fs)) fs *= 0.95;
  return Math.round(fs);
};

// --- Fitting text into the card ----------------------------------------------------------
// satori can't measure before laying out, so blocks are sized from their text: lines at about
// half an em per character (a little generous, so estimates err towards "taller").

/** Lines `text` takes at `fontPx` in `widthPx`, at most `clamp`. Line breaks start new lines. */
function textLines(text: string, fontPx: number, widthPx: number, clamp: number) {
  const perLine = Math.max(1, Math.floor(widthPx / (fontPx * 0.53)));
  const lines = text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
  return Math.min(clamp, lines);
}

/** Height of a headline block (see Headline). */
const headlineHeight = (raw: string, size: number, widthPx: number, clamp: number, long = false) => {
  const text = unmark(raw);
  const fs = headlineSize(text, size, widthPx, clamp, long);
  // Headline type is set tight (negative tracking), so it runs narrower than body text.
  return textLines(text, fs * 0.82, widthPx, clamp) * fs * 1.05;
};

/** The leading items whose heights (plus gaps) fit in `budget`; always at least `min`. */
function fitting<T>(items: T[], height: (item: T) => number, gap: number, budget: number, min = 0) {
  const out: T[] = [];
  let used = 0;
  for (const item of items) {
    const h = height(item) + (out.length ? gap : 0);
    if (used + h > budget && out.length >= min) break;
    out.push(item);
    used += h;
  }
  return out;
}

function AppIcon({ src, size, p }: { src: string | null; size: number; p: Palette }) {
  const radius = Math.round(size * 0.225);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img src={src} width={size} height={size} style={{ borderRadius: radius }} />
  ) : (
    <div style={{ display: 'flex', width: size, height: size, borderRadius: radius, background: p.surface, border: `2px solid ${p.border}` }} />
  );
}

function Eyebrow({ children, p, size = 24, center = false }: { children: React.ReactNode; p: Palette; size?: number; center?: boolean }) {
  return (
    <div style={{ display: 'flex', flexShrink: 0, alignSelf: center ? 'center' : 'flex-start', alignItems: 'center', gap: 10, padding: `${size * 0.45}px ${size * 1.05}px`, borderRadius: 999, background: p.surface, border: `2px solid ${p.border}`, color: p.accent, fontSize: size, fontWeight: 600, letterSpacing: size * 0.12 }}>
      {children}
    </div>
  );
}

function StarRow({ rating, size, gap = 6, empty }: { rating: number; size: number; gap?: number; empty: string }) {
  const width = size * 5 + gap * 4;
  const clip = Math.floor(rating) * (size + gap) + (rating % 1) * size;
  const row = (fill: string) =>
    [0, 1, 2, 3, 4].map((i) => <path key={i} d={STAR_PATH} fill={fill} transform={`translate(${i * (size + gap)} 0) scale(${size / 24})`} />);
  return (
    <svg width={width} height={size} viewBox={`0 0 ${width} ${size}`}>
      <defs>
        <clipPath id={`promo-stars-${size}`}>
          <rect x="0" y="0" width={clip} height={size} />
        </clipPath>
      </defs>
      {row(empty)}
      <g clipPath={`url(#promo-stars-${size})`}>{row(STAR_COLOR)}</g>
    </svg>
  );
}

// The Apple mark, as on Apple's "Download on the App Store" badge.
const APPLE_PATH =
  'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701';

function AppleMark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d={APPLE_PATH} fill={color} />
    </svg>
  );
}

/** "Download on the App Store" badge (or the custom call to action). */
function Badge({ p, scale = 1, cta }: { p: Palette; scale?: number; cta?: string }) {
  const h = 96 * scale;
  return (
    <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: 16 * scale, height: h, padding: `0 ${36 * scale}px 0 ${28 * scale}px`, borderRadius: h * 0.24, background: p.badgeBg, color: p.badgeFg }}>
      {cta ? <Icon name="download" size={40 * scale} color={p.badgeFg} /> : <AppleMark size={46 * scale} color={p.badgeFg} />}
      {cta ? (
        <div style={{ display: 'flex', fontSize: 36 * scale, fontWeight: 600, letterSpacing: -0.5 }}>{cta}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
          <div style={{ display: 'flex', fontSize: 20 * scale, fontWeight: 400, opacity: 0.85 }}>Download on the</div>
          <div style={{ display: 'flex', fontSize: 38 * scale, fontWeight: 600, letterSpacing: -0.8 }}>App Store</div>
        </div>
      )}
    </div>
  );
}

function Chip({ children, p, size = 26 }: { children: React.ReactNode; p: Palette; size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.4, height: size * 2.3, padding: `0 ${size * 0.9}px`, borderRadius: size * 1.15, background: p.surface, border: `2px solid ${p.border}`, fontSize: size, fontWeight: 600, color: p.fg }}>
      {children}
    </div>
  );
}

// Release notes and features wrap to this many lines before they're shortened.
const ITEM_LINES = 3;

/** A tick in an accent circle and its line of text: release notes and features. */
function CheckItem({ text, size, p }: { text: string; size: number; p: Palette }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 22 }}>
      <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', justifyContent: 'center', width: size * 1.25, height: size * 1.25, marginTop: size * 0.06, borderRadius: size, background: p.accent }}>
        <svg width={size * 0.8} height={size * 0.8} viewBox="0 0 24 24" fill="none" stroke={p.onAccent} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </div>
      <div style={{ display: 'block', flex: 1, fontSize: size, lineHeight: 1.35, lineClamp: ITEM_LINES }}>{text}</div>
    </div>
  );
}

function StarGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d={STAR_PATH} fill={STAR_COLOR} />
    </svg>
  );
}

/** A big figure's text, its ★ drawn as a star (the card font has none). */
function figureText(value: string, size: number): React.ReactNode {
  if (!value.includes('★')) return value;
  return value.split('★').flatMap((part, i) => [
    ...(i ? [<div key={`s${i}`} style={{ display: 'flex', margin: `0 ${size * 0.03}px` }}><StarGlyph size={Math.round(size * 0.7)} /></div>] : []),
    ...(part ? [<span key={`t${i}`}>{part}</span>] : []),
  ]);
}

// The studio's iPhone (studio/src/render/SlideView.tsx, HARDWARE.iphone), as fractions of the
// frame's outer width: metal rim in the frame colour, black glass bezel, screen corner radius.
const IPHONE = { rim: 0.009, bezel: 0.026, screenRadius: 0.135 };

/** Lighter or darker version of a hex colour (amount -1…1), for the metal's highlights. */
const shade = (hex: string, amount: number) => (amount >= 0 ? mix(hex, '#ffffff', amount) : mix(hex, '#000000', -amount));

/** A screenshot in an iPhone: Dynamic Island, side buttons and a metal rim in the frame colour. */
function Phone({ shot, width, p, rotate = 0, offsetY = 0, shadow = false }: { shot: { src: string; ratio: number }; width: number; p: Palette; rotate?: number; offsetY?: number; shadow?: boolean }) {
  const rim = IPHONE.rim * width;
  const bezel = IPHONE.bezel * width;
  const screenW = width - 2 * (rim + bezel);
  const screenH = screenW * shot.ratio;
  const screenR = IPHONE.screenRadius * screenW;
  const body = p.frame;
  const metal = `linear-gradient(135deg, ${shade(body, 0.35)} 0%, ${body} 18%, ${shade(body, -0.25)} 50%, ${body} 82%, ${shade(body, 0.3)} 100%)`;
  const height = screenH + 2 * (rim + bezel);
  const shadowSrc = shadow ? phoneShadow(height / width) : null;
  const button = (side: 'left' | 'right', top: number, h: number) => (
    <div style={{ display: 'flex', position: 'absolute', [side]: -rim * 0.9, top: top * height, height: h * height, width: rim * 1.2, borderRadius: rim, backgroundImage: metal }} />
  );
  return (
    <div style={{ display: 'flex', position: 'relative', flexShrink: 0, marginTop: offsetY, ...(rotate ? { transform: `rotate(${rotate}deg)` } : {}) }}>
      {shadowSrc && (
        // Painted first, so it's under the phone: the blurred shape, a little lower than the phone.
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={shadowSrc} width={width * 1.8} height={height + width * 0.8} style={{ position: 'absolute', left: -width * 0.4, top: -width * 0.33, width: width * 1.8, height: height + width * 0.8, opacity: 0.45 }} />
      )}
      <div style={{ display: 'flex', position: 'relative', width, padding: rim, backgroundImage: metal, borderRadius: screenR + bezel + rim }}>
        {button('left', 0.17, 0.035)}
        {button('left', 0.235, 0.065)}
        {button('left', 0.315, 0.065)}
        {button('right', 0.265, 0.1)}
        <div style={{ display: 'flex', position: 'relative', padding: bezel, background: '#050505', borderRadius: screenR + bezel }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={shot.src} width={screenW} height={screenH} style={{ borderRadius: screenR }} />
          <div style={{ display: 'flex', position: 'absolute', left: bezel + screenW * 0.345, top: bezel + screenW * 0.027, width: screenW * 0.31, height: screenW * 0.09, borderRadius: screenW, background: '#000000' }} />
        </div>
      </div>
    </div>
  );
}

/** Up to three phones fanned out, the first in front (painted last: satori has no z-index). */
function PhoneFan({ shots, width, p }: { shots: PromoImages['screenshots']; width: number; p: Palette }) {
  const pick = shots.slice(0, 3);
  if (pick.length === 1) return <div style={{ display: 'flex', ...vis(p, 'phone1') }}><Phone shot={pick[0]} width={width} p={p} shadow /></div>;
  const side = Math.round(width * 0.82);
  const tuck = Math.round(side * 0.72); // how far a side phone sticks out past the middle one
  const drop = Math.round(width * 0.12);
  const h = (w: number, ratio: number) => w * (ratio + 0.07);
  const total = pick.length === 3 ? width + tuck * 2 : width + tuck;
  const height = Math.max(h(width, pick[0].ratio), drop + h(side, pick[1].ratio));
  return (
    <div style={{ display: 'flex', position: 'relative', width: total, height }}>
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: drop, ...vis(p, 'phone2') }}>
        <Phone shot={pick[1]} width={side} p={p} rotate={-7} />
      </div>
      {pick[2] && (
        <div style={{ display: 'flex', position: 'absolute', left: total - side, top: drop, ...vis(p, 'phone3') }}>
          <Phone shot={pick[2]} width={side} p={p} rotate={7} />
        </div>
      )}
      <div style={{ display: 'flex', position: 'absolute', left: pick.length === 3 ? tuck : total - width, top: 0, ...vis(p, 'phone1') }}>
        <Phone shot={pick[0]} width={width} p={p} shadow />
      </div>
    </div>
  );
}

/**
 * The card: background colour or gradient, the style's backdrop picture and film grain (painted
 * first: satori has no z-index), then the content.
 */
function Canvas({ format, p, pad, children, row = false }: { format: PromoFormatId; p: Palette; pad: number | string; children: React.ReactNode; row?: boolean }) {
  const { width, height } = PROMO_SIZES[format];
  return (
    <div
      style={{
        display: 'flex', flexDirection: row ? 'row' : 'column', width, height, padding: pad, overflow: 'hidden',
        ...(p.layer && p.layer !== 'bg' ? {} : { backgroundColor: p.background, ...(p.image && !p.backdropSrc ? { backgroundImage: p.image } : {}) }),
        color: p.fg, fontFamily: 'Inter', position: 'relative',
      }}
    >
      {p.layer && p.layer !== 'bg' ? null : p.backdropSrc && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={p.backdropSrc} width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, width, height }} />
      )}
      {(!p.layer || p.layer === 'bg') && p.grainSrc && p.grain > 0 && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={p.grainSrc} width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, width, height, opacity: p.grain }} />
      )}
      {children}
    </div>
  );
}

/** Icon and name on one line, for footers and small headers. */
function AppLine({ data, icon, p, size = 72 }: { data: PromoData; icon: string | null; p: Palette; size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.3, minWidth: 0 }}>
      <AppIcon src={icon} size={size} p={p} />
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={{ display: 'flex', fontSize: size * 0.44, fontWeight: 600, letterSpacing: -0.6 }}>{data.name}</div>
        {data.listing?.genre && <div style={{ display: 'flex', fontSize: size * 0.3, color: p.muted }}>{data.listing.genre}</div>}
      </div>
    </div>
  );
}

/** `width` is the room it has: it shrinks to fit rather than being cut short. */
type Piece = [string, boolean]; // text, accent

/**
 * A headline as wrap units: each is one word, or a short accent phrase kept whole so its marker
 * is one block, with any punctuation that touches it. null marks a typed line break.
 */
function headlineUnits(text: string, maxChars = 22): ({ pieces: Piece[]; space: boolean } | null)[] {
  const units: ({ pieces: Piece[]; space: boolean } | null)[] = [];
  let cur: Piece[] = [];
  const flush = (space: boolean) => {
    if (cur.length) units.push({ pieces: cur, space });
    cur = [];
  };
  const add = (t: string, accent: boolean) => {
    const last = cur[cur.length - 1];
    if (last && last[1] === accent) last[0] += t;
    else cur.push([t, accent]);
  };
  for (const [part, accent] of marked(text)) {
    const keep = accent && part.trim().length <= Math.min(22, maxChars); // short accent phrases never break inside
    for (const ch of part) {
      if (ch === '\n') {
        flush(false);
        units.push(null);
      } else if (ch === ' ' && !keep) {
        flush(true);
      } else {
        add(ch, accent);
      }
    }
  }
  flush(false);
  return units;
}

/**
 * The card's big line. *Words in stars* are the accent: in the highlight colour (Sans), on a
 * marker block (Sans on Gradient and Bold), or in italic (Serif). Laid out as wrapping words
 * (satori has no inline runs of mixed style); `lines` is kept by headlineSize shrinking the type.
 */
function Headline({ text, size, width, p, align = 'left', lines = 3, color, long = false }: { text: string; size: number; width: number; p: Palette; align?: 'left' | 'center'; lines?: number; color?: string; long?: boolean }) {
  const base = headlineSize(text, size, width, lines, long);
  // The serif is narrower and lighter, so it's set larger to carry the same weight.
  const fs = p.serif ? Math.round(base * 1.14) : base;
  const lh = p.serif ? 1.02 : 1.06;
  const space = fs * (p.serif ? 0.24 : 0.22);
  const pad = Math.round(fs * 0.1);
  const piece = ([t, accent]: Piece, i: number) =>
    !accent ? (
      <span key={i} style={{ whiteSpace: 'pre' }}>{t}</span>
    ) : p.serif ? (
      <span key={i} style={{ whiteSpace: 'pre', fontStyle: 'italic', color: p.highlight }}>{t}</span>
    ) : p.marker ? (
      <span key={i} style={{ whiteSpace: 'pre', color: p.highlight, backgroundColor: p.marker, padding: `0 ${pad}px`, margin: `0 ${pad * 0.4}px`, borderRadius: Math.round(fs * 0.14) }}>{t}</span>
    ) : (
      <span key={i} style={{ whiteSpace: 'pre', color: p.highlight }}>{t}</span>
    );
  return (
    <div
      style={{
        display: 'flex', flexWrap: 'wrap', flexShrink: 0, width, justifyContent: align === 'center' ? 'center' : 'flex-start', alignItems: 'baseline',
        fontSize: fs, lineHeight: lh, color: color ?? p.fg,
        ...(p.serif ? { fontFamily: 'Serif', fontWeight: 400, letterSpacing: -fs * 0.015 } : { fontWeight: 800, letterSpacing: -fs * 0.035 }),
      }}
    >
      {headlineUnits(text, Math.floor((width * 0.8) / (base * HEAD_EM))).map((u, i) =>
        u === null ? (
          <div key={i} style={{ display: 'flex', flexBasis: '100%', height: 0 }} />
        ) : (
          <div key={i} style={{ display: 'flex', marginRight: u.space ? space : 0 }}>{u.pieces.map(piece)}</div>
        ),
      )}
    </div>
  );
}

function Tagline({ text, size, p, align = 'left', lines = 3 }: { text: string; size: number; p: Palette; align?: 'left' | 'center'; lines?: number }) {
  if (!text) return null;
  return <div style={{ display: 'block', fontSize: size, lineHeight: 1.35, color: p.muted, textAlign: align, lineClamp: lines }}>{text}</div>;
}

/** Downloads rounded down to a brag-worthy figure: 12,345 → "12K+". */
const downloadsLabel = (n: number) => roundedPlus(n);

/** True when the card may show that number (the Numbers setting). */
const shows = (o: PromoOptions, n: PromoNumberId) => o.numbers.includes(n);

/** The app's downloads label, when the card shows downloads. */
const dlShown = (data: PromoData, o: PromoOptions) => (shows(o, 'downloads') ? downloadsLabel(data.downloads) : null);
const countriesShown = (data: PromoData, o: PromoOptions) => shows(o, 'countries') && data.countries > 1;

/** The card's own badges, when it picked some (those the app has figures for). */
function ownBadges(data: PromoData, o: PromoOptions): BadgeFigure[] | null {
  if (!o.badges?.length) return null;
  const f = { ...milestoneFacts(data), price: data.listing?.price || null, genre: data.listing?.genre ?? null };
  return o.badges.map((id) => badgeOf(id, f)).filter((b): b is BadgeFigure => !!b);
}

export const milestoneFacts = (data: PromoData): MilestoneFacts => ({
  downloads: data.downloads,
  rating: data.rating,
  ratingCount: data.ratingCount,
  reviews: data.reviews.length,
  countries: data.countries,
  released: data.listing?.released ?? null,
  version: data.listing?.version ?? null,
});

function StatChips({ data, p, o, size, center = false }: { data: PromoData; p: Palette; o: PromoOptions; size: number; center?: boolean }) {
  const own = ownBadges(data, o);
  if (own) {
    if (!own.length) return null;
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: size * 0.5, justifyContent: center ? 'center' : 'flex-start' }}>
        {own.map((b) => <Chip key={b.id} p={p} size={size}>{b.stars != null && <StarGlyph size={size * 1.05} />}{b.chip}</Chip>)}
      </div>
    );
  }
  const dl = dlShown(data, o);
  const chips: React.ReactNode[] = [];
  if (o.showRating && data.rating != null && data.ratingCount > 0) chips.push(<Chip key="r" p={p} size={size}><StarGlyph size={size * 1.05} />{data.rating.toFixed(1)}</Chip>);
  if (dl) chips.push(<Chip key="d" p={p} size={size}>{dl} downloads</Chip>);
  if (countriesShown(data, o)) chips.push(<Chip key="c" p={p} size={size}>{data.countries} countries</Chip>);
  if (shows(o, 'price') && data.listing?.price) chips.push(<Chip key="p" p={p} size={size}>{data.listing.price}</Chip>);
  if (!chips.length) return null;
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: size * 0.5, justifyContent: center ? 'center' : 'flex-start' }}>{chips}</div>;
}

/** One branch of a laurel, standing up and bowing outwards; `mirror` for the right-hand one. */
function LaurelBranch({ height, color, mirror = false }: { height: number; color: string; mirror?: boolean }) {
  const P = [[34, 98], [-2, 56], [22, 3]];
  const at = (t: number) => [0, 1].map((k) => (1 - t) ** 2 * P[0][k] + 2 * (1 - t) * t * P[1][k] + t * t * P[2][k]);
  const tan = (t: number) => [0, 1].map((k) => 2 * (1 - t) * (P[1][k] - P[0][k]) + 2 * t * (P[2][k] - P[1][k]));
  const angle = (t: number) => {
    const [dx, dy] = tan(t);
    return (Math.atan2(dx, -dy) * 180) / Math.PI;
  };
  const leaf = (len: number, w: number) => `M0,0 C${w},${-len * 0.25} ${w * 0.9},${-len * 0.8} 0,${-len} C${-w * 0.9},${-len * 0.8} ${-w},${-len * 0.25} 0,0 Z`;
  const leaves: string[] = [];
  const N = 6;
  for (let i = 0; i < N; i++) {
    const t = 0.04 + (i / (N - 1)) * 0.8;
    const [x, y] = at(t);
    const len = 26 - i * 1.6;
    leaves.push(`<path d="${leaf(len, len * 0.3)}" transform="translate(${x} ${y}) rotate(${angle(t) - 48})"/>`);
    leaves.push(`<path d="${leaf(len * 0.8, len * 0.27)}" transform="translate(${x} ${y}) rotate(${angle(t) + 40})"/>`);
  }
  const [tx, ty] = at(0.9);
  leaves.push(`<path d="${leaf(20, 6)}" transform="translate(${tx} ${ty}) rotate(${angle(0.9)})"/>`);
  const w = Math.round(height * (62 / 114));
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -10 62 114" width="${w}" height="${height}">` +
    `<g fill="${color}"${mirror ? ' transform="translate(34 0) scale(-1 1)"' : ''}>` +
    `<path d="M${P[0].join(',')} Q${P[1].join(',')} ${P[2].join(',')}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>${leaves.join('')}</g></svg>`;
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`} width={w} height={height} />;
}

/** True when the app has any number Proof would show. */
const hasProof = (data: PromoData, o: PromoOptions) =>
  ownBadges(data, o)?.length ? true : o.badges?.length ? false :
  (o.showRating && data.rating != null && data.ratingCount >= 3 && data.rating >= 4) || !!dlShown(data, o) || countriesShown(data, o);

/**
 * Social proof between two laurel branches, as on award-winning App Store pages: the rating,
 * downloads and countries, whichever the app has.
 */
function Proof({ data, o, p, size, center = false, max = 3 }: { data: PromoData; o: PromoOptions; p: Palette; size: number; center?: boolean; max?: number }) {
  const items: { top: string; bottom: React.ReactNode }[] = [];
  const own = ownBadges(data, o);
  if (own) {
    for (const b of own) {
      items.push({
        top: b.value,
        bottom: b.stars != null ? <StarRow rating={b.stars} size={Math.round(size * 0.36)} gap={Math.max(1, Math.round(size * 0.04))} empty={p.border} /> : b.label,
      });
    }
  } else if (o.showRating && data.rating != null && data.ratingCount >= 3 && data.rating >= 4) {
    items.push({ top: data.rating.toFixed(1), bottom: <StarRow rating={data.rating} size={Math.round(size * 0.36)} gap={Math.max(1, Math.round(size * 0.04))} empty={p.border} /> });
  }
  const dl = own ? null : dlShown(data, o);
  if (dl) items.push({ top: dl, bottom: 'downloads' });
  if (!own && countriesShown(data, o)) items.push({ top: String(data.countries), bottom: 'countries' });
  if (!items.length) return null;
  const laurel = Math.round(size * 1.75);
  return (
    <div style={{ display: 'flex', flexShrink: 0, gap: size * 0.55, justifyContent: center ? 'center' : 'flex-start' }}>
      {items.slice(0, max).map((it, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: size * 0.08 }}>
          <LaurelBranch height={laurel} color={p.fg} />
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: size * 0.06, color: p.fg }}>
            <div style={{ display: 'flex', fontSize: size, fontWeight: 800, letterSpacing: -size * 0.03, lineHeight: 1 }}>{it.top}</div>
            <div style={{ display: 'flex', fontSize: size * 0.36, fontWeight: 600, color: p.muted, letterSpacing: size * 0.01, textTransform: 'uppercase' }}>{it.bottom}</div>
          </div>
          <LaurelBranch height={laurel} color={p.fg} mirror />
        </div>
      ))}
    </div>
  );
}

// --- Templates -------------------------------------------------------------------------

type Props = { data: PromoData; images: PromoImages; o: PromoOptions; p: Palette };

const tagline = (data: PromoData, o: PromoOptions) => o.tagline ?? defaultCopy(o.template, data).tagline;
const headlineOf = (data: PromoData, o: PromoOptions) => o.headline || defaultCopy(o.template, data).headline;

function Launch({ data, images, o, p }: Props) {
  const { format } = o;
  const headline = headlineOf(data, o);
  const eyebrow = o.eyebrow ?? 'NEW ON THE APP STORE';
  const shots = images.screenshots;
  if (format === '16x9') {
    return (
      <Canvas format={format} p={p} pad={96} row>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: 900, gap: 36 }}>
          <Part id="brand" p={p}><Eyebrow p={p}>{eyebrow}</Eyebrow></Part>
          <Part id="brand" p={p}><AppIcon src={images.icon} size={170} p={p} /></Part>
          <Part id="head" p={p}><Headline text={headline} size={104} width={900} p={p} lines={2} /></Part>
          <Part id="sub" p={p} wide><Tagline text={tagline(data, o)} size={34} p={p} lines={2} /></Part>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24, ...vis(p, 'extra') }}>
            {o.showBadge && <Badge p={p} cta={o.cta} />}
            <StatChips data={data} p={p} o={o} size={26} />
          </div>
        </div>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {shots.length ? <PhoneFan shots={shots} width={380} p={p} /> : <Part id="phone1" p={p}><AppIcon src={images.icon} size={460} p={p} /></Part>}
        </div>
      </Canvas>
    );
  }
  const tall = format === '9x16';
  const square = format === '1x1';
  const pad = tall ? 88 : 72;
  // Laurels with the app's numbers when it has some worth showing, else "New on the App Store".
  const proof = hasProof(data, o) ? <Proof data={data} o={o} p={p} size={square ? 30 : tall ? 44 : 36} center /> : null;
  return (
    <Canvas format={format} p={p} pad={tall ? `200px ${pad}px ${pad}px` : pad}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: square ? 20 : tall ? 34 : 26, ...(shots.length ? {} : { flex: 1, justifyContent: 'center' }) }}>
        <Part id="brand" p={p}><AppIcon src={images.icon} size={square ? 120 : tall ? 220 : 150} p={p} /></Part>
        <Part id="head" p={p}><Headline text={headline} size={square ? 96 : tall ? 140 : 116} width={PROMO_SIZES[format].width - pad * 2} p={p} align="center" lines={2} /></Part>
        <Part id="sub" p={p} wide><Tagline text={tagline(data, o)} size={square ? 30 : tall ? 42 : 36} p={p} align="center" lines={2} /></Part>
        <Part id="extra" p={p}>{(!o.eyebrow && proof) || <Eyebrow p={p} size={square ? 22 : tall ? 30 : 24} center>{eyebrow}</Eyebrow>}</Part>
        {o.showBadge && <Part id="extra" p={p}><Badge p={p} cta={o.cta} scale={square ? 0.8 : tall ? 1.1 : 0.95} /></Part>}
      </div>
      {/* Phones rise from the bottom edge. */}
      {shots.length > 0 && (
        <div style={{ display: 'flex', flex: 1, justifyContent: 'center', alignItems: 'flex-start', marginTop: square ? 36 : 56, marginBottom: -pad - 600 }}>
          <PhoneFan shots={shots} width={square ? 360 : tall ? 600 : 470} p={p} />
        </div>
      )}
    </Canvas>
  );
}

/**
 * Two phones, tilted and overlapping, running off the bottom of the card: the front one (first
 * screenshot) on the right, the second behind it on the left. `left`/`top` place the front phone.
 */
function PhonePair({ shots, width, p, left, top, canvasW, backRight = false }: { shots: PromoImages['screenshots']; width: number; p: Palette; left: number; top: number; canvasW: number; backRight?: boolean }) {
  const [front, back] = shots;
  if (!front) return null;
  const backW = Math.round(width * 0.88);
  return (
    <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: canvasW, height: top + width * 2.4 }}>
      {back && (
        <div style={{ display: 'flex', position: 'absolute', left: backRight ? left + width * 0.62 : left - backW * 0.78, top: top + width * (backRight ? -0.12 : 0.2), ...vis(p, 'phone2') }}>
          <Phone shot={back} width={backW} p={p} rotate={backRight ? 10 : -9} shadow />
        </div>
      )}
      <div style={{ display: 'flex', position: 'absolute', left: back && !backRight ? left : left - width * 0.15, top, ...vis(p, 'phone1') }}>
        <Phone shot={front} width={width} p={p} rotate={back ? (backRight ? -4 : 7) : 5} shadow />
      </div>
    </div>
  );
}

/**
 * A scroll-stopping line of text (the description's first sentence until one is typed) with the
 * app's phones tilting up from the bottom. Made for organic posts: the words do the work.
 */
function Hook({ data, images, o, p }: Props) {
  const { format } = o;
  const { width: W, height: H } = PROMO_SIZES[format];
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const headline = headlineOf(data, o);
  const sub = o.tagline ?? '';
  const shots = images.screenshots.slice(0, 2);
  const pad = landscape ? 96 : square ? 72 : 84;
  // 9:16: clear of the bars Stories, Reels and TikTok draw over the top of the picture.
  const top = tall ? 210 : pad;
  const side = landscape || square;
  const colW = side ? (landscape ? 900 : 540) : W - pad * 2;
  const headSize = landscape ? 120 : square ? 96 : tall ? 140 : 132;
  const subSize = square ? 30 : tall ? 40 : 34;
  const proofSize = square ? 44 : 54;
  const lineSize = square ? 60 : tall ? 84 : 72;
  const gap = square ? 30 : tall ? 48 : 40;

  const header = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, width: side ? colW : W - pad * 2, ...vis(p, 'brand') }}>
      <AppLine data={data} icon={images.icon} p={p} size={lineSize} />
      {o.showBadge && !side && <Badge p={p} cta={o.cta} scale={tall ? 0.85 : 0.72} />}
    </div>
  );
  // Portrait text tall enough to meet the phones: two laurels, so the front phone misses the third.
  const crowded = !side && top + lineSize + gap * 2 + headlineHeight(headline, headSize, colW, 4, true) + headSize * 0.9 + proofSize * 2.3 > H * (tall ? 0.64 : 0.6);
  const proof = <Proof data={data} o={o} p={p} size={proofSize} max={(side && !landscape) || crowded ? 2 : 3} />;
  const text = (
    <div style={{ display: 'flex', flexDirection: 'column', width: colW, gap }}>
      <Part id="head" p={p}><Headline text={headline} size={headSize} width={colW} p={p} lines={side ? 5 : 4} long /></Part>
      {sub && <Part id="sub" p={p} wide><Tagline text={sub} size={subSize} p={p} lines={2} /></Part>}
      <Part id="sub" p={p}>{proof}</Part>
      {side && o.showBadge && <Part id="sub" p={p}><Badge p={p} cta={o.cta} scale={square ? 0.8 : 0.95} /></Part>}
    </div>
  );

  if (side) {
    // Beside the text: the front phone just right of it, the second behind it further right.
    const phoneW = landscape ? 480 : 400;
    return (
      <Canvas format={format} p={p} pad={pad}>
        {shots.length > 0 && <PhonePair shots={shots} width={phoneW} p={p} left={pad + colW + (landscape ? 120 : 40)} top={landscape ? 170 : 250} canvasW={W} backRight />}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          {header}
          {text}
          <div style={{ display: 'flex', height: 1 }} />
        </div>
      </Canvas>
    );
  }
  // Portrait: the text on top, the phones below it.
  const textH =
    // Heavy type at this size wraps sooner than the estimate: count it a line taller to be safe.
    lineSize + gap + headlineHeight(headline, headSize, colW, 4, true) + headSize * 0.9 + gap +
    (sub ? textLines(sub, subSize, colW, 2) * subSize * 1.35 + gap : 0) + proofSize * 2.3;
  const phoneW = tall ? 620 : 520;
  // Right under the text, but never so high the phones crowd it or so low they're mostly cut off.
  const phonesTop = Math.min(Math.max(top + textH + (tall ? 40 : 20), H * 0.4), H * (tall ? 0.64 : 0.6));
  return (
    <Canvas format={format} p={p} pad={`${top}px ${pad}px ${pad}px`}>
      {shots.length > 0 && <PhonePair shots={shots} width={phoneW} p={p} left={W - phoneW - (tall ? 40 : 30)} top={phonesTop} canvasW={W} />}
      {header}
      <div style={{ display: 'flex', marginTop: gap }}>{text}</div>
    </Canvas>
  );
}

// --- Hero family: big words over phones running off the edge (Hook's siblings) ----------------

/** Sizes shared by the hero cards, per format. */
function heroFrame(format: PromoFormatId) {
  const { width: W, height: H } = PROMO_SIZES[format];
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const side = landscape || square; // text on the left, phones on the right
  const pad = landscape ? 96 : square ? 72 : 84;
  return {
    W, H, landscape, tall, square, side, pad,
    top: tall ? 210 : pad, // 9:16: clear of the Stories / Reels / TikTok top bars
    colW: side ? (landscape ? 900 : 540) : W - pad * 2,
    lineSize: square ? 60 : tall ? 84 : 72,
    gap: square ? 28 : tall ? 44 : 36,
  };
}

/** Icon and name, with the App Store badge across from them (portrait). The 'brand' layer. */
function HeroHeader({ data, images, o, p, f }: Props & { f: ReturnType<typeof heroFrame> }) {
  return (
    <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', justifyContent: 'space-between', gap: 24, width: f.side ? f.colW : f.W - f.pad * 2, ...vis(p, 'brand') }}>
      <AppLine data={data} icon={images.icon} p={p} size={f.lineSize} />
      {o.showBadge && !f.side && <Badge p={p} cta={o.cta} scale={f.tall ? 0.85 : 0.72} />}
    </div>
  );
}

/**
 * A screenshot detail, zoomed and lifted off the phone on a card of its own: `from` and `to` are
 * the part of the screenshot (fractions of its height) it shows.
 */
function Callout({ shot, width, height, from, p, zoom = 1.45 }: { shot: { src: string; ratio: number }; width: number; height: number; from: number; p: Palette; zoom?: number }) {
  const border = Math.round(width * 0.018);
  const inner = width - border * 2;
  // Magnified: the detail is wider than the card, centred on it.
  const imgW = inner * zoom;
  const imgH = imgW * shot.ratio;
  const shadowSrc = phoneShadow(height / width);
  const radius = Math.round(width * 0.075);
  return (
    <div style={{ display: 'flex', position: 'relative', width, height }}>
      {shadowSrc && (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={shadowSrc} width={width * 1.8} height={height + width * 0.8} style={{ position: 'absolute', left: -width * 0.4, top: -width * 0.36, width: width * 1.8, height: height + width * 0.8, opacity: 0.4 }} />
      )}
      <div style={{ display: 'flex', position: 'relative', width, height, padding: border, borderRadius: radius, background: '#ffffff' }}>
        <div style={{ display: 'flex', position: 'relative', width: inner, height: height - border * 2, overflow: 'hidden', borderRadius: radius - border }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={shot.src} width={imgW} height={imgH} style={{ position: 'absolute', left: -(imgW - inner) / 2, top: -imgH * from }} />
        </div>
      </div>
    </div>
  );
}

/** One big phone, tilted, with a detail of its screen pulled out beside it. */
function Spotlight({ data, images, o, p }: Props) {
  const f = heroFrame(o.format);
  const headline = headlineOf(data, o);
  const sub = o.tagline ?? '';
  const shot = images.screenshots[0];
  const headSize = f.landscape ? 112 : f.square ? 90 : f.tall ? 132 : 116;
  const subSize = f.square ? 30 : f.tall ? 40 : 34;
  const text = (
    <div style={{ display: 'flex', flexDirection: 'column', width: f.colW, gap: f.gap }}>
      <Part id="head" p={p}><Headline text={headline} size={headSize} width={f.colW} p={p} lines={f.side ? 5 : 3} long /></Part>
      {sub && <Part id="sub" p={p} wide><Tagline text={sub} size={subSize} p={p} lines={2} /></Part>}
      {f.side && o.showBadge && <Part id="sub" p={p}><Badge p={p} cta={o.cta} scale={f.square ? 0.8 : 0.95} /></Part>}
    </div>
  );
  const phoneW = f.landscape ? 500 : f.square ? 400 : f.tall ? 640 : 540;
  const textH = f.lineSize + f.gap + headlineHeight(headline, headSize, f.colW, 3, true) + headSize * 0.9 + (sub ? subSize * 2.7 + f.gap : 0);
  const phoneLeft = f.side ? f.pad + f.colW + (f.landscape ? 140 : 70) : f.W - phoneW - (f.tall ? 50 : 40);
  const phoneTop = f.side ? (f.landscape ? 130 : 210) : Math.min(Math.max(f.top + textH + 40, f.H * 0.38), f.H * (f.tall ? 0.6 : 0.56));
  const calloutW = Math.round(phoneW * (f.side ? 0.92 : 1.0));
  const calloutH = Math.round(calloutW * 0.62);
  const calloutLeft = f.side ? phoneLeft - calloutW * 0.5 : f.pad - 24;
  const calloutTop = phoneTop + phoneW * (f.side ? 0.7 : 0.55);
  return (
    <Canvas format={o.format} p={p} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      {shot && (
        <div style={{ display: 'flex', position: 'absolute', left: phoneLeft, top: phoneTop, ...vis(p, 'phone1') }}>
          <Phone shot={shot} width={phoneW} p={p} rotate={6} shadow />
        </div>
      )}
      {shot && (
        <div style={{ display: 'flex', position: 'absolute', left: calloutLeft, top: calloutTop, transform: 'rotate(-4deg)', ...vis(p, 'extra') }}>
          <Callout shot={shot} width={calloutW} height={calloutH} from={0.34} p={p} />
        </div>
      )}
      {f.side ? (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          <HeroHeader data={data} images={images} o={o} p={p} f={f} />
          {text}
          <div style={{ display: 'flex', height: 1 }} />
        </div>
      ) : (
        <>
          <HeroHeader data={data} images={images} o={o} p={p} f={f} />
          <div style={{ display: 'flex', marginTop: f.gap }}>{text}</div>
        </>
      )}
    </Canvas>
  );
}

/** Three phones stepping up across the card, under the headline. */
function Cascade({ data, images, o, p }: Props) {
  const f = heroFrame(o.format);
  const headline = headlineOf(data, o);
  const sub = o.tagline ?? '';
  const shots = images.screenshots.slice(0, 3);
  const headSize = f.landscape ? 112 : f.square ? 90 : f.tall ? 136 : 120;
  const subSize = f.square ? 30 : f.tall ? 40 : 34;
  const proofSize = f.square ? 40 : 50;
  const text = (
    <div style={{ display: 'flex', flexDirection: 'column', width: f.colW, gap: f.gap }}>
      <Part id="head" p={p}><Headline text={headline} size={headSize} width={f.colW} p={p} lines={f.side ? 4 : 3} /></Part>
      {sub && <Part id="sub" p={p} wide><Tagline text={sub} size={subSize} p={p} lines={2} /></Part>}
      {hasProof(data, o) && <Part id="sub" p={p}><Proof data={data} o={o} p={p} size={proofSize} max={f.side && !f.landscape ? 2 : 3} /></Part>}
      {f.side && o.showBadge && <Part id="sub" p={p}><Badge p={p} cta={o.cta} scale={f.square ? 0.8 : 0.95} /></Part>}
    </div>
  );
  const textH = f.lineSize + f.gap + headlineHeight(headline, headSize, f.colW, 3) + headSize * 0.3 + f.gap + (sub ? subSize * 2.7 + f.gap : 0) + (hasProof(data, o) ? proofSize * 1.9 + f.gap : 0);
  // The staircase: left to right, each phone a step higher; painted right to left so the left one is in front.
  const phoneW = f.landscape ? 340 : f.square ? 260 : f.tall ? 500 : 440;
  const step = phoneW * (f.side ? 0.62 : 0.6);
  const rise = phoneW * 0.16;
  const baseLeft = f.side ? f.pad + f.colW + (f.landscape ? 40 : 10) : f.pad - phoneW * 0.3;
  // The highest (right-hand) phone starts just under the text; the others step down from it.
  const baseTop = f.side ? (f.landscape ? 330 : 400) : Math.min(f.top + textH + 2 * rise + (f.tall ? 90 : 60), f.H * (f.tall ? 0.7 : 0.68));
  const ids: LayerId[] = ['phone1', 'phone2', 'phone3'];
  const phones = shots
    .map((s, i) => ({ s, i, left: baseLeft + i * step, top: baseTop - i * rise }))
    .reverse()
    .map(({ s, i, left, top }) => (
      <div key={i} style={{ display: 'flex', position: 'absolute', left, top, ...vis(p, ids[i]) }}>
        <Phone shot={s} width={phoneW} p={p} rotate={-8} shadow />
      </div>
    ));
  return (
    <Canvas format={o.format} p={p} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      {phones}
      {f.side ? (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          <HeroHeader data={data} images={images} o={o} p={p} f={f} />
          {text}
          <div style={{ display: 'flex', height: 1 }} />
        </div>
      ) : (
        <>
          <HeroHeader data={data} images={images} o={o} p={p} f={f} />
          <div style={{ display: 'flex', marginTop: f.gap }}>{text}</div>
        </>
      )}
    </Canvas>
  );
}

type NumberKind = Parameters<typeof numberLine>[1];

/** The number Big Number shows: the card's own, else downloads, else countries (when shown), else the rating. */
export function bigNumber(data: PromoData, o: PromoOptions): { value: string; kind: NumberKind } | null {
  if (o.figure) return { value: o.figure, kind: 'custom' };
  // A picked figure, when the app has it.
  const picked = o.milestone && o.milestone !== 'auto' ? milestoneOf(o.milestone, milestoneFacts(data)) : null;
  if (picked) return { value: picked.value, kind: picked.id === 'anniversary' ? `anniversary:${picked.label}` as NumberKind : picked.id };
  const dl = dlShown(data, o);
  if (dl) return { value: dl, kind: 'downloads' };
  if (countriesShown(data, o)) return { value: String(data.countries), kind: 'countries' };
  if (data.rating != null && data.ratingCount >= 3) return { value: `${data.rating.toFixed(1)}★`, kind: 'rating' };
  return null;
}

/** One giant figure in the accent colour, what it counts, and the phones below. */
function BigNumber({ data, images, o, p }: Props) {
  const f = heroFrame(o.format);
  const fig = bigNumber(data, o);
  // Its own words, else ones that fit what the figure counts (a typed figure gets the app's name).
  const headline = o.headline || (fig ? numberLine(data, fig.kind) : headlineOf(data, o));
  const shots = images.screenshots.slice(0, 2);
  const numSize = f.landscape ? 300 : f.square ? 230 : f.tall ? 380 : 330;
  const headSize = f.landscape ? 84 : f.square ? 66 : f.tall ? 96 : 84;
  const fitNum = fig ? Math.min(numSize, Math.floor(f.colW / (fig.value.length * 0.62))) : numSize;
  const text = (
    <div style={{ display: 'flex', flexDirection: 'column', width: f.colW, gap: f.gap * 0.4 }}>
      {fig && (
        <Part id="extra" p={p}>
          <div style={{ display: 'flex', fontSize: fitNum, fontWeight: 800, letterSpacing: -fitNum * 0.055, lineHeight: 0.95, alignItems: 'center', color: p.marker ? p.fg : p.highlight, ...(p.serif ? { fontFamily: 'Serif', fontWeight: 400, fontStyle: 'italic', letterSpacing: -fitNum * 0.02 } : {}) }}>{figureText(fig.value, fitNum)}</div>
        </Part>
      )}
      <Part id="head" p={p}><Headline text={headline} size={headSize} width={f.colW} p={p} lines={3} /></Part>
      {f.side && o.showBadge && <Part id="sub" p={p}><div style={{ display: 'flex', marginTop: f.gap }}><Badge p={p} cta={o.cta} scale={f.square ? 0.8 : 0.95} /></div></Part>}
    </div>
  );
  const textH = f.lineSize + f.gap + fitNum + headlineHeight(headline, headSize, f.colW, 3) + headSize;
  const phoneW = f.landscape ? 480 : f.square ? 400 : f.tall ? 620 : 520;
  return (
    <Canvas format={o.format} p={p} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      {shots.length > 0 &&
        (f.side ? (
          <PhonePair shots={shots} width={phoneW} p={p} left={f.pad + f.colW + (f.landscape ? 120 : 40)} top={f.landscape ? 170 : 250} canvasW={f.W} backRight />
        ) : (
          <PhonePair shots={shots} width={phoneW} p={p} left={f.W - phoneW - (f.tall ? 40 : 30)} top={Math.min(Math.max(f.top + textH + 40, f.H * 0.42), f.H * (f.tall ? 0.62 : 0.6))} canvasW={f.W} />
        ))}
      {f.side ? (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          <HeroHeader data={data} images={images} o={o} p={p} f={f} />
          {text}
          <div style={{ display: 'flex', height: 1 }} />
        </div>
      ) : (
        <>
          <HeroHeader data={data} images={images} o={o} p={p} f={f} />
          <div style={{ display: 'flex', marginTop: f.gap }}>{text}</div>
        </>
      )}
    </Canvas>
  );
}

/** A review cut to its first sentences, at most about 170 characters, without its outer quotes. */
function quoteTrim(body: string, max = 170): string {
  const t = body.replace(/^["“\s]+|["”\s]+$/g, '');
  if (t.length <= max) return t;
  const sentences = t.split(/(?<=[.!?])\s+/);
  let out = '';
  for (const s of sentences) {
    if ((out + ' ' + s).trim().length > max) break;
    out = (out + ' ' + s).trim();
  }
  return out || t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

/** The review Quote Hook shows: the picked one, else a short 5★ one that reads as a headline. */
export function hookQuote(data: PromoData, id?: string): { body: string; reviewer: string; country: string | null; rating: number } | null {
  const picked = id ? data.reviews.find((r) => r.id === id) : null;
  if (picked) return picked;
  const five = data.reviews.filter((r) => r.rating === 5 && r.body.length >= 24);
  return five.find((r) => r.body.length <= 120) ?? five.find((r) => r.body.length <= 180) ?? five[0] ?? null;
}

/** A real review as the headline, its stars above and who wrote it below, over the phones. */
function QuoteHook(props: Props) {
  const { data, images, o, p } = props;
  const q = hookQuote(data, o.review);
  // No 5★ written review yet: a Hook card instead, with Hook's own wording.
  if (!q) return <Hook {...props} o={{ ...o, template: 'hook' }} />;
  const f = heroFrame(o.format);
  const text = o.headline || `“${quoteTrim(q.body)}”`;
  const shots = images.screenshots.slice(0, 2);
  // Short reviews big; longer ones smaller, so the words end above the phones.
  const len = text.length;
  const base = f.landscape ? 96 : f.square ? 76 : f.tall ? 112 : 96;
  const headSize = Math.round(len > 150 ? base * 0.62 : len > 110 ? base * 0.74 : len > 70 ? base * 0.86 : base);
  const starSize = f.square ? 40 : f.tall ? 56 : 48;
  const attrSize = f.square ? 28 : f.tall ? 38 : 32;
  const country = shows(o, 'countries') && q.country ? TERRITORY_BY_CODE[q.country]?.name ?? q.country : null;
  const body = (
    <div style={{ display: 'flex', flexDirection: 'column', width: f.colW, gap: f.gap * 0.8 }}>
      <Part id="extra" p={p}><StarRow rating={q.rating} size={starSize} gap={Math.round(starSize * 0.16)} empty={p.border} /></Part>
      <Part id="head" p={p}><Headline text={text} size={headSize} width={f.colW} p={p} lines={f.side ? 6 : 5} long /></Part>
      <Part id="sub" p={p}>
        <div style={{ display: 'flex', alignItems: 'center', gap: attrSize * 0.5, fontSize: attrSize }}>
          <div style={{ display: 'flex', width: attrSize * 1.4, height: 3, background: p.highlight }} />
          <span style={{ fontWeight: 600 }}>{q.reviewer}</span>
          {country && <span style={{ color: p.muted }}>· {country}</span>}
        </div>
      </Part>
      {f.side && o.showBadge && <Part id="sub" p={p}><div style={{ display: 'flex', marginTop: f.gap * 0.5 }}><Badge p={p} cta={o.cta} scale={f.square ? 0.8 : 0.95} /></div></Part>}
    </div>
  );
  // Quotes wrap less predictably than headlines (long words, punctuation): generous room.
  const textH = f.lineSize + f.gap * 2 + starSize + headlineHeight(text, headSize, f.colW, 5, true) * (f.tall ? 1.4 : 1.15) + headSize * 1.2 + attrSize * 2;
  const phoneW = f.landscape ? 460 : f.square ? 380 : f.tall ? 600 : 500;
  return (
    <Canvas format={o.format} p={p} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      {shots.length > 0 &&
        (f.side ? (
          <PhonePair shots={shots} width={phoneW} p={p} left={f.pad + f.colW + (f.landscape ? 120 : 40)} top={f.landscape ? 170 : 250} canvasW={f.W} backRight />
        ) : (
          <PhonePair shots={shots} width={phoneW} p={p} left={f.W - phoneW - (f.tall ? 40 : 30)} top={Math.min(Math.max(f.top + textH + 40, f.H * 0.44), f.H * (f.tall ? 0.7 : 0.64))} canvasW={f.W} />
        ))}
      {f.side ? (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          <HeroHeader {...props} f={f} />
          {body}
          <div style={{ display: 'flex', height: 1 }} />
        </div>
      ) : (
        <>
          <HeroHeader {...props} f={f} />
          <div style={{ display: 'flex', marginTop: f.gap }}>{body}</div>
        </>
      )}
    </Canvas>
  );
}

function Update({ data, images, o, p }: Props) {
  const { format } = o;
  const l = data.listing;
  const version = l?.version;
  // "Version / 1.4.0 / Is Here!", one per line.
  const headline = headlineOf(data, o);
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const { width: W, height: H } = PROMO_SIZES[format];
  const pad = landscape ? 96 : tall ? 88 : 72;
  const headSize = square ? 76 : landscape ? 84 : tall ? 124 : 96;
  const fs = square ? 30 : tall ? 44 : 34;
  const notesPad = square ? 36 : 44;
  const bulletGap = square ? 18 : 26;
  const max = { '1x1': 4, '4x5': 6, '9x16': 8, '16x9': 5 }[format];
  const bullets = noteBullets(o.notes ?? l?.releaseNotes ?? '', max);
  const all = bullets.length ? bullets : ['Performance improvements and bug fixes'];
  // Release notes go in only while they fit between the headline and the footer.
  const date = l?.versionDate ? fmtDay(l.versionDate, { month: 'long', day: 'numeric', year: 'numeric' }) : null;
  const colW = landscape ? 1080 : W - pad * 2;
  const gap = square ? 26 : tall ? 44 : 36;
  const eyebrowH = (square ? 22 : tall ? 28 : 24) * 2.2;
  const used =
    eyebrowH + gap +
    headlineHeight(headline, headSize, colW, 3) + gap +
    (date && !landscape ? (square ? 26 : tall ? 34 : 30) * 1.3 + gap - 8 : 0) +
    (tall ? 200 + gap : 0) +
    notesPad * 2;
  const budget = H - pad * 2 - (landscape ? 0 : (square ? 64 : tall ? 96 : 80) + 32) - (landscape ? 80 + 32 : 0) - used;
  const bulletW = colW - notesPad * 2 - fs * 1.25 - 22;
  const items = fitting(all, (b) => textLines(b, fs, bulletW, ITEM_LINES) * fs * 1.35, bulletGap, budget, 1);
  const notes = (
    <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, gap: bulletGap, padding: notesPad, borderRadius: 32, background: p.surface, border: `2px solid ${p.border}` }}>
      {items.map((b, i) => <CheckItem key={i} text={b} size={fs} p={p} />)}
    </div>
  );
  const footer = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>
      <AppLine data={data} icon={images.icon} p={p} size={square ? 64 : tall ? 96 : 80} />
      {o.showBadge && <Badge p={p} cta={o.cta} scale={square ? 0.8 : tall ? 1.05 : 0.9} />}
    </div>
  );
  const eyebrow = o.eyebrow ?? `WHAT'S NEW${version ? ` · ${version}` : ''}`;
  if (landscape) {
    return (
      <Canvas format={format} p={p} pad={96} row>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 1080 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
            <Eyebrow p={p}>{eyebrow}</Eyebrow>
            <Headline text={headline} size={headSize} width={colW} p={p} lines={3} />
            {notes}
          </div>
          {footer}
        </div>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {images.screenshots[0] ? <Phone shot={images.screenshots[0]} width={400} p={p} rotate={4} /> : <AppIcon src={images.icon} size={380} p={p} />}
        </div>
      </Canvas>
    );
  }
  return (
    <Canvas format={format} p={p} pad={tall ? 88 : 72}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap }}>
        {tall && <AppIcon src={images.icon} size={200} p={p} />}
        <Eyebrow p={p} size={square ? 22 : tall ? 28 : 24}>{eyebrow}</Eyebrow>
        <Headline text={headline} size={headSize} width={colW} p={p} lines={3} />
        {date && <div style={{ display: 'flex', flexShrink: 0, marginTop: -8, fontSize: square ? 26 : tall ? 34 : 30, color: p.muted }}>Released {date}</div>}
        {notes}
      </div>
      {footer}
    </Canvas>
  );
}

function Screens({ data, images, o, p }: Props) {
  const { format } = o;
  const { width, height } = PROMO_SIZES[format];
  const headline = headlineOf(data, o);
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const pad = tall ? 88 : landscape ? 80 : 72;
  const count = tall ? 2 : landscape ? 4 : 3;
  const shots = images.screenshots.slice(0, count);
  const n = Math.max(1, shots.length);
  const inner = width - pad * 2;
  const gap = landscape ? 44 : 24;
  const textH = landscape ? 250 : square ? 240 : tall ? 460 : 300;
  const footerH = o.showBadge ? 130 : 100;
  const ratio = shots[0]?.ratio ?? 2.165;
  const stagger = tall && n > 1 ? 0.2 : 0; // the second phone sits lower, as a share of its width
  const availH = height - pad * 2 - textH - footerH;
  // As tall as the space allows; side by side in landscape, overlapping where the canvas is narrow.
  const maxW = landscape ? (inner - gap * (n - 1)) / n : inner * (n === 1 ? 0.7 : n === 2 ? 0.6 : 0.42);
  const phoneW = Math.floor(Math.min(maxW, availH / (ratio + 0.07 + stagger)));
  const spacing = n > 1 ? Math.min(gap, (inner - n * phoneW) / (n - 1)) : 0;
  return (
    <Canvas format={format} p={p} pad={pad}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, height: textH, justifyContent: 'center' }}>
        <Headline text={headline} size={square ? 80 : landscape ? 84 : tall ? 124 : 92} width={inner} p={p} align="center" lines={2} />
        <Tagline text={tagline(data, o)} size={square ? 28 : tall ? 38 : 32} p={p} align="center" lines={tall ? 3 : 2} />
      </div>
      <div style={{ display: 'flex', flex: 1, alignItems: 'flex-start', justifyContent: 'center', paddingTop: Math.max(0, (availH - phoneW * (ratio + 0.07 + stagger)) / 2) }}>
        {shots.length ? (
          shots.map((s, i) => (
            <div key={i} style={{ display: 'flex', marginLeft: i ? spacing : 0, marginTop: i % 2 ? phoneW * stagger : 0 }}>
              <Phone shot={s} width={phoneW} p={p} />
            </div>
          ))
        ) : (
          <AppIcon src={images.icon} size={Math.min(availH, 420)} p={p} />
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: footerH, paddingTop: 24 }}>
        <AppLine data={data} icon={images.icon} p={p} size={square ? 64 : 76} />
        {o.showBadge && <Badge p={p} cta={o.cta} scale={square ? 0.8 : 0.9} />}
      </div>
    </Canvas>
  );
}

function Loved({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const headline = headlineOf(data, o);
  const { width: W } = PROMO_SIZES[format];
  const pad = landscape ? 96 : tall ? 88 : 72;
  const leftW = 780; // 16:9: headline on the left, the map on the right
  const mapW = landscape ? W - pad * 2 - leftW : W - pad * 2;
  const legendH = square ? 30 : 36;
  const reached = new Set(data.reached);
  // Every App Store storefront: green for countries with downloads, red for the rest, the same in
  // every style, over a faint grid of the continents. A dark outline keeps them clear on a green or
  // red background (Bold).
  const REACHED = '#22c55e';
  const NOT_YET = '#ef4444';
  const ring = 'rgba(0,0,0,0.55)';
  const notYet = TERRITORIES.filter((t) => !reached.has(t.code));
  const pins = [
    ...notYet.map((t) => ({ code: t.code, color: NOT_YET, r: 0.5, stroke: ring })),
    ...TERRITORIES.filter((t) => reached.has(t.code)).map((t) => ({ code: t.code, color: REACHED, r: 0.62, stroke: ring })),
  ];
  const legendFont = square ? 22 : tall ? 28 : 24;
  const legendDot = (color: string) => <div style={{ display: 'flex', width: legendFont * 0.6, height: legendFont * 0.6, borderRadius: legendFont, background: color, border: `${Math.max(2, legendFont * 0.08)}px solid ${ring}` }} />;
  const map = (
    <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, gap: 14 }}>
      <DottedWorld width={mapW} pins={pins} dotColor={p.muted} dotOpacity={0.16} />
      <div style={{ display: 'flex', alignItems: 'center', gap: legendFont * 0.5, height: legendH, fontSize: legendFont, color: p.muted }}>
        {legendDot(REACHED)}
        <span style={{ color: p.fg, fontWeight: 600 }}>{data.reached.length}</span>
        <span>of {data.storefronts} App Store countries</span>
        <div style={{ display: 'flex', width: legendFont }} />
        {legendDot(NOT_YET)}
        <span style={{ color: p.fg, fontWeight: 600 }}>{notYet.length}</span>
        <span>not yet</span>
      </div>
    </div>
  );
  const footer = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>
      <AppLine data={data} icon={images.icon} p={p} size={square ? 64 : tall ? 96 : 80} />
      {o.showBadge && <Badge p={p} cta={o.cta} scale={square ? 0.8 : tall ? 1.05 : 0.9} />}
    </div>
  );
  if (landscape) {
    return (
      <Canvas format={format} p={p} pad={pad}>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center' }}>
          <div style={{ display: 'flex', width: leftW, paddingRight: 60 }}>
            <Headline text={headline} size={110} width={leftW - 60} p={p} lines={3} />
          </div>
          {map}
        </div>
        {footer}
      </Canvas>
    );
  }
  return (
    <Canvas format={format} p={p} pad={pad}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap: square ? 40 : tall ? 72 : 56 }}>
        <Headline text={headline} size={square ? 96 : tall ? 140 : 112} width={mapW} p={p} lines={2} />
        {map}
      </div>
      {footer}
    </Canvas>
  );
}

/**
 * Review cards drawn solid, so the ones fanned out behind never show through the front one. On
 * see-through styles (Gradient, Bold, Glow) they're white or near-black paper instead of glass.
 */
function reviewPaper(style: PromoStyleId, p: Palette) {
  if (style === 'gradient' || style === 'bold') return { bg: '#ffffff', fg: '#09090b', muted: '#52525b', border: 'rgba(0,0,0,0.06)', empty: '#e4e4e7' };
  if (style === 'glow') return { bg: '#16161a', fg: '#fafafa', muted: '#a1a1aa', border: 'rgba(255,255,255,0.12)', empty: '#3f3f46' };
  return { bg: p.surface, fg: p.fg, muted: p.muted, border: p.border, empty: p.border };
}

type Quote = PromoData['quotes'][number];

function Reviews({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const hasRating = o.showRating && data.rating != null && data.ratingCount > 0;
  const headline = headlineOf(data, o);
  const { width: W, height: H } = PROMO_SIZES[format];
  const pad = landscape ? 96 : tall ? 88 : 72;
  const leftW = 780; // 16:9: headline and rating on the left, the reviews on the right
  const colW = landscape ? W - pad * 2 - leftW : W - pad * 2;
  const footerH = square ? 64 : tall ? 96 : 80;
  const gap = square ? 30 : tall ? 56 : 44;
  const paper = reviewPaper(o.style, p);

  // The reviews picked for this card, the first in front (else the best short ones).
  const candidates = o.quotes?.length ? o.quotes.map((i) => data.quotes[i]).filter((q) => !!q) : data.quotes;
  const quotes = candidates.slice(0, o.reviewCount === 1 ? 1 : 3);
  const fanned = quotes.length > 1;

  const headSize = square ? 84 : tall ? 132 : 100;
  const numSize = landscape ? 130 : square ? 76 : tall ? 140 : 110;
  const ratingH = hasRating ? numSize : 0;
  // Height the cards get: everything else on the card comes first.
  const stackH = landscape
    ? H - pad * 2 - footerH - 32
    : H - pad * 2 - footerH - 32 - headlineHeight(headline, headSize, colW, 2) - gap - (ratingH ? ratingH + gap : 0) - gap;

  // Front card, and the two behind it: side by side, raised so their stars and first two lines show
  // above it (the rest is tucked under it), and turned a little.
  const frontW = Math.round(fanned ? colW * 0.8 : landscape ? colW : colW * (tall ? 1 : 0.92));
  const backW = Math.round(colW * 0.52);
  const fs = (q: Quote, base: number) => (q.body.length > 140 ? base * 0.86 : base);
  const base = square ? (fanned ? 32 : 38) : tall ? (fanned ? 44 : 50) : landscape ? (fanned ? 34 : 44) : fanned ? 36 : 42;
  const cardPad = Math.round(base * 1.1);
  const backSize = base * 0.78;
  const BACK_LINES = 2;
  const tilt = Math.round(backW * 0.07); // room for a turned card's corners
  // How far the back cards rise above the front one: their stars and lines, and a little air.
  const lift = fanned ? Math.round(cardPad + backSize * 0.9 + backSize * 0.55 + BACK_LINES * backSize * 1.4 + backSize * 0.6 + tilt) : 0;
  const chrome = (size: number) => cardPad * 2 + size * 0.9 + size * 0.55 + size * 0.55 + size * 0.75 * 1.25;
  const front = quotes[0];
  const frontFs = front ? fs(front, base) : base;
  const frontMax = Math.max(2, Math.floor((stackH - lift - tilt - chrome(frontFs)) / (frontFs * 1.4)));
  const frontLines = front ? textLines(`“${front.body}”`, frontFs, frontW - cardPad * 2, frontMax) : 0;
  const frontH = Math.round(chrome(frontFs) + frontLines * frontFs * 1.4);
  const backH = lift + Math.round(frontH * 0.35);

  // The shadow is two see-through layers under the card, not a box-shadow: satori draws those as a
  // blur filter, and blurring three big cards took resvg over five seconds.
  const card = (q: Quote, width: number, size: number, lines: number, height?: number, reviewer = true) => (
    <div style={{ display: 'flex', flexShrink: 0, padding: '2px 8px 18px', margin: '-2px -8px -18px', borderRadius: size * 0.9 + 8, background: 'rgba(0,0,0,0.05)' }}>
      <div style={{ display: 'flex', flexShrink: 0, padding: '1px 4px 9px', borderRadius: size * 0.9 + 4, background: 'rgba(0,0,0,0.07)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, width, ...(height ? { height } : {}), overflow: 'hidden', gap: size * 0.55, padding: cardPad, borderRadius: size * 0.9, background: paper.bg, border: `2px solid ${paper.border}`, color: paper.fg }}>
          <StarRow rating={q.rating} size={size * 0.9} gap={4} empty={paper.empty} />
          <div style={{ display: 'block', fontSize: size, lineHeight: 1.4, lineClamp: lines }}>{`“${q.body}”`}</div>
          {reviewer && <div style={{ display: 'flex', fontSize: size * 0.75, color: paper.muted }}>{q.reviewer}</div>}
        </div>
      </div>
    </div>
  );
  const backCard = (q: Quote) => card(q, backW, backSize, BACK_LINES, backH, false);
  // satori has no z-index: the back cards first, the front one painted last.
  const stack = front ? (
    <div style={{ display: 'flex', position: 'relative', flexShrink: 0, alignSelf: 'center', width: colW, height: lift + frontH, marginTop: fanned ? tilt : 0 }}>
      {quotes[1] && (
        <div style={{ display: 'flex', position: 'absolute', left: 0, top: tilt / 2, transform: 'rotate(-4deg)' }}>{backCard(quotes[1])}</div>
      )}
      {quotes[2] && (
        <div style={{ display: 'flex', position: 'absolute', left: colW - backW, top: tilt / 2, transform: 'rotate(4deg)' }}>{backCard(quotes[2])}</div>
      )}
      <div style={{ display: 'flex', position: 'absolute', left: Math.round((colW - frontW) / 2), top: lift }}>{card(front, frontW, frontFs, frontLines)}</div>
    </div>
  ) : (
    // No short 5★ written reviews yet: the numbers instead.
    <StatChips data={data} p={p} o={o} size={30} />
  );

  const rating = hasRating && (
    <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: numSize * 0.2 }}>
      <div style={{ display: 'flex', fontSize: numSize, fontWeight: 800, letterSpacing: -numSize * 0.04, lineHeight: 1 }}>{data.rating!.toFixed(1)}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <StarRow rating={data.rating!} size={numSize * 0.38} empty={p.border} />
        <div style={{ display: 'flex', fontSize: Math.max(22, numSize * 0.22), color: p.muted }}>
          {o.figureLabel ?? `${fmtCompact(data.ratingCount)} rating${data.ratingCount === 1 ? '' : 's'}`} on the App Store
        </div>
      </div>
    </div>
  );
  const footer = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>
      <AppLine data={data} icon={images.icon} p={p} size={square ? 64 : tall ? 96 : 80} />
      {o.showBadge && <Badge p={p} cta={o.cta} scale={square ? 0.8 : tall ? 1.05 : 0.9} />}
    </div>
  );
  if (landscape) {
    return (
      <Canvas format={format} p={p} pad={pad}>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', width: leftW, paddingRight: 60, gap: 40 }}>
            <Headline text={headline} size={headSize} width={leftW - 60} p={p} lines={3} />
            {rating}
          </div>
          <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center' }}>{stack}</div>
        </div>
        {footer}
      </Canvas>
    );
  }
  return (
    <Canvas format={format} p={p} pad={pad}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap }}>
        <Headline text={headline} size={headSize} width={colW} p={p} lines={2} />
        {rating}
        {stack}
      </div>
      {footer}
    </Canvas>
  );
}

/** A big opening quote mark, drawn (the card font's own is thin at this size). */
function QuoteMark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size * 0.76} viewBox="0 0 66 50">
      <path d="M0 50V31.5C0 13.6 8.6 3.2 25.8 0l2.6 6.6C19.7 9.4 15.3 15 15 23.4h12.2V50zm36.6 0V31.5C36.6 13.6 45.2 3.2 62.4 0L65 6.6C56.3 9.4 51.9 15 51.6 23.4h12.2V50z" fill={color} />
    </svg>
  );
}

/**
 * One real review, as large as it fits: its stars, title and text, who wrote it and where, and the
 * app underneath. The review is picked in the card's popup; until then it's the newest short 5★ one.
 */
function Highlight({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const { width: W, height: H } = PROMO_SIZES[format];
  const pad = landscape ? 104 : tall ? 96 : square ? 76 : 88;
  const colW = Math.min(landscape ? 1480 : 920, W - pad * 2);
  const review = (o.review && data.reviews.find((r) => r.id === o.review)) || defaultHighlight(data.reviews);
  const headline = o.headline ?? '';
  const footerSize = square ? 64 : tall ? 96 : 80;
  const gap = square ? 24 : tall ? 40 : 32;

  if (!review) {
    // No written reviews yet: the numbers instead.
    return (
      <Canvas format={format} p={p} pad={pad}>
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap }}>
          <AppIcon src={images.icon} size={square ? 200 : 260} p={p} />
          <Headline text={headline || `Try ${data.name}`} size={square ? 84 : 104} width={colW} p={p} align="center" lines={2} />
          <StatChips data={data} p={p} o={o} size={square ? 24 : 28} center />
        </div>
        <Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} />
      </Canvas>
    );
  }

  const markSize = square ? 96 : tall ? 150 : landscape ? 110 : 120;
  const starSize = square ? 40 : tall ? 58 : 48;
  const attrSize = square ? 28 : tall ? 38 : 32;
  const country = shows(o, 'countries') && review.country ? TERRITORY_BY_CODE[review.country]?.name ?? review.country : null;
  // The title goes in when it says something the text doesn't start with.
  const title = review.title && !review.body.toLowerCase().startsWith(review.title.toLowerCase().replace(/[.!…]+$/, '')) ? review.title : '';
  const headSize = square ? 64 : tall ? 92 : 76;
  const headH = headline ? headlineHeight(headline, headSize, colW, 2) + gap : 0;

  // The text as large as fits between the stars and the name; long reviews get smaller type, and
  // only past the smallest size are they shortened.
  const room = H - pad * 2 - footerSize - 48 - headH - markSize * 0.76 - gap - starSize - gap - attrSize * 1.3 - gap;
  const LH = 1.32;
  const maxFs = square ? 56 : tall ? 76 : landscape ? 60 : 62;
  const minFs = square ? 28 : tall ? 36 : 30;
  const sized = (fs: number) => {
    const titleFs = Math.round(fs * 1.12);
    const titleH = title ? textLines(title, titleFs * 1.06, colW, 2) * titleFs * 1.2 + fs * 0.5 : 0;
    // Semi-bold type runs wider than the half-em estimate.
    const lines = textLines(review.body, fs * 1.06, colW, 99);
    return { fs, titleFs, titleH, lines, fits: titleH + lines * fs * LH <= room };
  };
  let fit = sized(maxFs);
  while (!fit.fits && fit.fs > minFs) fit = sized(Math.max(minFs, Math.floor(fit.fs * 0.94)));
  const clamp = Math.max(2, Math.floor((room - fit.titleH) / (fit.fs * LH)));

  return (
    <Canvas format={format} p={p} pad={pad}>
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', alignSelf: 'center', width: colW, gap }}>
        {headline && <Headline text={headline} size={headSize} width={colW} p={p} lines={2} />}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <QuoteMark size={markSize} color={p.accent} />
          <StarRow rating={review.rating} size={starSize} gap={Math.round(starSize * 0.16)} empty={p.border} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: fit.fs * 0.5 }}>
          {title && <div style={{ display: 'block', fontSize: fit.titleFs, fontWeight: 800, letterSpacing: -fit.titleFs * 0.02, lineHeight: 1.2, lineClamp: 2 }}>{title}</div>}
          <div style={{ display: 'block', fontSize: fit.fs, fontWeight: 600, letterSpacing: -fit.fs * 0.01, lineHeight: LH, lineClamp: clamp }}>{review.body}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: attrSize * 0.5, fontSize: attrSize }}>
          <div style={{ display: 'flex', width: attrSize * 1.4, height: 3, background: p.accent }} />
          <span style={{ fontWeight: 600 }}>{review.reviewer}</span>
          {country && <span style={{ color: p.muted }}>· {country}</span>}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', paddingTop: 48 }}>
        <Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} />
      </div>
    </Canvas>
  );
}

function Download({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const headline = headlineOf(data, o);
  const url = data.listing?.storeUrl?.replace(/^https?:\/\//, '').replace(/\/[a-z]{2}\/app\/[^/]+\//, '/app/') ?? null;
  const iconSize = square ? 220 : landscape ? 240 : tall ? 360 : 300;
  return (
    <Canvas format={format} p={p} pad={tall ? 96 : 80}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', justifyContent: 'center', gap: square || landscape ? 30 : 44 }}>
        <AppIcon src={images.icon} size={iconSize} p={p} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, maxWidth: landscape ? 1400 : 920 }}>
          <Headline text={headline} size={square ? 90 : landscape ? 100 : tall ? 124 : 110} width={landscape ? 1400 : 920} p={p} align="center" lines={2} />
          <Tagline text={tagline(data, o)} size={square ? 28 : 34} p={p} align="center" lines={2} />
        </div>
        {hasProof(data, o) ? <Proof data={data} o={o} p={p} size={square ? 40 : 48} center /> : <StatChips data={data} p={p} o={o} size={square ? 24 : 28} center />}
        {o.showBadge && <Badge p={p} cta={o.cta} scale={square ? 1 : 1.2} />}
      </div>
      {url && <div style={{ display: 'flex', justifyContent: 'center', fontSize: square ? 22 : 26, color: p.muted }}>{url}</div>}
    </Canvas>
  );
}

/** App icon and name on the left, the App Store button on the right. */
function Footer({ data, icon, o, p, size }: { data: PromoData; icon: string | null; o: PromoOptions; p: Palette; size: number }) {
  return (
    <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>
      <AppLine data={data} icon={icon} p={p} size={size} />
      {o.showBadge && <Badge p={p} cta={o.cta} scale={size / 88} />}
    </div>
  );
}

function Feature({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const { width: W, height: H } = PROMO_SIZES[format];
  const pad = landscape ? 96 : tall ? 88 : 72;
  const headline = headlineOf(data, o);
  const sub = tagline(data, o);
  const shot = images.screenshots[0];
  const footerSize = square ? 64 : tall ? 88 : 80;
  // The phone stands beside the text, or under it on 9:16 (where it runs off the bottom).
  const phoneW = shot ? (landscape ? 430 : tall ? 560 : square ? 290 : 350) : 0;
  const colW = landscape ? 1040 : tall || !shot ? W - pad * 2 : W - pad * 2 - phoneW - (square ? 44 : 56);
  const headSize = square ? 70 : landscape ? 96 : tall ? 120 : 84;
  const subSize = square ? 26 : tall ? 36 : 30;
  const fs = square ? 26 : tall ? 38 : landscape ? 34 : 30;
  const gap = square ? 22 : tall ? 36 : 30;
  const itemGap = square ? 14 : 22;
  const all = noteBullets(o.notes ?? featureList(data.listing?.description ?? '').join('\n'), 6);
  // As many features as fit under the headline and tagline.
  const textH = (tall ? H * 0.5 : H - pad * 2 - footerSize - 40) - (tall ? footerSize + gap : 0);
  const budget = textH - headlineHeight(headline, headSize, colW, 3) - gap - (sub ? textLines(sub, subSize, colW, 3) * subSize * 1.35 + gap : 0);
  const items = fitting(all, (f) => textLines(f, fs, colW - fs * 1.25 - 22, ITEM_LINES) * fs * 1.35, itemGap, budget);
  const text = (
    <div style={{ display: 'flex', flexDirection: 'column', width: colW, gap }}>
      <Headline text={headline} size={headSize} width={colW} p={p} lines={3} />
      <Tagline text={sub} size={subSize} p={p} lines={3} />
      {items.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: itemGap }}>
          {items.map((f, i) => <CheckItem key={i} text={f} size={fs} p={p} />)}
        </div>
      )}
    </div>
  );
  const phone = shot ? <Phone shot={shot} width={phoneW} p={p} /> : <AppIcon src={images.icon} size={landscape ? 380 : 300} p={p} />;
  if (tall) {
    return (
      <Canvas format={format} p={p} pad={pad}>
        <Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} />
        <div style={{ display: 'flex', marginTop: gap * 1.6 }}>{text}</div>
        <div style={{ display: 'flex', flex: 1, justifyContent: 'center', alignItems: shot ? 'flex-start' : 'center', marginTop: 64, marginBottom: shot ? -pad - 600 : 0 }}>{phone}</div>
      </Canvas>
    );
  }
  return (
    <Canvas format={format} p={p} pad={pad}>
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between', gap: 56 }}>
        {text}
        {(shot || landscape) && <div style={{ display: 'flex', flex: 1, justifyContent: 'center' }}>{phone}</div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', paddingTop: 40 }}>
        <Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} />
      </div>
    </Canvas>
  );
}

/** An App Store product page, as it looks on an iPhone: icon, name, Get button, the numbers, screenshots. */
function Store({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const { width: W } = PROMO_SIZES[format];
  const pad = landscape ? 96 : tall ? 88 : 72;
  const headline = headlineOf(data, o);
  const paper = reviewPaper(o.style, p);
  const leftW = 640; // 16:9: headline on the left, the page on the right
  const sheetW = landscape ? W - pad * 2 - leftW : W - pad * 2;
  const sp = square ? 36 : 44;          // the page's padding
  const u = square ? 0.86 : tall ? 1.1 : 1; // type and icon scale
  const iconSize = Math.round(150 * u);
  const sub = tagline(data, o) || data.listing?.genre || '';
  const paid = data.listing?.price && data.listing.price !== 'Free' ? data.listing.price : null;
  const get = o.cta || paid || 'Get';
  const dl = dlShown(data, o);
  const hasRating = o.showRating && data.rating != null && data.ratingCount > 0;
  // The info strip under the title, as on the App Store.
  const facts: { top: string; value: React.ReactNode; bottom: React.ReactNode }[] = [];
  const own = ownBadges(data, o);
  if (own) {
    // The card's own badges, as the App Store shows its info strip.
    for (const b of own) {
      if (b.id === 'rating') facts.push({ top: `${fmtCompact(data.ratingCount)} RATINGS`, value: b.value, bottom: <StarRow rating={b.stars!} size={Math.round(22 * u)} gap={3} empty={paper.empty} /> });
      else if (b.id === 'category') facts.push({ top: 'CATEGORY', value: <Icon name="bag" size={Math.round(40 * u)} color={paper.muted} />, bottom: b.value });
      else facts.push({ top: b.label.toUpperCase(), value: b.value, bottom: '' });
    }
  }
  if (!own && hasRating) facts.push({ top: `${fmtCompact(data.ratingCount)} RATINGS`, value: data.rating!.toFixed(1), bottom: <StarRow rating={data.rating!} size={Math.round(22 * u)} gap={3} empty={paper.empty} /> });
  if (!own && dl) facts.push({ top: 'DOWNLOADS', value: dl, bottom: 'worldwide' });
  if (!own && countriesShown(data, o)) facts.push({ top: 'COUNTRIES', value: String(data.countries), bottom: `of ${data.storefronts}` });
  if (!own && data.listing?.genre && facts.length < (square ? 3 : 4)) facts.push({ top: 'CATEGORY', value: <Icon name="bag" size={Math.round(40 * u)} color={paper.muted} />, bottom: data.listing.genre });
  const shown = facts.slice(0, square ? 3 : 4);
  const count = tall ? 2 : 3;
  const shots = images.screenshots.slice(0, count);
  const shotGap = Math.round(20 * u);
  const shotW = Math.floor((sheetW - sp * 2 - shotGap * (count - 1)) / count);
  // The page's height, roughly: when it fits it floats in the middle with all four corners round;
  // when it doesn't, it runs off the bottom edge (bottom corners square) rather than ending short.
  const sheetGap = Math.round(34 * u);
  const sheetH =
    sp * 2 + iconSize + sheetGap +
    (shown.length ? 52 * u + 17 * u * 1.3 + 48 * u + 20 * u * 1.3 + 16 * u + sheetGap : 0) +
    (shots.length ? Math.max(...shots.map((s) => shotW * s.ratio)) : 6 * 26 * u * 1.35);
  const headH = landscape ? 0 : headlineHeight(headline, square ? 76 : tall ? 124 : 96, W - pad * 2, 2) + 28 + (tall && o.showBadge ? 28 + 96 * 1.05 : 0) + (square ? 36 : tall ? 64 : 48);
  const floats = headH + sheetH <= PROMO_SIZES[format].height - pad * 2;
  const radius = 48 * u;
  const sheet = (
    <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, width: sheetW, padding: sp, gap: sheetGap, borderRadius: floats ? radius : `${radius}px ${radius}px 0 0`, background: paper.bg, border: `2px solid ${paper.border}`, color: paper.fg }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(30 * u) }}>
        <AppIcon src={images.icon} size={iconSize} p={p} />
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, gap: 6 * u }}>
          <div style={{ display: 'block', fontSize: 44 * u, fontWeight: 800, letterSpacing: -1, lineHeight: 1.1, lineClamp: 1 }}>{data.name}</div>
          {sub && <div style={{ display: 'block', fontSize: 26 * u, lineHeight: 1.3, color: paper.muted, lineClamp: 2 }}>{sub}</div>}
          <div style={{ display: 'flex', marginTop: 10 * u }}>
            <div style={{ display: 'flex', alignItems: 'center', height: 54 * u, padding: `0 ${34 * u}px`, borderRadius: 999, background: o.accent, color: luminance(o.accent) > 0.45 ? '#0a0a0a' : '#ffffff', fontSize: 26 * u, fontWeight: 800, letterSpacing: 0.5 }}>
              {get.toUpperCase()}
            </div>
          </div>
        </div>
      </div>
      {shown.length > 0 && (
        <div style={{ display: 'flex', paddingTop: 26 * u, paddingBottom: 26 * u, borderTop: `2px solid ${paper.border}`, borderBottom: `2px solid ${paper.border}` }}>
          {shown.map((f, i) => (
            <div key={i} style={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', gap: 8 * u, borderLeft: i ? `2px solid ${paper.border}` : 'none' }}>
              <div style={{ display: 'flex', fontSize: 17 * u, fontWeight: 600, letterSpacing: 1.2, color: paper.muted }}>{f.top}</div>
              <div style={{ display: 'flex', alignItems: 'center', height: 48 * u, fontSize: 42 * u, fontWeight: 800, letterSpacing: -1, color: paper.muted }}>{f.value}</div>
              <div style={{ display: 'flex', fontSize: 20 * u, color: paper.muted }}>{f.bottom}</div>
            </div>
          ))}
        </div>
      )}
      {shots.length > 0 ? (
        <div style={{ display: 'flex', gap: shotGap }}>
          {shots.map((s, i) => (
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            <img key={i} src={s.src} width={shotW} height={Math.round(shotW * s.ratio)} style={{ borderRadius: shotW * 0.09, border: `2px solid ${paper.border}` }} />
          ))}
        </div>
      ) : (
        <Tagline text={data.listing?.description.split('\n')[0] ?? ''} size={26 * u} p={{ ...p, muted: paper.muted }} lines={6} />
      )}
    </div>
  );
  if (landscape) {
    return (
      <Canvas format={format} p={p} pad={pad} row>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: leftW, paddingRight: 60, gap: 40 }}>
          <Headline text={headline} size={100} width={leftW - 60} p={p} lines={3} />
          {o.showBadge && <div style={{ display: 'flex' }}><Badge p={p} cta={o.cta} /></div>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: floats ? 'center' : 'flex-start', marginBottom: floats ? 0 : -pad - 600 }}>{sheet}</div>
      </Canvas>
    );
  }
  return (
    <Canvas format={format} p={p} pad={pad}>
      {floats && <div style={{ display: 'flex', flex: 1 }} />}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28, paddingBottom: square ? 36 : tall ? 64 : 48 }}>
        <Headline text={headline} size={square ? 76 : tall ? 124 : 96} width={W - pad * 2} p={p} align="center" lines={2} />
        {tall && o.showBadge && <Badge p={p} cta={o.cta} scale={1.05} />}
      </div>
      <div style={{ display: 'flex', ...(floats ? {} : { flex: 1, marginBottom: -pad - 600 }), flexDirection: 'column', alignItems: 'center' }}>{sheet}</div>
      {floats && <div style={{ display: 'flex', flex: 1 }} />}
    </Canvas>
  );
}

/** A laurel wreath: two branches of leaves curving up from the bottom, open at the top. */
function Laurel({ size, color }: { size: number; color: string }) {
  const c = 100;
  const R = 82;
  const rad = (d: number) => (d * Math.PI) / 180;
  const leaves: { x: number; y: number; angle: number; len: number }[] = [];
  // The left branch, from the bottom (105°) round to the top left (250°); the right one mirrors it.
  const N = 11;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const a = rad(105 + t * 140);
    const x = c + R * Math.cos(a);
    const y = c + R * Math.sin(a);
    const tangent = [-Math.sin(a), Math.cos(a)];
    const normal = [Math.cos(a), Math.sin(a)];
    const len = 26 - t * 9;
    for (const side of [1, -1]) {
      const dx = tangent[0] + side * 0.75 * normal[0];
      const dy = tangent[1] + side * 0.75 * normal[1];
      leaves.push({ x, y, angle: (Math.atan2(dx, -dy) * 180) / Math.PI, len: side < 0 ? len * 0.85 : len });
    }
  }
  const leaf = (len: number) => {
    const w = len * 0.36;
    return `M0,0 C${w},${-len * 0.3} ${w},${-len * 0.75} 0,${-len} C${-w},${-len * 0.75} ${-w},${-len * 0.3} 0,0 Z`;
  };
  const start = [c + R * Math.cos(rad(100)), c + R * Math.sin(rad(100))];
  const end = [c + R * Math.cos(rad(250)), c + R * Math.sin(rad(250))];
  const branch = (mirror: boolean) => (
    <g transform={mirror ? `translate(${c * 2} 0) scale(-1 1)` : undefined}>
      <path d={`M${start[0]},${start[1]} A${R},${R} 0 0 1 ${end[0]},${end[1]}`} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      {leaves.map((l, i) => <path key={i} d={leaf(l.len)} fill={color} transform={`translate(${l.x} ${l.y}) rotate(${l.angle})`} />)}
    </g>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 200 200">
      {branch(false)}
      {branch(true)}
    </svg>
  );
}

function Rated({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const pad = landscape ? 96 : tall ? 88 : 72;
  const headline = headlineOf(data, o);
  const sub = tagline(data, o);
  const hasRating = data.rating != null && data.ratingCount > 0;
  const dl = dlShown(data, o);
  const wreath = landscape ? 760 : square ? 520 : tall ? 820 : 640;
  const num = wreath * 0.27;
  const pickedFig = !o.figure && o.milestone && o.milestone !== 'auto' && o.milestone !== 'rating' ? milestoneOf(o.milestone, milestoneFacts(data)) : null;
  const typed = o.figure ?? pickedFig?.value;
  const typedLabel = o.figureLabel ?? (pickedFig ? pickedFig.label.toLowerCase() : undefined);
  const middle = typed ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: wreath * 0.02 }}>
      <div style={{ display: 'flex', fontSize: Math.min(num * 0.9, (wreath * 0.62) / (typed.length * 0.6)), fontWeight: 800, letterSpacing: -num * 0.04, lineHeight: 1, alignItems: 'center' }}>{figureText(typed, Math.min(num * 0.9, (wreath * 0.62) / (typed.length * 0.6)))}</div>
      {typedLabel && <div style={{ display: 'flex', fontSize: wreath * 0.045, color: p.muted }}>{typedLabel}</div>}
    </div>
  ) : hasRating ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: wreath * 0.02 }}>
      <div style={{ display: 'flex', fontSize: num, fontWeight: 800, letterSpacing: -num * 0.04, lineHeight: 1 }}>{data.rating!.toFixed(1)}</div>
      <StarRow rating={data.rating!} size={Math.round(wreath * 0.065)} gap={Math.round(wreath * 0.01)} empty={p.border} />
      <div style={{ display: 'flex', fontSize: wreath * 0.04, color: p.muted, marginTop: wreath * 0.01 }}>
        {fmtCompact(data.ratingCount)} rating{data.ratingCount === 1 ? '' : 's'}
      </div>
    </div>
  ) : dl ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: wreath * 0.02 }}>
      <div style={{ display: 'flex', fontSize: num * 0.9, fontWeight: 800, letterSpacing: -num * 0.04, lineHeight: 1 }}>{dl}</div>
      <div style={{ display: 'flex', fontSize: wreath * 0.045, color: p.muted }}>{o.figureLabel ?? 'downloads'}</div>
    </div>
  ) : (
    <AppIcon src={images.icon} size={wreath * 0.4} p={p} />
  );
  const badge = (
    <div style={{ display: 'flex', position: 'relative', flexShrink: 0, width: wreath, height: wreath }}>
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0 }}>
        <Laurel size={wreath} color={p.accent} />
      </div>
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: wreath, height: wreath, alignItems: 'center', justifyContent: 'center' }}>
        {middle}
      </div>
    </div>
  );
  const footerSize = square ? 64 : tall ? 96 : 80;
  if (landscape) {
    return (
      <Canvas format={format} p={p} pad={pad} row>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 820 }}>{badge}</div>
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'space-between', paddingLeft: 40 }}>
          <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', gap: 32 }}>
            <Headline text={headline} size={104} width={PROMO_SIZES[format].width - pad * 2 - 860} p={p} lines={3} />
            <Tagline text={sub} size={34} p={p} lines={3} />
          </div>
          <Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} />
        </div>
      </Canvas>
    );
  }
  return (
    <Canvas format={format} p={p} pad={pad}>
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: square ? 16 : tall ? 40 : 28 }}>
        {badge}
        <Headline text={headline} size={square ? 72 : tall ? 120 : 92} width={PROMO_SIZES[format].width - pad * 2} p={p} align="center" lines={2} />
        <Tagline text={sub} size={square ? 26 : tall ? 38 : 32} p={p} align="center" lines={2} />
      </div>
      <Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} />
    </Canvas>
  );
}

// Confetti for the Milestone card, the same on every render: a few festive colours, scattered
// around the edges so the number in the middle stays clear.
const CONFETTI_COLORS = ['#f59e0b', '#ec4899', '#22c55e', '#3b82f6', '#a855f7', '#ef4444'];

function confetti(width: number, height: number, accent: string, footer: number) {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pieces: { x: number; y: number; w: number; h: number; r: number; color: string; round: boolean }[] = [];
  const colors = [accent, ...CONFETTI_COLORS];
  for (let tries = 0; pieces.length < 46 && tries < 400; tries++) {
    const x = rand() * width;
    const y = rand() * height;
    // Keep clear of the middle (an ellipse around the number and headline).
    const dx = (x - width / 2) / (width * 0.5);
    const dy = (y - height * 0.47) / (height * 0.37);
    // ...and of the footer.
    if (dx * dx + dy * dy < 1 || y > height - footer) continue;
    const round = rand() < 0.35;
    const s = 12 + rand() * 18;
    pieces.push({ x, y, w: round ? s : s * 0.55, h: round ? s : s * 1.6, r: rand() * 180, color: colors[Math.floor(rand() * colors.length)], round });
  }
  return pieces;
}

function Milestone({ data, images, o, p }: Props) {
  const { format } = o;
  const landscape = format === '16x9';
  const tall = format === '9x16';
  const square = format === '1x1';
  const { width: W, height: H } = PROMO_SIZES[format];
  const pad = landscape ? 96 : tall ? 88 : 72;
  const headline = headlineOf(data, o);
  const sub = tagline(data, o);
  const m = pickMilestone(o.milestone, milestoneFacts(data), { downloads: shows(o, 'downloads'), countries: shows(o, 'countries') });
  // A typed figure or label wins over the milestone's own.
  const figure = o.figure || m ? { value: o.figure || m!.value, label: o.figureLabel ?? (o.figure ? '' : m!.label) } : null;
  const maxNum = square ? 250 : landscape ? 290 : tall ? 360 : 300;
  // Long figures (a version number, a typed one) get smaller to stay on the card.
  const numSize = figure ? Math.min(maxNum, Math.floor((W - pad * 2) / (figure.value.length * 0.62))) : maxNum;
  const footerSize = square ? 64 : tall ? 96 : 80;
  return (
    <Canvas format={format} p={p} pad={pad}>
      {confetti(W, H, p.accent, pad + footerSize + 40).map((c, i) => (
        <div key={i} style={{ display: 'flex', position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h, borderRadius: c.round ? 999 : 3, background: c.color, transform: `rotate(${c.r}deg)`, opacity: 0.9 }} />
      ))}
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: square ? 20 : 30 }}>
        <Eyebrow p={p} size={square ? 22 : tall ? 30 : 24} center>{o.eyebrow ?? 'MILESTONE'}</Eyebrow>
        {figure ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ display: 'flex', fontSize: numSize, fontWeight: 800, letterSpacing: -numSize * 0.05, lineHeight: 1, alignItems: 'center', color: p.fg }}>{figureText(figure.value, numSize)}</div>
            <div style={{ display: 'flex', fontSize: numSize * 0.13, fontWeight: 600, letterSpacing: numSize * 0.03, color: p.muted }}>{figure.label}</div>
          </div>
        ) : (
          <AppIcon src={images.icon} size={numSize * 0.9} p={p} />
        )}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, maxWidth: landscape ? 1300 : 920, marginTop: square ? 0 : 16 }}>
          <Headline text={headline} size={square ? 80 : tall ? 120 : 100} width={landscape ? 1300 : 920} p={p} align="center" lines={2} />
          <Tagline text={sub} size={square ? 28 : tall ? 38 : 32} p={p} align="center" lines={2} />
        </div>
      </div>
      <Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} />
    </Canvas>
  );
}

// --- More layouts: full-screen, steps, versus, notifications, screen wall, price tag ----------

/** A screenshot covering a box, top-aligned (the top of an app's screen says the most). */
function CoverShot({ shot, width, height, top = 0 }: { shot: { src: string; ratio: number }; width: number; height: number; top?: number }) {
  const imgH = Math.max(height, width * shot.ratio);
  const imgW = imgH / shot.ratio;
  return (
    <div style={{ display: 'flex', position: 'relative', width, height, overflow: 'hidden' }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={shot.src} width={imgW} height={imgH} style={{ position: 'absolute', left: (width - imgW) / 2, top: -top * (imgH - height) }} />
    </div>
  );
}

/** White type over a dark fade, whatever the style: for words laid over a screenshot. */
const onPhoto = (p: Palette): Palette => ({
  ...p,
  fg: '#ffffff',
  muted: 'rgba(255,255,255,0.78)',
  highlight: mix(p.accent, '#ffffff', 0.4),
  marker: undefined,
  badgeBg: '#ffffff',
  badgeFg: '#000000',
  surface: 'rgba(0,0,0,0.38)',
  border: 'rgba(255,255,255,0.16)',
});

/** The app's screen, edge to edge with no phone, and the words on a dark fade at the bottom. */
function FullScreen(props: Props) {
  const { data, images, o, p } = props;
  const shot = images.screenshots[0];
  if (!shot) return <Hook {...props} o={{ ...o, template: 'hook' }} />;
  const f = heroFrame(o.format);
  const headline = headlineOf(data, o);
  const sub = o.tagline ?? '';
  const q = onPhoto(p);
  const bg: React.CSSProperties = p.layer && p.layer !== 'bg' ? { opacity: 0 } : {};
  if (f.landscape) {
    // The screen fills the right of the card; the words sit beside it on the style's background.
    const shotW = 760;
    const colW = f.W - shotW - f.pad * 2 - 60;
    return (
      <Canvas format={o.format} p={p} pad={f.pad}>
        <div style={{ display: 'flex', position: 'absolute', right: 0, top: 0, ...bg }}>
          <CoverShot shot={shot} width={shotW} height={f.H} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between', width: colW }}>
          <div style={{ display: 'flex', ...vis(p, 'brand') }}><AppLine data={data} icon={images.icon} p={p} size={f.lineSize} /></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: f.gap }}>
            <Part id="head" p={p}><Headline text={headline} size={116} width={colW} p={p} lines={4} long /></Part>
            {sub && <Part id="extra" p={p} wide><Tagline text={sub} size={34} p={p} lines={3} /></Part>}
            {o.showBadge && <Part id="sub" p={p}><Badge p={p} cta={o.cta} /></Part>}
          </div>
          <div style={{ display: 'flex', height: 1 }} />
        </div>
      </Canvas>
    );
  }
  const colW = f.W - f.pad * 2;
  const headSize = f.square ? 88 : f.tall ? 128 : 112;
  const subSize = f.square ? 28 : f.tall ? 38 : 32;
  return (
    <Canvas format={o.format} p={q} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, ...bg }}>
        <CoverShot shot={shot} width={f.W} height={f.H} />
      </div>
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: f.W, height: f.H, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 38%, rgba(0,0,0,0.72) 68%, rgba(0,0,0,0.9) 100%)', ...bg }} />
      {/* The app's name on a dark pill over the status bar. */}
      <div style={{ display: 'flex', alignSelf: 'flex-start', padding: `${f.lineSize * 0.16}px ${f.lineSize * 0.4}px ${f.lineSize * 0.16}px ${f.lineSize * 0.16}px`, borderRadius: f.lineSize, background: 'rgba(0,0,0,0.45)', ...vis(p, 'brand') }}>
        <AppLine data={data} icon={images.icon} p={q} size={f.lineSize * 0.8} />
      </div>
      <div style={{ display: 'flex', flex: 1 }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: f.gap * 0.8, width: colW }}>
        <Part id="head" p={p}><Headline text={headline} size={headSize} width={colW} p={q} lines={3} long /></Part>
        {sub && <Part id="extra" p={p} wide><Tagline text={sub} size={subSize} p={q} lines={2} /></Part>}
        {o.showBadge && <Part id="sub" p={p}><div style={{ display: 'flex', marginTop: f.gap * 0.3 }}><Badge p={q} cta={o.cta} scale={f.square ? 0.8 : f.tall ? 1 : 0.9} /></div></Part>}
      </div>
    </Canvas>
  );
}

/** The lines a card lists (steps, rows, notifications): the card's own, else the description's features. */
const listLines = (data: PromoData, o: PromoOptions, max: number) =>
  noteBullets(o.notes ?? featureList(data.listing?.description ?? '').join('\n'), max);

/** How it works: up to three numbered steps, each a phone with its words under it. */
function Steps(props: Props) {
  const { data, images, o, p } = props;
  const f = heroFrame(o.format);
  const steps = listLines(data, o, 3);
  if (!steps.length) return <Screens {...props} o={{ ...o, template: 'screens' }} />;
  const shots = images.screenshots;
  const n = steps.length;
  const headline = headlineOf(data, o);
  const inner = f.W - f.pad * 2;
  const gap = f.landscape ? 64 : f.square ? 28 : 20;
  const colW = (inner - gap * (n - 1)) / n;
  const headSize = f.landscape ? 96 : f.square ? 76 : f.tall ? 116 : 96;
  const fs = f.landscape ? 32 : f.square ? 24 : f.tall ? 34 : 28;
  const dot = Math.round(fs * 1.9);
  const footerSize = f.square ? 60 : f.tall ? 84 : 72;
  const ratio = shots[0]?.ratio ?? 2.165;
  // The phones get what's left once the headline, the words under them and the footer have their room.
  const textBelow = dot + 16 + fs * 1.35 * 3 + 18;
  const room = f.H - f.top - f.pad - headlineHeight(headline, headSize, inner, 2) - f.gap * 2 - footerSize - 40 - textBelow;
  // Portrait cards are narrow for three phones: they fill their column (on 9:16 they may lean into the
  // gap a little), so they don't sit small in a lot of empty card.
  const phoneW = shots.length ? Math.floor(Math.min(colW * (f.landscape ? 0.62 : f.tall ? 1.04 : f.square ? 0.86 : 0.96), room / (ratio + 0.07))) : 0;
  const ids: LayerId[] = ['phone1', 'phone2', 'phone3'];
  return (
    <Canvas format={o.format} p={p} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      <Part id="head" p={p}><Headline text={headline} size={headSize} width={inner} p={p} align="center" lines={2} /></Part>
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', gap, marginTop: f.gap }}>
        {steps.map((s, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: colW, gap: 16, ...vis(p, ids[i]) }}>
            {phoneW > 0 && <Phone shot={shots[i % shots.length]} width={phoneW} p={p} shadow />}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: dot, height: dot, marginTop: phoneW ? 8 : 0, borderRadius: dot, background: p.accent, color: p.onAccent, fontSize: dot * 0.52, fontWeight: 800 }}>{i + 1}</div>
            <div style={{ display: 'block', width: colW, fontSize: fs, lineHeight: 1.35, textAlign: 'center', fontWeight: 600, lineClamp: 3 }}>{s}</div>
          </div>
        ))}
      </div>
      <Part id="sub" p={p} wide><div style={{ display: 'flex', flexDirection: 'column', flex: 1, paddingTop: 32 }}><Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} /></div></Part>
    </Canvas>
  );
}

/** A tick in an accent circle, or a cross in a quiet one. */
function Mark({ yes, size, p }: { yes: boolean; size: number; p: Palette }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: size, height: size, borderRadius: size, background: yes ? p.accent : 'transparent', border: yes ? 'none' : `${Math.max(2, size * 0.06)}px solid ${p.border}` }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke={yes ? p.onAccent : p.muted} strokeWidth={yes ? 3.2 : 2.6} strokeLinecap="round" strokeLinejoin="round">
        {yes ? <path d="M20 6 9 17l-5-5" /> : <path d="M18 6 6 18M6 6l12 12" />}
      </svg>
    </div>
  );
}

/** A comparison: what the app does, ticked for it and crossed for "other apps". */
function Versus(props: Props) {
  const { data, images, o, p } = props;
  const f = heroFrame(o.format);
  const max = { '1x1': 4, '4x5': 6, '9x16': 7, '16x9': 5 }[o.format];
  const rows = listLines(data, o, max);
  if (!rows.length) return <Download {...props} o={{ ...o, template: 'download' }} />;
  const headline = headlineOf(data, o);
  const others = o.eyebrow || 'Other apps';
  const tableW = f.landscape ? 1020 : f.W - f.pad * 2;
  const fs = f.landscape ? 32 : f.square ? 27 : f.tall ? 36 : 31;
  const rowH = Math.round(fs * 1.3 * 2 + fs * 0.9);
  const colW = Math.round(fs * 5.6);
  const markSize = Math.round(fs * 1.45);
  const headH = Math.round(fs * 3.4);
  const labelW = tableW - colW * 2 - fs * 1.6;
  const footerSize = f.square ? 60 : f.tall ? 88 : 76;
  const headSize = f.landscape ? 110 : f.square ? 80 : f.tall ? 124 : 100;
  const cell = (child: React.ReactNode, i: number) => (
    <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: rowH, borderTop: i ? `2px solid ${p.border}` : 'none' }}>{child}</div>
  );
  const table = (
    <div style={{ display: 'flex', width: tableW, padding: `0 ${fs * 0.8}px ${fs * 0.5}px`, borderRadius: 36, background: p.surface, border: `2px solid ${p.border}` }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: labelW }}>
        <div style={{ display: 'flex', height: headH }} />
        {rows.map((r, i) => cell(<div style={{ display: 'block', width: labelW - fs * 0.6, fontSize: fs, lineHeight: 1.3, fontWeight: 600, lineClamp: 2 }}>{r}</div>, i))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', width: colW }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', height: headH, paddingBottom: fs * 0.6, fontSize: fs * 0.8, color: p.muted, fontWeight: 600, textAlign: 'center' }}>{others}</div>
        {rows.map((_, i) => cell(<Mark yes={false} size={markSize} p={p} />, i))}
      </div>
      {/* The app's column, lifted on its own colour. */}
      <div style={{ display: 'flex', flexDirection: 'column', width: colW, marginTop: -fs * 0.6, paddingTop: fs * 0.6, borderRadius: 28, background: rgba(p.accent, 0.14), border: `3px solid ${rgba(p.accent, 0.55)}` }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: headH }}>
          <AppIcon src={images.icon} size={Math.round(headH * 0.7)} p={p} />
        </div>
        {rows.map((_, i) => cell(<Mark yes size={markSize} p={p} />, i))}
      </div>
    </div>
  );
  if (f.landscape) {
    return (
      <Canvas format={o.format} p={p} pad={f.pad}>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', gap: 80 }}>
          <div style={{ display: 'flex', flex: 1 }}><Headline text={headline} size={headSize} width={f.W - f.pad * 2 - tableW - 80} p={p} lines={4} /></div>
          {table}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', paddingTop: 32 }}><Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} /></div>
      </Canvas>
    );
  }
  return (
    <Canvas format={o.format} p={p} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap: f.gap * 1.4 }}>
        <Headline text={headline} size={headSize} width={tableW} p={p} lines={3} />
        {table}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', paddingTop: 36 }}><Footer data={data} icon={images.icon} o={o} p={p} size={footerSize} /></div>
    </Canvas>
  );
}

/** One notification as the Lock Screen shows it. */
function Notification({ data, icon, text, when, width, fs, p }: { data: PromoData; icon: string | null; text: string; when: string; width: number; fs: number; p: Palette }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: fs * 0.75, width, padding: fs * 0.75, borderRadius: fs * 1.5, background: p.surface, border: `2px solid ${p.border}` }}>
      <AppIcon src={icon} size={Math.round(fs * 2.3)} p={p} />
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: fs * 0.15 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, fontSize: fs }}>
          <span style={{ fontWeight: 700 }}>{data.name}</span>
          <span style={{ color: p.muted, fontSize: fs * 0.85 }}>{when}</span>
        </div>
        <div style={{ display: 'block', fontSize: fs, lineHeight: 1.3, color: p.fg, lineClamp: 2 }}>{text}</div>
      </div>
    </div>
  );
}

/** A Lock Screen: the time, the app's notifications stacked under it, and the words at the bottom. */
function Notify({ data, images, o, p }: Props) {
  const f = heroFrame(o.format);
  const max = f.square ? 2 : 3;
  const lines = listLines(data, o, max);
  const notes = lines.length ? lines : [tagline(data, o) || `${data.name} is on the App Store`];
  const headline = headlineOf(data, o);
  const sub = tagline(data, o);
  const now = new Date();
  const day = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const WHEN = ['now', '2m ago', '9m ago'];
  const ids: LayerId[] = ['head', 'extra', 'sub'];
  const clockSize = f.landscape ? 190 : f.square ? 170 : f.tall ? 260 : 220;
  const fs = f.landscape ? 30 : f.square ? 28 : f.tall ? 36 : 32;
  const headSize = f.landscape ? 104 : f.square ? 76 : f.tall ? 116 : 96;
  const lockW = f.landscape ? 820 : f.W - f.pad * 2;
  const lock = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: lockW, gap: fs * 0.55 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: fs, ...vis(p, 'brand') }}>
        <div style={{ display: 'flex', fontSize: fs * 1.1, fontWeight: 600, color: p.muted }}>{day}</div>
        <div style={{ display: 'flex', fontSize: clockSize, fontWeight: 700, letterSpacing: -clockSize * 0.04, lineHeight: 1 }}>9:41</div>
      </div>
      {notes.map((t, i) => (
        <div key={i} style={{ display: 'flex', ...vis(p, ids[i]) }}>
          <Notification data={data} icon={images.icon} text={t} when={WHEN[i]} width={lockW} fs={fs} p={p} />
        </div>
      ))}
    </div>
  );
  const words = (w: number) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: f.gap * 0.7, width: w, ...vis(p, 'brand') }}>
      <Headline text={headline} size={headSize} width={w} p={p} lines={3} align={f.landscape ? 'left' : 'center'} />
      {sub && !f.square && <Tagline text={sub} size={f.tall ? 36 : 30} p={p} lines={2} align={f.landscape ? 'left' : 'center'} />}
      {o.showBadge && <div style={{ display: 'flex', justifyContent: f.landscape ? 'flex-start' : 'center' }}><Badge p={p} cta={o.cta} scale={f.square ? 0.75 : 0.9} /></div>}
    </div>
  );
  if (f.landscape) {
    return (
      <Canvas format={o.format} p={p} pad={f.pad} row>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center' }}>{words(f.W - f.pad * 2 - lockW - 90)}</div>
        <div style={{ display: 'flex', alignItems: 'center', marginLeft: 90 }}>{lock}</div>
      </Canvas>
    );
  }
  return (
    <Canvas format={o.format} p={p} pad={`${f.top - (f.tall ? 40 : 0)}px ${f.pad}px ${f.pad}px`}>
      <div style={{ display: 'flex', justifyContent: 'center' }}>{lock}</div>
      <div style={{ display: 'flex', flex: 1 }} />
      {words(f.W - f.pad * 2)}
    </Canvas>
  );
}

/** A tilted wall of the app's screens, with the icon, words and badge on a panel in the middle. */
function Wall(props: Props) {
  const { data, images, o, p } = props;
  const shots = images.screenshots;
  if (!shots.length) return <Download {...props} o={{ ...o, template: 'download' }} />;
  const f = heroFrame(o.format);
  const headline = headlineOf(data, o);
  const sub = tagline(data, o);
  const bgLayer = !p.layer || p.layer === 'bg';
  // Columns of screens, every other one half a screen lower, tilted as one board. Each tile is
  // placed by hand and only the ones that land on the card are drawn (a board of off-card
  // images is slow and gave the rasteriser trouble).
  const tileW = f.landscape ? 300 : f.tall ? 300 : 260;
  const tileH = tileW * shots[0].ratio;
  const gap = Math.round(tileW * 0.1);
  const angle = (-14 * Math.PI) / 180;
  const reach = Math.hypot(f.W, f.H) / 2 + Math.hypot(tileW, tileH) / 2;
  const half = Math.ceil(reach / (tileW + gap)) + 1;
  const tiles: { x: number; y: number; s: (typeof shots)[number] }[] = [];
  for (let c = -half; c <= half; c++) {
    const rowsHalf = Math.ceil(reach / (tileH + gap)) + 1;
    for (let r = -rowsHalf; r <= rowsHalf; r++) {
      // The tile's centre on the untilted board, around the card's centre…
      const bx = c * (tileW + gap);
      const by = r * (tileH + gap) + (c % 2 ? (tileH + gap) / 2 : 0);
      // …and where the tilt puts it: drawn only when some of it is on the card.
      const x = bx * Math.cos(angle) - by * Math.sin(angle);
      const y = bx * Math.sin(angle) + by * Math.cos(angle);
      const edge = Math.hypot(tileW, tileH) / 2;
      if (Math.abs(x) - edge > f.W / 2 || Math.abs(y) - edge > f.H / 2) continue;
      const i = ((((c * 5 + r * 3) % shots.length) + shots.length) % shots.length);
      tiles.push({ x: f.W / 2 + x - tileW / 2, y: f.H / 2 + y - tileH / 2, s: shots[i] });
    }
  }
  const board = tiles.map((t, i) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img key={i} src={t.s.src} width={tileW} height={tileH} style={{ position: 'absolute', left: t.x, top: t.y, width: tileW, height: tileH, borderRadius: tileW * 0.09, transform: 'rotate(-14deg)' }} />
  ));
  const panelW = f.landscape ? 1000 : f.W - f.pad * 2 - (f.square ? 40 : 60);
  const inner = panelW - (f.square ? 100 : 140);
  const iconSize = f.square ? 120 : f.tall ? 190 : f.landscape ? 150 : 160;
  const headSize = f.square ? 76 : f.tall ? 104 : f.landscape ? 92 : 92;
  return (
    <Canvas format={o.format} p={p} pad={0}>
      {bgLayer && board}
      {bgLayer && <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: f.W, height: f.H, background: rgba(p.background, 0.35) }} />}
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {/* The panel's own colour is part of the background layer; what's on it rises in on its own. */}
        <div
          style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', width: panelW, gap: f.gap * 0.8, padding: `${f.square ? 56 : 80}px ${(panelW - inner) / 2 - 3}px`, borderRadius: 64,
            // No CSS shadow: resvg can crash the whole process on a box-shadow's blur filter.
            border: `3px solid ${bgLayer ? rgba(p.fg, 0.12) : 'transparent'}`,
            ...(bgLayer ? { backgroundColor: p.background, ...(p.image ? { backgroundImage: p.image } : {}) } : {}),
          }}
        >
          <Part id="brand" p={p}><AppIcon src={images.icon} size={iconSize} p={p} /></Part>
          <Part id="head" p={p}><Headline text={headline} size={headSize} width={inner} p={p} align="center" lines={3} /></Part>
          {sub && <Part id="extra" p={p} wide><Tagline text={sub} size={f.square ? 26 : f.tall ? 34 : 30} p={p} align="center" lines={2} /></Part>}
          {o.showBadge && <Part id="sub" p={p}><Badge p={p} cta={o.cta} scale={f.square ? 0.8 : 0.95} /></Part>}
        </div>
      </div>
    </Canvas>
  );
}

/** The price on a swing tag (with the old one struck out, when typed), over the phones. */
function PriceTag(props: Props) {
  const { data, images, o, p } = props;
  const price = data.listing?.price || '';
  const figure = o.figure || price;
  if (!figure) return <Download {...props} o={{ ...o, template: 'download' }} />;
  const f = heroFrame(o.format);
  const free = /^free$/i.test(figure);
  const eyebrow = o.eyebrow ?? (free ? 'FREE TO DOWNLOAD' : 'ON THE APP STORE');
  const headline = headlineOf(data, o);
  const sub = o.tagline ?? '';
  const was = o.figureLabel ?? '';
  const shots = images.screenshots.slice(0, 2);
  const tagSize = f.landscape ? 170 : f.square ? 130 : f.tall ? 200 : 170;
  const fit = Math.min(tagSize, Math.floor((f.colW * 0.82) / (figure.length * 0.6)));
  const headSize = f.landscape ? 96 : f.square ? 74 : f.tall ? 104 : 90;
  const hole = Math.round(fit * 0.2);
  const tag = (
    <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'flex-start', gap: fit * 0.3, marginLeft: 12, padding: `${fit * 0.12}px ${fit * 0.4}px ${fit * 0.12}px ${fit * 0.3}px`, borderRadius: fit * 0.2, background: p.accent, color: p.onAccent, transform: 'rotate(-5deg)' }}>
      <div style={{ display: 'flex', width: hole, height: hole, borderRadius: hole, background: p.background, border: `${Math.max(3, hole * 0.15)}px solid ${rgba(p.onAccent, 0.5)}` }} />
      <div style={{ display: 'flex', fontSize: fit, fontWeight: 800, letterSpacing: -fit * 0.04, lineHeight: 1.05 }}>{figure}</div>
    </div>
  );
  const text = (
    <div style={{ display: 'flex', flexDirection: 'column', width: f.colW, gap: f.gap * 0.8 }}>
      <Part id="brand" p={p}><Eyebrow p={p} size={f.square ? 20 : f.tall ? 28 : 24}>{eyebrow}</Eyebrow></Part>
      <Part id="extra" p={p}>
        <div style={{ display: 'flex', alignItems: 'center', gap: fit * 0.3, marginTop: f.gap * 0.3 }}>
          {tag}
          {was && (
            <div style={{ display: 'flex', position: 'relative', fontSize: fit * 0.45, fontWeight: 700, color: p.muted }}>
              {was}
              <div style={{ display: 'flex', position: 'absolute', left: -6, right: -6, top: '52%', height: Math.max(4, fit * 0.04), background: p.muted, transform: 'rotate(-8deg)' }} />
            </div>
          )}
        </div>
      </Part>
      <Part id="head" p={p}><Headline text={headline} size={headSize} width={f.colW} p={p} lines={3} /></Part>
      {sub && <Part id="sub" p={p} wide><Tagline text={sub} size={f.square ? 28 : f.tall ? 38 : 32} p={p} lines={2} /></Part>}
      {f.side && o.showBadge && <Part id="sub" p={p}><Badge p={p} cta={o.cta} scale={f.square ? 0.8 : 0.95} /></Part>}
    </div>
  );
  const textH = f.lineSize + f.gap + 60 + fit * 1.3 + f.gap + headlineHeight(headline, headSize, f.colW, 3) + (sub ? 90 : 0) + f.gap * 2;
  const phoneW = f.landscape ? 480 : f.square ? 400 : f.tall ? 620 : 520;
  return (
    <Canvas format={o.format} p={p} pad={`${f.top}px ${f.pad}px ${f.pad}px`}>
      {shots.length > 0 &&
        (f.side ? (
          <PhonePair shots={shots} width={phoneW} p={p} left={f.pad + f.colW + (f.landscape ? 120 : 40)} top={f.landscape ? 170 : 250} canvasW={f.W} backRight />
        ) : (
          <PhonePair shots={shots} width={phoneW} p={p} left={f.W - phoneW - (f.tall ? 40 : 30)} top={Math.min(Math.max(f.top + textH + 40, f.H * 0.44), f.H * (f.tall ? 0.64 : 0.62))} canvasW={f.W} />
        ))}
      {f.side ? (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
          <HeroHeader {...props} f={f} />
          {text}
          <div style={{ display: 'flex', height: 1 }} />
        </div>
      ) : (
        <>
          <HeroHeader {...props} f={f} />
          <div style={{ display: 'flex', marginTop: f.gap }}>{text}</div>
        </>
      )}
    </Canvas>
  );
}

const TEMPLATES: Record<PromoTemplateId, (props: Props) => React.ReactElement> = {
  launch: Launch,
  hook: Hook,
  spotlight: Spotlight,
  cascade: Cascade,
  number: BigNumber,
  quote: QuoteHook,
  update: Update,
  screens: Screens,
  loved: Loved,
  reviews: Reviews,
  highlight: Highlight,
  download: Download,
  feature: Feature,
  store: Store,
  rated: Rated,
  milestone: Milestone,
  bleed: FullScreen,
  steps: Steps,
  versus: Versus,
  notify: Notify,
  wall: Wall,
  offer: PriceTag,
};

export function PromoCard({ data, images, o }: { data: PromoData; images: PromoImages; o: PromoOptions }) {
  const T = TEMPLATES[o.template];
  const p = { ...palette(o.style, o.accent, o.frameColor, o.type), backdropSrc: images.backdrop, grainSrc: images.grain, layer: o.layer };
  return <T data={data} images={images} o={o} p={p} />;
}
