import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { App, CreativeId } from '../shared/types';
import { creativeOf, creativeShots, creativeSize, safeArea } from '../shared/creatives';
import { DEVICES } from '../shared/devices';
import { assetUrl, Frame, Headline } from './SlideView';
import { fontStack, headlineLineHeight, isRtl, viewLanguage } from '../shared/locales';
import { fillCss } from './background';

/** What the editor measures on a drawn asset, for its checklist. Never used by the export. */
export interface CreativeFit {
  /** some text is outside Apple's art safe area */
  textOutside: boolean;
  /** a screenshot reaches past the left or right edge of the safe area */
  shotsOutside: boolean;
  /** text and screenshots overlap */
  overlap: boolean;
}

/** One screenshot's place: its center relative to the group's anchor, its scale and stacking. */
interface Placement {
  i: number;
  /** horizontal center, relative to the anchor */
  center: number;
  /** distance from the fan's front, used for stacking and (rise) how far it drops */
  step: number;
  scale: number;
}

/**
 * A product page header or search results asset at native size. Text and screenshots are laid out around
 * the center of Apple's art safe area; the background runs to the edges for the crops each device makes.
 */
export function CreativeView({
  app,
  id,
  sizeKey,
  safeGuide,
  onFit,
}: {
  app: App;
  id: CreativeId;
  /** export size; defaults to the asset's own choice */
  sizeKey?: string;
  safeGuide?: boolean;
  /** editor only: called when what's inside or outside the safe area changes */
  onFit?: (fit: CreativeFit) => void;
}) {
  const {
    size: [W, H],
  } = creativeSize(app, id, sizeKey);
  const c = creativeOf(app, id);
  const t = app.theme;
  const pal = t.palettes.primary;
  const textColor = c.colors.text || pal.textColor;
  const subtitleColor = c.colors.subtitle || pal.subtitleColor;
  const accent = c.colors.accent || pal.accentColor;
  const safe = safeArea(id, W, H);
  const u = safe.h / 1000; // sizes follow the safe area, so text stays inside it on every crop
  const shots = creativeShots(app, c);
  const pos = c.textPosition;
  const showText = pos !== 'none';
  const rise = c.arrangement === 'rise';
  // Rising screenshots with centered text: the text sits at the top of the safe area, screenshots below.
  const textOnTop = rise && pos === 'center';
  const cx = W / 2;
  const cy = H / 2;

  // The header's safe area is short and wide, so its type runs a little larger against it.
  const k = id === 'header' ? 1.3 : 1;
  const lk = k * c.lockupScale;
  const textWidth = safe.w * (c.textWidth ?? (textOnTop ? 0.7 : pos === 'center' ? 0.46 : 0.5));
  const headlineSize = (t.headlineSize / 86) * 150 * u * k * c.headlineScale;
  const textLeft = pos === 'center' ? cx - textWidth / 2 : pos === 'right' ? safe.x + safe.w - textWidth : safe.x;
  const textRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const text = showText && (
    <div
      ref={textRef}
      dir={isRtl(app.activeLang) ? 'rtl' : undefined}
      style={{
        position: 'absolute',
        width: textWidth,
        left: textLeft,
        top: textOnTop ? safe.y + c.textOffsetY * safe.h : cy + c.textOffsetY * safe.h,
        transform: textOnTop ? undefined : 'translateY(-50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: pos === 'center' ? 'center' : 'flex-start',
        textAlign: pos === 'center' ? 'center' : 'start',
        color: textColor,
        zIndex: 3,
      }}
    >
      {c.lockup && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 34 * u * lk, marginBottom: 56 * u * lk }}>
          {app.iconAssetId && (
            <img
              src={assetUrl(app.id, app.iconAssetId)}
              alt=""
              style={{ width: 150 * u * lk, height: 150 * u * lk, borderRadius: 150 * u * lk * 0.225, display: 'block', boxShadow: `0 ${8 * u}px ${28 * u}px rgba(0,0,0,0.25)` }}
            />
          )}
          <span style={{ fontSize: 96 * u * lk, fontWeight: 700, letterSpacing: '-0.02em' }}>{app.name}</span>
        </div>
      )}
      {c.headline && (
        <h1
          style={{
            margin: 0,
            position: 'relative',
            isolation: 'isolate',
            fontSize: headlineSize,
            fontWeight: t.headlineWeight,
            lineHeight: headlineLineHeight(t.lineHeight, app.activeLang),
            letterSpacing: `${t.letterSpacing}em`,
            whiteSpace: 'pre-line',
            textWrap: 'balance',
          }}
        >
          <Headline text={c.headline} accent={accent} marks={{ style: t.annotation, color: t.annotation.color || accent, u }} />
        </h1>
      )}
      {c.subtitle && (
        <p style={{ margin: `${34 * u}px 0 0`, fontSize: headlineSize * 0.42, lineHeight: 1.3, color: subtitleColor, whiteSpace: 'pre-line', textWrap: 'balance' }}>
          {c.subtitle.replace(/\\n/g, '\n')}
        </p>
      )}
    </div>
  );

  // Screenshots: one or two groups (two when the text sits between them), each laid out by the
  // arrangement inside its part of the safe area. Shrunk below when a group wouldn't fit its room.
  const frameTheme = c.frame === 'style' ? t : { ...t, frame: { ...t.frame, kind: c.frame } };
  // With the text on top, the screenshots start just below it. Its height is only known once drawn, so
  // estimate it from the lines (explicit and wrapped at ~0.55 em per character); the checklist measures.
  const estimateText = () => {
    const lines = (str: string, size: number) =>
      str
        .replace(/\*/g, '')
        .replace(/\\n/g, '\n')
        .split('\n')
        .reduce((n, l) => n + Math.max(1, Math.ceil((l.length * size * 0.55) / textWidth)), 0);
    const lockup = c.lockup ? (150 + 56) * u * lk : 0;
    const lh = headlineLineHeight(t.lineHeight, app.activeLang);
    const headline = c.headline ? lines(c.headline, headlineSize) * headlineSize * lh : 0;
    const sub = c.subtitle ? 34 * u + lines(c.subtitle, headlineSize * 0.42) * headlineSize * 0.42 * 1.3 : 0;
    return lockup + headline + sub;
  };
  const riseTop = textOnTop
    ? Math.min(safe.y + safe.h * 0.8, Math.max(safe.y + safe.h * 0.3, safe.y + c.textOffsetY * safe.h + (showText ? estimateText() : 0) + 50 * u))
    : safe.y + safe.h * 0.12;
  let shotH = safe.h * c.shotScale * (c.arrangement === 'hero' ? 1.3 : 1);
  // Rising screenshots run past the bottom edge, so they're at least tall enough to get there.
  if (rise) shotH = Math.max(shotH, (H - riseTop) * 1.12);
  const aspectOf = (i: number) => {
    const a = app.assets[shots[i].assetId];
    return a.width / a.height;
  };
  const widthOf = (i: number) => shotH * aspectOf(i);
  const rad = (c.tilt * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(rad)), Math.abs(Math.sin(rad))];
  /** Half the horizontal reach of a (turned, scaled) screenshot. */
  const halfReach = (i: number, scale: number) => ((widthOf(i) * cos + shotH * sin) * scale) / 2;

  // A fan: the first shot in front at the anchor, the rest stepped outward (toward `dir`, or alternating
  // both ways for 0) and slightly smaller behind it.
  const stepOf = (n: number, dir: -1 | 0 | 1) => (dir === 0 ? (n === 0 ? 0 : (n % 2 ? -1 : 1) * Math.ceil(n / 2)) : n * dir);
  const fanned = (indexes: number[], dir: -1 | 0 | 1, spread: number, shrink: number): Placement[] =>
    indexes.map((i, n) => {
      const step = stepOf(n, dir);
      return { i, step, scale: step === 0 ? 1 : Math.pow(shrink, Math.abs(step)), center: step * widthOf(i) * spread * c.shotSpacing };
    });
  // A row: side by side in order, the same size; centered on the anchor, or running outward from it.
  const rowed = (indexes: number[], dir: -1 | 0 | 1): Placement[] => {
    const gap = shotH * (0.12 * c.shotSpacing - 0.06);
    const at: number[] = [];
    indexes.forEach((i, n) => at.push(n === 0 ? 0 : at[n - 1] + (widthOf(indexes[n - 1]) + widthOf(i)) / 2 + gap));
    const mid = indexes.length ? (at[at.length - 1] + (widthOf(indexes[indexes.length - 1]) - widthOf(indexes[0])) / 2) / 2 : 0;
    return indexes.map((i, n) => ({ i, step: dir === 0 ? Math.abs(n - (indexes.length - 1) / 2) : n, scale: 1, center: dir === 0 ? at[n] - mid : at[n] * dir }));
  };
  const placed = (indexes: number[], dir: -1 | 0 | 1): Placement[] => {
    if (c.arrangement === 'row') return rowed(indexes, dir);
    if (c.arrangement === 'hero') return fanned(indexes.slice(0, 1), dir, 0, 1);
    if (rise) return fanned(indexes, dir, 0.75, 0.94);
    return fanned(indexes, dir, 0.62, 0.88);
  };
  /** How far a group reaches left and right of its anchor. */
  const extent = (p: Placement[]) => ({
    left: -Math.min(0, ...p.map((x) => x.center - halfReach(x.i, x.scale))),
    right: Math.max(0, ...p.map((x) => x.center + halfReach(x.i, x.scale))),
  });

  interface Group {
    indexes: number[];
    dir: -1 | 0 | 1;
    x0: number;
    x1: number;
    /** inner: the front shot touches the edge next to the text; middle: exactly centered; balanced: centered, kept in the room */
    anchor: 'inner' | 'middle' | 'balanced';
  }
  const idx = shots.map((_, i) => i);
  const groups: Group[] = [];
  if (pos === 'center' && !textOnTop) {
    // Screenshots hug the text so they stay inside the safe area on narrow crops.
    const edge = textWidth / 2 + 30 * u;
    groups.push({ indexes: idx.filter((i) => i % 2 === 0), dir: -1, x0: safe.x, x1: cx - edge, anchor: 'inner' });
    groups.push({ indexes: idx.filter((i) => i % 2 === 1), dir: 1, x0: cx + edge, x1: safe.x + safe.w, anchor: 'inner' });
  } else if (pos === 'left') {
    // Start just after the text, so the two never overlap however many shots there are.
    groups.push({ indexes: idx, dir: 0, x0: safe.x + textWidth + 50 * u, x1: safe.x + safe.w, anchor: 'balanced' });
  } else if (pos === 'right') {
    groups.push({ indexes: idx, dir: 0, x0: safe.x, x1: safe.x + safe.w - textWidth - 50 * u, anchor: 'balanced' });
  } else {
    groups.push({ indexes: idx, dir: 0, x0: safe.x, x1: safe.x + safe.w, anchor: c.arrangement === 'fan' ? 'middle' : 'balanced' });
  }

  // Scale screenshots down so every group fits its room.
  const ratio = Math.min(
    1,
    ...groups.map((g) => {
      const e = extent(placed(g.indexes, g.dir));
      const width = e.left + e.right;
      return width > g.x1 - g.x0 && width > 0 ? (g.x1 - g.x0) / width : 1;
    }),
  );
  shotH *= ratio;

  const offX = c.shotOffsetX * safe.w;
  const offY = c.shotOffsetY * safe.h;
  // Rising: the front screenshot's top on a line in the safe area, low enough that every one runs off the bottom.
  const top = rise ? Math.max(riseTop, H - shotH * 0.88) : cy - shotH / 2;
  const device = (p: Placement, x: number) => {
    const s = shots[p.i];
    const a = app.assets[s.assetId];
    const frameW = widthOf(p.i);
    const turn = c.tilt ? `rotate(${c.tilt}deg) ` : '';
    return (
      <div
        key={p.i}
        data-shot=""
        style={{
          position: 'absolute',
          left: x + p.center - frameW / 2 + offX,
          top: top + offY + (rise ? Math.abs(p.step) * shotH * 0.07 : 0),
          transform: `${turn}scale(${p.scale})`,
          transformOrigin: rise ? '50% 0' : '50% 50%',
          zIndex: 2 - Math.abs(Math.round(p.step)),
        }}
      >
        <Frame
          app={app}
          theme={frameTheme}
          asset={a}
          width={frameW}
          u={u}
          placeholderAspect={a.width / a.height}
          label=""
          radiusScale={DEVICES[s.device].radiusScale}
          device={s.device}
          accent={accent}
        />
      </div>
    );
  };
  const devices: ReactNode[] = groups.flatMap((g) => {
    const p = placed(g.indexes, g.dir);
    if (!p.length) return [];
    let x: number;
    if (g.anchor === 'inner') x = g.dir < 0 ? g.x1 - halfReach(p[0].i, 1) : g.x0 + halfReach(p[0].i, 1);
    else if (g.anchor === 'middle') x = (g.x0 + g.x1) / 2;
    else {
      const e = extent(p);
      x = Math.max(g.x0 + e.left, Math.min(g.x1 - e.right, (g.x0 + g.x1) / 2 + (e.left - e.right) / 2));
    }
    return p.map((pl) => device(pl, x));
  });

  // Editor checklist: measure what ended up where (fonts and wrapping are only known once drawn).
  const last = useRef('');
  useLayoutEffect(() => {
    if (!onFit) return;
    const measure = () => {
      const root = rootRef.current;
      if (!root) return;
      const r = root.getBoundingClientRect();
      const s = r.width / W;
      if (!s) return;
      const rel = (el: Element) => {
        const b = el.getBoundingClientRect();
        return { x: (b.left - r.left) / s, y: (b.top - r.top) / s, w: b.width / s, h: b.height / s };
      };
      const tol = 4 * u;
      const texts = textRef.current ? [textRef.current, ...textRef.current.querySelectorAll('img, span, h1, p')].map(rel).filter((b) => b.w > 0 && b.h > 0) : [];
      const shotBoxes = [...root.querySelectorAll('[data-shot]')].map(rel);
      const outside = (b: { x: number; y: number; w: number; h: number }) =>
        b.x < safe.x - tol || b.y < safe.y - tol || b.x + b.w > safe.x + safe.w + tol || b.y + b.h > safe.y + safe.h + tol;
      const textBox = textRef.current && rel(textRef.current);
      const fit: CreativeFit = {
        textOutside: texts.some(outside),
        shotsOutside: shotBoxes.some((b) => b.x < safe.x - tol || b.x + b.w > safe.x + safe.w + tol),
        overlap:
          !!textBox &&
          shotBoxes.some((b) => {
            const ox = Math.min(b.x + b.w, textBox.x + textBox.w) - Math.max(b.x, textBox.x);
            const oy = Math.min(b.y + b.h, textBox.y + textBox.h) - Math.max(b.y, textBox.y);
            return ox > textBox.w * 0.04 && oy > textBox.h * 0.1;
          }),
      };
      const key = JSON.stringify(fit);
      if (key !== last.current) {
        last.current = key;
        onFit(fit);
      }
    };
    measure();
    let live = true;
    document.fonts?.ready.then(() => live && measure());
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (ro && textRef.current) ro.observe(textRef.current);
    return () => {
      live = false;
      ro?.disconnect();
    };
  });

  const bg = c.background ?? pal.background;
  return (
    <div
      ref={rootRef}
      lang={viewLanguage(app)}
      style={{
        width: W,
        height: H,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: fontStack(t.fontFamily, app.activeLang),
        WebkitFontSmoothing: 'antialiased',
        ...fillCss(bg.type === 'screenshot' ? { ...bg, type: 'solid' } : bg, app, { W, H, index: 0, count: 1 }),
      }}
    >
      {devices}
      {text}
      {safeGuide && (
        <div
          style={{
            position: 'absolute',
            left: safe.x,
            top: safe.y,
            width: safe.w,
            height: safe.h,
            outline: `${Math.max(2, 4 * (W / 3840))}px dashed rgba(59,130,246,0.9)`,
            zIndex: 10,
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}

/** Style for a centered crop of an asset drawn at native size, shown `scale` times smaller. */
export const cropStyle = (x: number, y: number, scale: number): CSSProperties => ({
  transform: `scale(${scale}) translate(${-x}px, ${-y}px)`,
  transformOrigin: '0 0',
});
