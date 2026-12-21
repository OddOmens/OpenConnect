// Animated promo cards: an MP4 (H.264, 30 fps, 6 s) for Reels, TikTok, Shorts and X.
//
// The card is drawn once per layer (lib/share-render/promo.tsx: the background, then each part
// alone on a transparent card, in its final place). ffmpeg stacks the layers and moves them: the
// text rises and fades in line by line, the phones slide up from below and settle with a little
// overshoot, then float. Drawing 8 stills and letting ffmpeg move them takes seconds; drawing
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
const FPS = 30;

interface Motion {
  at: number;     // seconds: when it starts moving in
  dur: number;    // seconds to settle
  dy: number;     // how far below its place it starts, as a share of the card's height
  quint?: boolean; // a longer, softer landing (phones)
  float?: number;  // keeps bobbing down by up to this share of the height once settled
}

// Text first, phones after it; the parts of a card that don't exist are skipped.
const MOTION: Record<Exclude<LayerId, 'bg'>, Motion> = {
  brand: { at: 0.1, dur: 0.7, dy: 0.02 },
  head: { at: 0.3, dur: 0.9, dy: 0.045 },
  extra: { at: 0.8, dur: 0.8, dy: 0.035 },
  sub: { at: 1.0, dur: 0.8, dy: 0.025 },
  phone3: { at: 0.85, dur: 1.3, dy: 0.6, quint: true, float: 0.004 },
  phone2: { at: 0.7, dur: 1.3, dy: 0.6, quint: true, float: 0.005 },
  phone1: { at: 0.5, dur: 1.3, dy: 0.55, quint: true, float: 0.006 },
};

const num = (n: number) => n.toFixed(4);

/** The overlay's y as an ffmpeg expression of time `t`. */
function yExpr(m: Motion, height: number) {
  const p = `clip((t-${num(m.at)})/${num(m.dur)},0,1)`;
  // Never above its place: a layer's content ends at the card's edge, so lifting it would open a
  // gap under the phones. easeOutQuint for phones, easeOutCubic for text.
  const ease = m.quint ? `(1-pow(1-${p},5))` : `(1-pow(1-${p},3))`;
  let y = `${num(m.dy * height)}*(1-${ease})`;
  if (m.float) {
    const settled = m.at + m.dur;
    // A slow bob (3.2 s), down and back: (1 - cos) / 2 runs 0 → 1 → 0, smooth from the start.
    y += `+${num(m.float * height)}*gte(t,${num(settled)})*(1-cos(2*PI*(t-${num(settled)})/3.2))/2`;
  }
  return y;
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
    const args = ['-hide_banner', '-loglevel', 'error', '-y'];
    used.forEach((l, i) => {
      const file = path.join(dir, `${i}-${l.id}.png`);
      fs.writeFileSync(file, l.png);
      args.push('-i', file);
    });
    // Each still is decoded once and repeated for every frame (`-loop 1` would decode the PNG again
    // for each of the 180 frames, which was most of the time).
    const frames = FPS * VIDEO_SECONDS;
    const still = (n: number) => `[${n}:v]format=rgba,loop=loop=${frames - 1}:size=1:start=0,setpts=N/${FPS}/TB`;
    const chain: string[] = [`${still(0)}[s0]`];
    used.slice(1).forEach((l, i) => {
      const n = i + 1;
      const m = MOTION[l.id as Exclude<LayerId, 'bg'>];
      const fade = Math.min(0.55, m.dur * 0.6);
      chain.push(`${still(n)},fade=t=in:st=${num(m.at)}:d=${num(fade)}:alpha=1[l${n}]`);
      chain.push(`[s${n - 1}][l${n}]overlay=x=0:y='${yExpr(m, height)}':eval=frame:format=auto[s${n}]`);
    });
    chain.push(`[s${used.length - 1}]format=yuv420p[out]`);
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

function run(cmd: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
    const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`ffmpeg could not start (${e.message}). Videos need ffmpeg in the image.`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg failed (${code}): ${err.trim()}`));
    });
  });
}
