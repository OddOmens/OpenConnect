import { CircleAlert, LayoutTemplate, Link2, Plus, TriangleAlert, X } from 'lucide-react';
import type { App, Background, Creative, CreativeArrangement, CreativeId, CreativeShot, CreativeTextPosition, DeviceId } from '../shared/types';
import { CREATIVE_IDS } from '../shared/types';
import { CREATIVE_LAYOUTS, CREATIVES, creativeOf, creativeShots, layoutOf, lookOf, otherCreative, safeArea, setupCreatives } from '../shared/creatives';
import { DEVICES } from '../shared/devices';
import type { EditorActions } from '../Editor';
import { ColorField, Field, Group, Segmented, Slider, TextInput } from './controls';
import { BackgroundImage } from './Inspector';
import { creativeChecklist, type CreativeFitIssues } from '../shared/guidelines';
import { languageName } from '../shared/locales';

/**
 * "Set up": fill both assets from the slides, the app's subtitle and Style (see setupCreatives). Words
 * already written stay; asks first when the assets are already in use. Base language only.
 */
export function runCreativeSetup(app: App, actions: EditorActions) {
  if (app.activeLang) return;
  const inUse = CREATIVE_IDS.some((id) => app.creatives[id].enabled);
  if (inUse && !confirm('Set up both assets again? Their layouts, screenshots and colors are replaced. Words you wrote stay.')) return;
  actions.patchApp({ creatives: setupCreatives(app) });
  actions.notify('Both assets are set up and in the export. The checklist shows what’s left.');
}

export function SetupButton({ app, actions, className = 'btn small' }: { app: App; actions: EditorActions; className?: string }) {
  return (
    <button
      className={className}
      disabled={!!app.activeLang}
      title={
        app.activeLang
          ? 'Switch to the base language to set up'
          : 'Fill both assets from your slides, app subtitle and Style, pick layouts and add them to the export'
      }
      onClick={() => runCreativeSetup(app, actions)}
    >
      <LayoutTemplate size={14} /> Set up
    </button>
  );
}

/** A small drawing of a ready-made layout: text lines and screenshots inside the asset's shape. */
function LayoutSketch({ id }: { id: string }) {
  const l = CREATIVE_LAYOUTS.find((x) => x.id === id)!.set;
  const phone = (x: number, y: number, h: number, r = 0) => (
    <rect x={x - h * 0.23} y={y} width={h * 0.46} height={h} rx={h * 0.08} transform={r ? `rotate(${r} ${x} ${y + h / 2})` : undefined} className="sk-shot" />
  );
  const lines = (x: number, w: number, anchor: 'start' | 'middle') => (
    <>
      <rect x={anchor === 'middle' ? x - w / 2 : x} y={9} width={w} height={3} rx={1} className="sk-text" />
      <rect x={anchor === 'middle' ? x - w * 0.35 : x} y={14} width={w * 0.7} height={3} rx={1} className="sk-text" />
    </>
  );
  const textX = l.textPosition === 'right' ? 33 : 5;
  const zone = l.textPosition === 'right' ? 15 : l.textPosition === 'left' ? 36 : 24;
  const shots =
    l.arrangement === 'hero'
      ? [phone(zone, 3, 20)]
      : l.arrangement === 'rise'
        ? [phone(zone - 7, 12, 16), phone(zone + 7, 12, 16), phone(zone, 9, 17)]
        : l.arrangement === 'row'
          ? l.textPosition === 'none'
            ? [phone(13, 5, 15), phone(24, 5, 15), phone(35, 5, 15)]
            : [phone(zone - 5, 5, 15, l.tilt), phone(zone + 5, 5, 15, l.tilt)]
          : l.textPosition === 'center'
            ? [phone(8, 6, 13), phone(40, 6, 13)]
            : [phone(zone - 6, 7, 12), phone(zone + 6, 7, 12), phone(zone, 5, 15)];
  return (
    <svg viewBox="0 0 48 24" width="48" height="24" aria-hidden className="layout-sketch">
      <rect x={0.5} y={0.5} width={47} height={23} rx={3} className="sk-frame" />
      {shots.map((node, i) => (
        <g key={i}>{node}</g>
      ))}
      {l.textPosition === 'center' ? lines(24, 16, 'middle') : l.textPosition !== 'none' && lines(textX, 11, 'start')}
    </svg>
  );
}

/** Content and look of one creative asset. Colors, type and frame come from Style unless changed here. */
export function CreativePanel({
  app,
  id,
  base,
  fit,
  actions,
}: {
  app: App;
  id: CreativeId;
  /** while translating: this asset as written in the base language */
  base: Creative | null;
  /** what the board measured on the drawn asset */
  fit?: CreativeFitIssues | null;
  actions: EditorActions;
}) {
  const spec = CREATIVES[id];
  const c = creativeOf(app, id);
  const other = otherCreative(id);
  const pal = app.theme.palettes.primary;
  /** A change to this asset; look changes go to the other one too while the pair is linked. */
  const set = (p: Partial<Creative>) => {
    const look = c.linked ? lookOf(p) : {};
    actions.patchApp({ creatives: Object.keys(look).length ? { [id]: p, [other]: look } : { [id]: p } });
  };
  const plain = (s: string) => s.replace(/\*/g, '').replace(/\n/g, ' / ');
  const lang = base ? (app.activeLang ?? null) : null;
  const loc = lang ? c.locales[lang] : undefined;
  const otherLabel = other === 'header' ? 'the header' : 'search results';

  // Every slide screenshot that can be picked, labeled by slide and device.
  const options: (CreativeShot & { label: string })[] = app.slides.flatMap((s, i) =>
    (Object.keys(s.shots) as DeviceId[])
      .filter((d) => s.shots[d])
      .map((d) => ({ slideId: s.id, device: d, label: `Slide ${i + 1} · ${DEVICES[d].label} — ${plain(s.headline).slice(0, 28)}` })),
  );
  const keyOf = (s: CreativeShot) => `${s.slideId}:${s.device}`;
  const fromKey = (k: string): CreativeShot => {
    const [slideId, device] = k.split(':');
    return { slideId, device: device as DeviceId };
  };
  // Show the automatic picks as real rows once someone starts editing them.
  const shots = c.shots.length ? c.shots : creativeShots(app, c).map(({ slideId, device }) => ({ slideId, device }));
  const setShots = (next: CreativeShot[]) => set({ shots: next });
  const bg = c.background;
  const setBg = (p: Partial<Background>) => set({ background: { ...(bg ?? pal.background), ...p } });
  const issues = creativeChecklist(app, id, fit);
  const empty = !c.enabled && !c.headline.trim() && CREATIVE_IDS.every((x) => !app.creatives[x].enabled);
  const layout = layoutOf(c);
  const autoWidth = c.arrangement === 'rise' && c.textPosition === 'center' ? 0.7 : c.textPosition === 'center' ? 0.46 : 0.5;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const signedPct = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
  const sizes = Object.keys(spec.sizes);
  const [W] = spec.sizes[c.size];
  const safe = safeArea(id, W, spec.sizes[c.size][1]);

  return (
    <>
      <Group title={spec.label}>
        <p className="group-desc">
          {spec.note} The dashed box is Apple’s art safe area ({Math.round(safe.w)} × {Math.round(safe.h)}).
        </p>
        {empty && !lang && (
          <div className="setup-callout">
            <p>Fill both assets from your slides, app subtitle and Style in one step, then fine-tune here.</p>
            <SetupButton app={app} actions={actions} className="btn small primary" />
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={c.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          Include in export
        </label>
        {sizes.length > 1 && (
          <Field group label="Export size" hint="Apple accepts either; the layout is the same.">
            <Segmented
              value={c.size}
              options={sizes.map((k) => ({ value: k, label: `${spec.sizes[k][0]} × ${spec.sizes[k][1]}`, title: k }))}
              onChange={(v) => set({ size: v })}
            />
          </Field>
        )}
        {lang && base ? (
          <>
            <Field label={`Headline · ${languageName(lang)}`} hint={<>{languageName(app.baseLanguage)}: {plain(base.headline) || '—'}</>}>
              <TextInput multiline rows={2} value={loc?.headline ?? ''} placeholder={base.headline} onChange={(v) => set({ headline: v })} />
            </Field>
            <Field label={`Subtitle · ${languageName(lang)}`} hint={base.subtitle ? <>{languageName(app.baseLanguage)}: {base.subtitle}</> : undefined}>
              <TextInput value={loc?.subtitle ?? ''} placeholder={base.subtitle || 'Optional'} onChange={(v) => set({ subtitle: v })} />
            </Field>
            <p className="group-desc">Keep the *asterisks* around the words to highlight. Layout and screenshots are shared by every language.</p>
          </>
        ) : (
          <>
            <Field label="Headline" hint="One short phrase. Wrap words in *asterisks* to color them; Return for a new line.">
              <TextInput multiline rows={2} value={c.headline} placeholder={id === 'header' ? 'Speak. *It writes.*' : 'Voice notes that *organize themselves*'} onChange={(v) => set({ headline: v })} />
            </Field>
            <Field label="Subtitle">
              <TextInput value={c.subtitle} placeholder="Optional" onChange={(v) => set({ subtitle: v })} />
            </Field>
          </>
        )}
        {issues.length > 0 && (
          <ul className="issues" aria-label="App Store guideline checks">
            {issues.map((i) => (
              <li key={i.message} className={i.level}>
                {i.level === 'error' ? <CircleAlert size={14} /> : <TriangleAlert size={14} />}
                {i.message}
              </li>
            ))}
          </ul>
        )}
        <label className="check">
          <input type="checkbox" checked={c.lockup} onChange={(e) => set({ lockup: e.target.checked })} />
          Show the app icon and name
        </label>
      </Group>

      <Group title="Layout">
        <div className="layout-grid" role="radiogroup" aria-label="Ready-made layouts">
          {CREATIVE_LAYOUTS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={layout === l.id}
              className={`layout-pick ${layout === l.id ? 'on' : ''}`}
              title={l.title}
              onClick={() => set({ ...l.set })}
            >
              <LayoutSketch id={l.id} />
              <span>{l.label}</span>
            </button>
          ))}
        </div>
        <Field group label="Text">
          <Segmented<CreativeTextPosition>
            value={c.textPosition}
            options={[
              { value: 'left', label: 'Left', title: 'Text on the left, screenshots on the right' },
              { value: 'center', label: 'Center', title: 'Text in the middle, screenshots either side (above them when rising)' },
              { value: 'right', label: 'Right', title: 'Screenshots on the left, text on the right' },
              { value: 'none', label: 'None', title: 'Screenshots only' },
            ]}
            onChange={(v) => set({ textPosition: v })}
          />
        </Field>
        <Field group label="Screenshots">
          <Segmented<CreativeArrangement>
            value={c.arrangement}
            options={[
              { value: 'fan', label: 'Fan', title: 'The first in front, the rest stepped behind it' },
              { value: 'hero', label: 'Big', title: 'One large screenshot (one each side with centered text)' },
              { value: 'row', label: 'Row', title: 'Side by side, the same size' },
              { value: 'rise', label: 'Rising', title: 'Rising from the bottom edge; their tops stay in the safe area' },
            ]}
            onChange={(v) => set({ arrangement: v })}
          />
        </Field>
        {!lang && (
          <>
            <button
              className="btn small"
              title={`Give ${otherLabel} this layout, text and screenshot settings, colors and background. Words and screenshots stay.`}
              onClick={() => {
                actions.patchApp({ creatives: { [other]: lookOf(c) } });
                actions.notify(`Copied this look to ${otherLabel}`);
              }}
            >
              Copy look to {otherLabel}
            </button>
            <label className="check" title="Changes to the layout, text and screenshot settings, colors and background go to both assets">
              <input
                type="checkbox"
                checked={c.linked}
                onChange={(e) =>
                  actions.patchApp({
                    creatives: e.target.checked ? { [id]: { linked: true }, [other]: { ...lookOf(c), linked: true } } : { [id]: { linked: false }, [other]: { linked: false } },
                  })
                }
              />
              <Link2 size={14} /> Keep both assets matched
            </label>
          </>
        )}
      </Group>

      {c.textPosition !== 'none' && (
        <Group title="Text">
          <Field label="Headline size">
            <Slider value={c.headlineScale} min={0.5} max={1.8} step={0.05} format={pct} onChange={(v) => set({ headlineScale: v })} />
          </Field>
          <Field label="Text width" hint="Share of the safe area." onReset={c.textWidth === null ? undefined : () => set({ textWidth: null })}>
            <Slider value={c.textWidth ?? autoWidth} min={0.2} max={0.9} step={0.01} format={(v) => (c.textWidth === null ? `Auto ${pct(v)}` : pct(v))} onChange={(v) => set({ textWidth: v })} />
          </Field>
          <Field label="Move up or down">
            <Slider value={c.textOffsetY} min={-0.5} max={0.5} step={0.01} format={signedPct} onChange={(v) => set({ textOffsetY: v })} />
          </Field>
          {c.lockup && (
            <Field label="Icon and name size">
              <Slider value={c.lockupScale} min={0.5} max={1.8} step={0.05} format={pct} onChange={(v) => set({ lockupScale: v })} />
            </Field>
          )}
          <ColorField
            label="Headline"
            value={c.colors.text || pal.textColor}
            onChange={(v) => set({ colors: { ...c.colors, text: v } })}
            onReset={c.colors.text ? () => set({ colors: { ...c.colors, text: '' } }) : undefined}
          />
          <ColorField
            label="Highlight"
            value={c.colors.accent || pal.accentColor}
            onChange={(v) => set({ colors: { ...c.colors, accent: v } })}
            onReset={c.colors.accent ? () => set({ colors: { ...c.colors, accent: '' } }) : undefined}
          />
          <ColorField
            label="Subtitle"
            value={c.colors.subtitle || pal.subtitleColor}
            onChange={(v) => set({ colors: { ...c.colors, subtitle: v } })}
            onReset={c.colors.subtitle ? () => set({ colors: { ...c.colors, subtitle: '' } }) : undefined}
          />
        </Group>
      )}

      <Group
        title="Screenshots"
        aside={
          shots.length < 4 && options.length ? (
            <button className="btn small ghost" onClick={() => setShots([...shots, options.find((o) => !shots.some((s) => keyOf(s) === keyOf(o))) ?? options[0]])}>
              <Plus size={14} /> Add
            </button>
          ) : undefined
        }
      >
        <p className="group-desc">
          {c.arrangement === 'hero'
            ? c.textPosition === 'center'
              ? 'Big shows the first two: one each side of the text.'
              : 'Big shows the first one.'
            : c.shots.length
              ? 'Up to four, from your slides.'
              : 'Using your first slides’ iPhone screenshots. Change or add any to pick your own.'}
        </p>
        {shots.map((s, i) => (
          <div key={i} className="row tight">
            <select className="grow" value={keyOf(s)} onChange={(e) => setShots(shots.map((x, j) => (j === i ? fromKey(e.target.value) : x)))}>
              {options.map((o) => (
                <option key={keyOf(o)} value={keyOf(o)}>
                  {o.label}
                </option>
              ))}
            </select>
            <button className="icon-btn" title="Remove" onClick={() => setShots(shots.filter((_, j) => j !== i))}>
              <X size={14} />
            </button>
          </div>
        ))}
        <Field label="Size">
          <Slider value={c.shotScale} min={0.6} max={2} step={0.05} format={pct} onChange={(v) => set({ shotScale: v })} />
        </Field>
        {c.arrangement !== 'hero' && (
          <Field label="Spacing">
            <Slider value={c.shotSpacing} min={0.3} max={2} step={0.05} format={pct} onChange={(v) => set({ shotSpacing: v })} />
          </Field>
        )}
        <Field label="Tilt">
          <Slider value={c.tilt} min={-30} max={30} step={1} format={(v) => `${v}°`} onChange={(v) => set({ tilt: v })} />
        </Field>
        <Field label="Move sideways">
          <Slider value={c.shotOffsetX} min={-0.5} max={0.5} step={0.01} format={signedPct} onChange={(v) => set({ shotOffsetX: v })} />
        </Field>
        <Field label="Move up or down">
          <Slider value={c.shotOffsetY} min={-0.5} max={0.5} step={0.01} format={signedPct} onChange={(v) => set({ shotOffsetY: v })} />
        </Field>
        <Field group label="Frame">
          <Segmented
            value={c.frame}
            options={[
              { value: 'style', label: 'From Style', title: `The frame set in Style (${app.theme.frame.kind === 'device' ? 'device' : 'plain'})` },
              { value: 'device', label: 'Device', title: 'Drawn device hardware' },
              { value: 'outline', label: 'Plain', title: 'Rounded corners and the outline from Style, no device' },
            ]}
            onChange={(v) => set({ frame: v })}
          />
        </Field>
      </Group>

      {!lang && app.languages.length > 0 && c.textPosition !== 'none' && (
        <Group title="Translations">
          <p className="group-desc">Words for each language; empty ones show the text above. You can also pick a language at the top to see it.</p>
          {app.languages.map((l) => (
            <div key={l} className="creative-locale">
              <Field label={`Headline · ${languageName(l)}`}>
                <TextInput multiline rows={2} value={c.locales[l]?.headline ?? ''} placeholder={c.headline} onChange={(v) => set({ locales: { [l]: { headline: v } } })} />
              </Field>
              <Field label={`Subtitle · ${languageName(l)}`}>
                <TextInput value={c.locales[l]?.subtitle ?? ''} placeholder={c.subtitle || 'Optional'} onChange={(v) => set({ locales: { [l]: { subtitle: v } } })} />
              </Field>
            </div>
          ))}
        </Group>
      )}

      <Group title="Background">
        <label className="check">
          <input type="checkbox" checked={!bg} onChange={(e) => set({ background: e.target.checked ? null : { ...pal.background } })} />
          Use the app’s colors from Style
        </label>
        {bg && (
          <>
            <Field group label="Fill">
              <Segmented
                value={bg.type}
                options={[
                  { value: 'solid', label: 'Solid' },
                  { value: 'linear', label: 'Gradient' },
                  { value: 'radial', label: 'Glow' },
                  { value: 'mesh', label: 'Mesh' },
                  { value: 'image', label: 'Photo' },
                ]}
                onChange={(v) => setBg({ type: v })}
              />
            </Field>
            <ColorField label={bg.type === 'solid' || bg.type === 'image' ? 'Color' : 'From'} value={bg.color} onChange={(v) => setBg({ color: v })} />
            {(bg.type === 'linear' || bg.type === 'radial' || bg.type === 'mesh') && (
              <ColorField label={bg.type === 'mesh' ? 'Blob' : 'To'} value={bg.color2} onChange={(v) => setBg({ color2: v })} />
            )}
            {bg.type === 'mesh' && (
              <>
                <ColorField label="Blob 2" value={bg.color3 || bg.color2} onChange={(v) => setBg({ color3: v })} />
                <button className="btn small" onClick={() => setBg({ seed: ((bg.seed || 1) % 997) + 1 })}>
                  Shuffle blobs
                </button>
              </>
            )}
            {bg.type === 'linear' && (
              <Field label="Angle">
                <Slider value={bg.angle} min={0} max={360} step={5} format={(v) => `${v}°`} onChange={(v) => setBg({ angle: v })} />
              </Field>
            )}
            {bg.type === 'image' && <BackgroundImage appId={app.id} bg={bg} upload={actions.uploadBackground} onChange={setBg} />}
          </>
        )}
      </Group>
    </>
  );
}
