// Animated promo cards: an MP4 (H.264, 60 fps, 6 s) for Reels, TikTok, Shorts and X.
//
// The card is drawn once per layer (lib/share-render/promo.tsx: the background, then each part
// alone on a transparent card, in its final place). ffmpeg stacks the layers and moves them: the
// text rises and fades in line by line, the phones slide up from below and settle softly. Drawing 8 stills and letting ffmpeg move them takes seconds; drawing
// 180 frames would take minutes.

import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ANIMATED_TEMPLATES } from '@/lib/promo-settings';
import type { LayerId } from './promo';

/** The templates that come animated: the hero family. */
export const ANIMATED = ANIMATED_TEMPLATES;

export const VIDEO_SECONDS = 6;
const FPS = 60;
// The frame is stacked at this many times its height and scaled back down, so a layer moves in
// half-pixel steps: overlay only places whole pixels, and at 60 fps the slow end of a landing
// crept one pixel every few frames, which read as stutter.
const SUPER = 2;

interface Motion {
  at: number;     // seconds: when it starts moving in
  dur: number;    // seconds to settle
  dy: number;     // how far below its place it starts, as a share of the card's height
  quint?: boolean; // a longer, softer landing (phones)
}

// Text first, phones after it; the parts of a card that don't exist are skipped.
const MOTION: Record<Exclude<LayerId, 'bg'>, Motion> = {
  brand: { at: 0.1, dur: 0.7, dy: 0.02 },
  head: { at: 0.3, dur: 0.9, dy: 0.045 },
  extra: { at: 0.8, dur: 0.8, dy: 0.035 },
  sub: { at: 1.0, dur: 0.8, dy: 0.025 },
  phone3: { at: 0.85, dur: 1.3, dy: 0.6, quint: true },
  phone2: { at: 0.7, dur: 1.3, dy: 0.6, quint: true },
  phone1: { at: 0.5, dur: 1.3, dy: 0.55, quint: true },
};

const num = (n: number) => n.toFixed(4);

/** The overlay's y as an ffmpeg expression of time `t`. */
function yExpr(m: Motion, height: number) {
  const p = `clip((t-${num(m.at)})/${num(m.dur)},0,1)`;
  // Never above its place: a layer's content ends at the card's edge, so lifting it would open a
  // gap under the phones. easeOutQuint for phones, easeOutCubic for text.
  const ease = m.quint ? `(1-pow(1-${p},5))` : `(1-pow(1-${p},3))`;
  // No idle bob after landing: overlay only moves whole pixels, so a slow drift of a few pixels
  // showed as the phones twitching one pixel at a time.
  return `${num(m.dy * height)}*(1-${ease})`;
}

/** A layer with nothing drawn on it compresses to almost nothing: it's left out. */
const EMPTY_PNG_BYTES = 6000;

let queue: Promise<unknown> = Promise.resolve();

/**
 * Encode the layers (PNG, all the card's size; 'bg' first) into an MP4. One at a time: encoding
 * uses every core for a few seconds.
 */
export function encodeVideo(layers: { id: LayerId; png: Buffer }[], width: number, height: number): Promise<Buffer> {
  const job = queue.then(() => encode(layers, width, height));
  queue = job.catch(() => {});
  return job;
}

async function encode(layers: { id: LayerId; png: Buffer }[], width: number, height: number): Promise<Buffer> {
  const used = layers.filter((l) => l.id === 'bg' || l.png.length > EMPTY_PNG_BYTES);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-video-'));
  try {
    const files = used.map((l, i) => {
      const file = path.join(dir, `${i}-${l.id}.png`);
      fs.writeFileSync(file, l.png);
      return file;
    });
    // Each layer is cut down to the part that has something on it: blending whole transparent
    // frames 360 times was most of the work.
    const boxes = await Promise.all(files.map((f, i) => (i === 0 ? null : drawnBox(f))));
    const layers = used
      .map((l, i) => ({ ...l, file: files[i], box: boxes[i] }))
      .filter((l, i) => i === 0 || l.box);
    const args = ['-hide_banner', '-loglevel', 'error', '-y'];
    for (const l of layers) args.push('-i', l.file);
    // Each still is decoded once and repeated for every frame (`-loop 1` would decode the PNG again
    // for each frame, which was most of the time). A PNG comes in with a 1/25 s time base, so the
    // frame times are set in 1/FPS ticks: in 1/25 s ticks frames landed on the same time as the
    // one before and played twice, a visible hitch several times a second.
    const frames = FPS * VIDEO_SECONDS;
    const tall = `scale=iw:ih*${SUPER}:flags=neighbor`;
    const still = (n: number, crop = '') =>
      `[${n}:v]format=rgba${crop},${tall},loop=loop=${frames - 1}:size=1:start=0,settb=1/${FPS},setpts=N`;
    const chain: string[] = [`${still(0)}[s0]`];
    layers.slice(1).forEach((l, i) => {
      const n = i + 1;
      const b = l.box!;
      const m = MOTION[l.id as Exclude<LayerId, 'bg'>];
      const fade = Math.min(0.55, m.dur * 0.6);
      chain.push(`${still(n, `,crop=${b.w}:${b.h}:${b.x}:${b.y}`)},fade=t=in:st=${num(m.at)}:d=${num(fade)}:alpha=1[l${n}]`);
      chain.push(`[s${n - 1}][l${n}]overlay=x=${b.x}:y='${SUPER}*(${b.y}+${yExpr(m, height)})':eval=frame:format=rgb[s${n}]`);
    });
    chain.push(`[s${layers.length - 1}]scale=${width}:${height}:flags=area,format=yuv420p[out]`);
    const out = path.join(dir, 'card.mp4');
    args.push(
      '-filter_complex', chain.join(';'), '-map', '[out]',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-profile:v', 'high', '-r', String(FPS),
      '-t', String(VIDEO_SECONDS), '-movflags', '+faststart', '-s', `${width}x${height}`, out,
    );
    await run(process.env.FFMPEG_PATH || 'ffmpeg', args);
    return fs.readFileSync(out);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Where a layer has anything drawn (alpha above 0), or null for an empty one. */
async function drawnBox(file: string): Promise<{ x: number; y: number; w: number; h: number } | null> {
  const log = await run(process.env.FFMPEG_PATH || 'ffmpeg', ['-hide_banner', '-v', 'info', '-i', file, '-vf', 'alphaextract,bbox=min_val=1', '-f', 'null', '-']);
  const m = /x1:(\d+)\s+x2:(\d+)\s+y1:(\d+)\s+y2:(\d+)/.exec(log);
  if (!m) return null;
  const [x1, x2, y1, y2] = m.slice(1).map(Number);
  if (x2 < x1 || y2 < y1) return null;
  return { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 };
}

function run(cmd: string, args: string[]) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => (err = (err + d).slice(-4000)));
    const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`ffmpeg could not start (${e.message}). Videos need ffmpeg in the image.`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(err);
      else reject(new Error(`ffmpeg failed (${code}): ${err.trim()}`));
    });
  });
}
