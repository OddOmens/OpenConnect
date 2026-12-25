import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, ListChecks, TriangleAlert } from 'lucide-react';
import type { App, CreativeId } from '../shared/types';
import { CREATIVE_IDS } from '../shared/types';
import { CREATIVES, creativeSize, cropRect, PREVIEW_CROPS, type CreativeCrop } from '../shared/creatives';
import { creativeChecklist } from '../shared/guidelines';
import { CreativeView, cropStyle, type CreativeFit } from '../render/CreativeView';
import { assetUrl } from '../render/SlideView';
import { PRIMARY_SET, setList } from '../shared/sets';
import type { EditorActions } from '../Editor';
import { SetupButton } from './CreativePanel';

const remembered = (key: string, fallback: boolean) => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
};
const remember = (key: string, v: boolean) => {
  try {
    localStorage.setItem(key, v ? '1' : '0');
  } catch {}
};

/** The Product page view: the header and search results assets, Apple's safe area, a checklist and device previews. */
export function CreativesBoard({
  app,
  zoom,
  selected,
  onSelect,
  onSet,
  actions,
  fits,
  onFit,
}: {
  /** a view of the active set */
  app: App;
  onSet: (setId: string) => void;
  zoom: number;
  selected: CreativeId | null;
  onSelect: (id: CreativeId | null) => void;
  actions: EditorActions;
  fits: Partial<Record<CreativeId, CreativeFit>>;
  onFit: (id: CreativeId, fit: CreativeFit) => void;
}) {
  const [guide, setGuide] = useState(true);
  const [previews, setPreviews] = useState(() => remembered('appshot.creativePreviews', true));
  const [checklist, setChecklist] = useState(() => remembered('appshot.creativeChecklist', true));
  useEffect(() => remember('appshot.creativePreviews', previews), [previews]);
  useEffect(() => remember('appshot.creativeChecklist', checklist), [checklist]);
  // Both cards are the same width, stacked, so the header's wide crop and the 3:2 search asset compare
  // directly; zoom sets the size.
  const cardW = Math.round(zoom * 1.6);
  return (
    <div className="pasteboard" onClick={(e) => e.target === e.currentTarget && onSelect(null)}>
      <div className="creatives-bar">
        <SetupButton app={app} actions={actions} />
        <label className="check">
          <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} />
          Show Apple’s safe area
        </label>
        <label className="check" title="How iPhone, iPad and Mac crop the header, and the search results asset in a search result">
          <input type="checkbox" checked={previews} onChange={(e) => setPreviews(e.target.checked)} />
          Device previews
        </label>
        <button className={`btn small ghost ${checklist ? 'on' : ''}`} aria-pressed={checklist} onClick={() => setChecklist((v) => !v)}>
          <ListChecks size={14} /> Checklist
        </button>
        {app.sets.length > 0 && (
          <label className="row tight">
            <span className="muted small">Set</span>
            <select value={app.activeSet ?? PRIMARY_SET} onChange={(e) => onSet(e.target.value)}>
              {setList(app).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="muted small">Each set has its own header and search results asset. Shown on iOS 27 and iPadOS 27 and later.</span>
      </div>
      {checklist && <Checklist app={app} fits={fits} onSelect={onSelect} width={cardW} />}
      <div className="strip creatives" onClick={(e) => e.target === e.currentTarget && onSelect(null)}>
        {CREATIVE_IDS.map((id) => {
          const spec = CREATIVES[id];
          const {
            size: [W, H],
          } = creativeSize(app, id);
          const s = cardW / W;
          const c = app.creatives[id];
          return (
            <figure key={id} className={`card ${selected === id ? 'selected' : ''}`} onClick={() => onSelect(id)}>
              <figcaption className="frame-label" style={{ width: cardW }}>
                <span className="frame-name">
                  <span className="frame-title">{spec.label}</span>
                  <span className="frame-size">
                    {W} × {H}
                  </span>
                </span>
                {!c.enabled && <span className="mark missing">Not exported</span>}
              </figcaption>
              <div className="scaled" style={{ width: cardW, height: Math.round(H * s) }}>
                <div style={{ width: W, height: H, transform: `scale(${s})`, transformOrigin: '0 0' }}>
                  <CreativeView app={app} id={id} safeGuide={guide} onFit={(f) => onFit(id, f)} />
                </div>
              </div>
              {previews && (id === 'header' ? <HeaderPreviews app={app} width={cardW} guide={guide} /> : <SearchPreviews app={app} width={cardW} guide={guide} />)}
            </figure>
          );
        })}
      </div>
    </div>
  );
}

/** What's missing or weak on each asset, from the guideline checks and what the board measured. */
function Checklist({
  app,
  fits,
  onSelect,
  width,
}: {
  app: App;
  fits: Partial<Record<CreativeId, CreativeFit>>;
  onSelect: (id: CreativeId) => void;
  width: number;
}) {
  return (
    <section className="creative-checklist" aria-label="Checklist" style={{ width }}>
      {CREATIVE_IDS.map((id) => {
        const c = app.creatives[id];
        const issues = creativeChecklist(app, id, fits[id]);
        return (
          <div key={id} className="checklist-col">
            <button className="checklist-title" onClick={() => onSelect(id)}>
              {CREATIVES[id].label}
            </button>
            <ul className="issues">
              {!c.enabled && (
                <li className="warn">
                  <TriangleAlert size={14} /> Not in the export yet. Tick Include in export, or use Set up.
                </li>
              )}
              {issues.map((i) => (
                <li key={i.message} className={i.level}>
                  {i.level === 'error' ? <CircleAlert size={14} /> : <TriangleAlert size={14} />}
                  {i.message}
                </li>
              ))}
              {c.enabled && !issues.length && (
                <li className="ok">
                  <CircleCheck size={14} /> Ready to export.
                </li>
              )}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/** A centered crop of an asset (see PREVIEW_CROPS), drawn `width` pixels wide. */
function Crop({ app, id, crop, width, guide, radius = 0 }: { app: App; id: CreativeId; crop: CreativeCrop; width: number; guide: boolean; radius?: number }) {
  const {
    size: [W, H],
  } = creativeSize(app, id);
  const r = cropRect(crop, W, H);
  const s = width / r.w;
  return (
    <div className="crop" style={{ width, height: Math.round(r.h * s), borderRadius: radius }}>
      <div style={{ width: W, height: H, ...cropStyle(r.x, r.y, s) }}>
        <CreativeView app={app} id={id} safeGuide={guide} />
      </div>
    </div>
  );
}

/** The app's icon, or its first letter on a plain tile. */
function Icon({ app, size }: { app: App; size: number }) {
  return app.iconAssetId ? (
    <img className="mock-icon" src={assetUrl(app.id, app.iconAssetId)} alt="" style={{ width: size, height: size }} />
  ) : (
    <span className="mock-icon blank" style={{ width: size, height: size, fontSize: size * 0.45 }}>
      {app.name.slice(0, 1)}
    </span>
  );
}

/** Name, subtitle and a Get button, as in a store listing. Generic: no store branding. */
function ListingRow({ app, icon }: { app: App; icon: number }) {
  return (
    <div className="mock-row">
      <Icon app={app} size={icon} />
      <span className="mock-name">
        <strong>{app.name}</strong>
        {app.subtitle && <span>{app.subtitle}</span>}
      </span>
      <span className="mock-get">Get</span>
    </div>
  );
}

/**
 * The header as the top of a product page on iPhone, iPad and Mac. The crops are approximations (see
 * PREVIEW_CROPS in creatives.ts); only Apple's art safe area is sure to show everywhere.
 */
function HeaderPreviews({ app, width, guide }: { app: App; width: number; guide: boolean }) {
  // The top of the page on each device. Not to scale with each other: the phone gets enough room to read.
  const share = { iPhone: 0.25, iPad: 0.335, Mac: 0.415 } as Record<string, number>;
  const crops = PREVIEW_CROPS.header;
  const gap = 16;
  return (
    <div className="previews" onClick={(e) => e.stopPropagation()}>
      {crops.map((crop) => {
        const w = Math.floor((width - gap * (crops.length - 1)) * share[crop.label]) - 6;
        return (
          <div key={crop.label} className="preview">
            <div className={`mock-screen ${crop.label.toLowerCase()}`} style={{ width: w }}>
              <Crop app={app} id="header" crop={crop} width={w} guide={guide} />
              <ListingRow app={app} icon={crop.label === 'iPhone' ? 28 : 34} />
              <span className="mock-line" style={{ width: '80%' }} />
              <span className="mock-line" style={{ width: '55%' }} />
            </div>
            <span className="muted small">{crop.label}</span>
          </div>
        );
      })}
      <p className="muted small previews-note">Approximate crops. Only the safe area is sure to show on every device.</p>
    </div>
  );
}

/** The search results asset under a generic search result: icon, name, subtitle and a Get button. */
function SearchPreviews({ app, width, guide }: { app: App; width: number; guide: boolean }) {
  const crops = PREVIEW_CROPS.search;
  const share = { iPhone: 0.4, iPad: 0.56 } as Record<string, number>;
  return (
    <div className="previews" onClick={(e) => e.stopPropagation()}>
      {crops.map((crop) => {
        const w = Math.floor(width * share[crop.label]);
        return (
          <div key={crop.label} className="preview">
            <div className="mock-result" style={{ width: w }}>
              <ListingRow app={app} icon={40} />
              <Crop app={app} id="search" crop={crop} width={w - 20} guide={guide} radius={10} />
            </div>
            <span className="muted small">{crop.label} search result</span>
          </div>
        );
      })}
      <p className="muted small previews-note">Approximate crops. Only the safe area is sure to show on every device.</p>
    </div>
  );
}
