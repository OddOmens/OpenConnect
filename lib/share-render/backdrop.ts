// Colour and texture for the promo cards, worked out before a card is drawn:
// - iconAccent: the app's brand colour, read from its icon (the "Match icon" accent).
// - backdrop: the soft mesh of colour behind the Aura and Ink styles, and the film grain the
//   darker styles get. Both are small PNGs (data: URIs) that the card stretches to its size, so
//   resvg never blurs anything at full size.

import { Resvg } from '@resvg/resvg-js';
import type { PromoFormatId, PromoStyleId } from '@/lib/prefs';

const FALLBACK = '#3b82f6';

// --- Colour maths --------------------------------------------------------------------------

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

export function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function fromHsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

/** The same hue turned by `deg`, for the mesh's second and third colours. */
const turn = (hex: string, deg: number, dl = 0) => {
  const [h, s, l] = toHsl(hex);
  return fromHsl(h + deg, s, Math.max(0, Math.min(1, l + dl)));
};

// --- Accent from the icon ------------------------------------------------------------------

const accents = new Map<string, string>();

/**
 * The icon's most prominent saturated colour, nudged to a lightness that works both as a
 * background and as text on white. Icons with no colour of their own (white on black) give the
 * default blue.
 */
export function iconAccent(icon: string | null): string {
  if (!icon) return FALLBACK;
  const known = accents.get(icon);
  if (known) return known;
  let accent = FALLBACK;
  try {
    const N = 40;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${N}" height="${N}"><image width="${N}" height="${N}" xlink:href="${icon}"/></svg>`;
    const px = new Resvg(svg).render().pixels;
    // Hue buckets of 15°, each pixel weighted by how vivid it is.
    const buckets = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 200) continue;
      const hex = toHex([px[i], px[i + 1], px[i + 2]]);
      const [h, s, l] = toHsl(hex);
      if (s < 0.28 || l < 0.12 || l > 0.92) continue; // greys, near-black and near-white
      const w = s * (1 - Math.abs(l - 0.5) * 1.4);
      const b = buckets[Math.floor(h / 15) % 24];
      b.w += w;
      b.r += px[i] * w;
      b.g += px[i + 1] * w;
      b.b += px[i + 2] * w;
    }
    // Neighbouring buckets count together, so a hue split across a boundary isn't undercounted.
    let best = -1;
    let bestW = 0;
    buckets.forEach((b, i) => {
      const w = b.w + 0.5 * (buckets[(i + 23) % 24].w + buckets[(i + 1) % 24].w);
      if (w > bestW) {
        bestW = w;
        best = i;
      }
    });
    // At least ~4% of the icon has to be that colour, else it's an accent dot, not the brand.
    if (best >= 0 && buckets[best].w > N * N * 0.04 * 0.5) {
      const b = buckets[best];
      const [h, s, l] = toHsl(toHex([b.r / b.w, b.g / b.w, b.b / b.w]));
      accent = fromHsl(h, Math.max(0.55, Math.min(0.9, s)), Math.max(0.42, Math.min(0.56, l)));
    }
  } catch {
    // unreadable icon: the default
  }
  accents.set(icon, accent);
  if (accents.size > 200) accents.delete(accents.keys().next().value!);
  return accent;
}

// --- Backdrops -----------------------------------------------------------------------------

const backdrops = new Map<string, string | null>();

const png = (svg: string) => `data:image/png;base64,${Buffer.from(new Resvg(svg).render().asPng()).toString('base64')}`;

/** Blurred blobs of colour on a small canvas: scaled up, it's a smooth mesh gradient. */
function mesh(w: number, h: number, base: string, blobs: { x: number; y: number; r: number; color: string; o: number }[]) {
  const blur = Math.min(w, h) * 0.16;
  const circles = blobs.map((b) => `<circle cx="${b.x * w}" cy="${b.y * h}" r="${b.r * Math.min(w, h)}" fill="${b.color}" fill-opacity="${b.o}"/>`).join('');
  return png(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>` +
      `<rect width="${w}" height="${h}" fill="${base}"/><g filter="url(#b)">${circles}</g></svg>`,
  );
}

/**
 * The style's background picture at a fraction of the card size (the card stretches it), or null
 * for the styles that are plain colour or CSS gradients.
 */
export function backdrop(style: PromoStyleId, accent: string, width: number, height: number): string | null {
  if (style !== 'aura' && style !== 'ink') return null;
  const key = `${style}|${accent}|${width}x${height}`;
  if (backdrops.has(key)) return backdrops.get(key)!;
  const w = Math.round(width / 8);
  const h = Math.round(height / 8);
  let out: string | null = null;
  try {
    out =
      style === 'aura'
        ? mesh(w, h, '#f6f5f4', [
            { x: 0.05, y: 0.12, r: 0.55, color: turn(accent, -28, 0.18), o: 0.55 },
            { x: 0.98, y: 0.3, r: 0.5, color: turn(accent, 32, 0.14), o: 0.5 },
            { x: 0.45, y: 1.02, r: 0.7, color: accent, o: 0.55 },
            { x: 0.6, y: 0.55, r: 0.35, color: '#ffffff', o: 0.6 },
          ])
        : // Close to the accent only: warm hues turned further mix to mud over black.
          mesh(w, h, '#07070a', [
            { x: 0.1, y: -0.08, r: 0.5, color: turn(accent, -10, -0.08), o: 0.38 },
            { x: 1.02, y: 0.5, r: 0.42, color: turn(accent, 10), o: 0.22 },
            { x: 0.45, y: 1.08, r: 0.78, color: accent, o: 0.6 },
          ]);
  } catch {
    out = null;
  }
  backdrops.set(key, out);
  if (backdrops.size > 60) backdrops.delete(backdrops.keys().next().value!);
  return out;
}

const grains = new Map<string, string | null>();

/**
 * Film grain: fine white-and-black noise, drawn over the darker styles at a few percent so large
 * areas of flat colour don't band or look like a template. Half size (so 2 px grain), per format.
 */
export function grain(format: PromoFormatId, width: number, height: number): string | null {
  if (grains.has(format)) return grains.get(format)!;
  let out: string | null = null;
  try {
    const w = Math.round(width / 2);
    const h = Math.round(height / 2);
    out = png(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${w}" height="${h}" filter="url(#n)"/></svg>`,
    );
  } catch {
    out = null;
  }
  grains.set(format, out);
  return out;
}

const shadows = new Map<string, string | null>();

/**
 * A soft shadow for a phone: a blurred rounded rectangle on a small canvas, stretched to the
 * phone's size (plus room for the blur). Far cheaper than a CSS box-shadow, which resvg blurs at
 * full size. `ratio` is the phone's height / width.
 */
export function phoneShadow(ratio: number): string | null {
  const key = ratio.toFixed(2);
  if (shadows.has(key)) return shadows.get(key)!;
  let out: string | null = null;
  try {
    const w = 60;
    const h = Math.round(w * ratio);
    const m = 24; // room for the blur, on every side: 0.4 of the width
    out = png(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w + m * 2}" height="${h + m * 2}"><defs><filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter></defs>` +
        `<rect x="${m}" y="${m}" width="${w}" height="${h}" rx="${w * 0.17}" fill="#000" filter="url(#s)"/></svg>`,
    );
  } catch {
    out = null;
  }
  shadows.set(key, out);
  return out;
}
