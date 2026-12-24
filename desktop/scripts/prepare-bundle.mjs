#!/usr/bin/env node
// Gathers everything OpenConnect for Mac needs to run OpenConnect itself into desktop/bundle/
// (shipped as Contents/Resources/server): a Node runtime, the built dashboard, the screenshot
// studio's renderer with its headless Chromium, and ffmpeg for animated cards.
//
// Run it on a Mac with Apple silicon, with the same Node major as NODE_VERSION (the native
// SQLite and PNG modules are built for it), after `npm ci && npm run build` in the repo root:
//
//   node desktop/scripts/prepare-bundle.mjs
//
// Every download is pinned and checked against its SHA-256 (Node's from nodejs.org's
// SHASUMS256.txt), so a changed or tampered file stops the build. Nothing from the developer's
// own setup goes in: no data/, keys/ or .env files (checked at the end).
import { execFileSync, spawn } from 'node:child_process';
import os from 'node:os';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.resolve(here, '..');
const repo = path.resolve(desktop, '..');
const out = path.join(desktop, 'bundle');
const cache = path.join(desktop, '.download-cache');

const NODE_VERSION = '24.24.0';
// Portable GPL build (the same one Plinthio Server ships), for Marketing's MP4 cards.
const FFMPEG = {
  url: 'https://github.com/jellyfin/jellyfin-ffmpeg/releases/download/v8.1.3-2/jellyfin-ffmpeg_8.1.3-2_portable_macarm64-gpl.tar.xz',
  sha256: 'd898cc819e7c4e9219d6410ddbdaada0838f14bec6ff89e283639915394cb43f',
};

if (`${process.platform}-${process.arch}` !== 'darwin-arm64') {
  console.error('The bundle is built on a Mac with Apple silicon (darwin-arm64).');
  process.exit(1);
}
if (process.versions.node.split('.')[0] !== NODE_VERSION.split('.')[0]) {
  console.error(`Build with Node ${NODE_VERSION.split('.')[0]} (this is ${process.versions.node}): native modules must match the bundled Node.`);
  process.exit(1);
}

const log = (msg) => console.log(`[bundle] ${msg}`);
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function download(url, expected) {
  fs.mkdirSync(cache, { recursive: true });
  const file = path.join(cache, path.basename(new URL(url).pathname));
  if (!fs.existsSync(file) || sha256(file) !== expected) {
    log(`downloading ${url}`);
    const res = await fetch(url, { headers: { 'User-Agent': 'OpenConnect-build/1.0' } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const actual = sha256(file);
  if (actual !== expected) throw new Error(`${path.basename(file)}: SHA-256 is ${actual}, expected ${expected}`);
  return file;
}

function extract(archive, into) {
  fs.rmSync(into, { recursive: true, force: true });
  fs.mkdirSync(into, { recursive: true });
  execFileSync('tar', ['-xf', archive, '-C', into], { stdio: 'inherit' });
}

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true, dereference: true });
}

function run(cmd, args, opts = {}) {
  log(`${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { stdio: 'inherit', ...opts });
}

async function bundleNode() {
  const name = `node-v${NODE_VERSION}-darwin-arm64.tar.gz`;
  const base = `https://nodejs.org/dist/v${NODE_VERSION}`;
  const sums = await (await fetch(`${base}/SHASUMS256.txt`, { headers: { 'User-Agent': 'OpenConnect-build/1.0' } })).text();
  const line = sums.split('\n').find((l) => l.trim().endsWith(`  ${name}`));
  if (!line) throw new Error(`${name} is not in Node's SHASUMS256.txt`);
  const archive = await download(`${base}/${name}`, line.split(/\s+/)[0]);
  const tmp = path.join(cache, 'node-unpacked');
  extract(archive, tmp);
  const root = path.join(tmp, name.replace(/\.tar\.gz$/, ''));
  copy(path.join(root, 'bin', 'node'), path.join(out, 'node', 'node'));
  fs.chmodSync(path.join(out, 'node', 'node'), 0o755);
  copy(path.join(root, 'LICENSE'), path.join(out, 'licenses', 'Node.js.txt'));
}

/** The dashboard as the Docker image ships it (see the Dockerfile's runner stage). */
function bundleDashboard() {
  const standalone = path.join(repo, '.next', 'standalone');
  if (!fs.existsSync(path.join(standalone, 'server.js'))) {
    throw new Error('.next/standalone is missing: run `npm ci && npm run build` in the repo root first');
  }
  const dest = path.join(out, 'dashboard');
  // .next/node_modules holds hashed aliases of the server's external packages
  // (better-sqlite3-<hash> → ../../node_modules/better-sqlite3), as symlinks. Copied as real
  // folders instead: links can dangle here (the target isn't always traced) and an app bundle
  // is better off without them.
  const aliases = path.join(standalone, '.next', 'node_modules');
  fs.cpSync(standalone, dest, { recursive: true, dereference: true, filter: (src) => src !== aliases && !src.startsWith(aliases + path.sep) });
  // Scoped ones sit a level down (@resvg/resvg-js-<hash>).
  const copyAliases = (dir, into) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const from = path.join(dir, e.name);
      const to = path.join(into, e.name);
      if (e.isSymbolicLink()) {
        const target = fs.readlinkSync(from).split('node_modules/').pop();
        copy(path.join(repo, 'node_modules', target), to);
      } else if (e.isDirectory()) {
        copyAliases(from, to);
      } else {
        copy(from, to);
      }
    }
  };
  if (fs.existsSync(aliases)) copyAliases(aliases, path.join(dest, '.next', 'node_modules'));
  // No link may be left anywhere in the dashboard: an app bundle carries real files.
  const links = [];
  const findLinks = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isSymbolicLink() && path.basename(dir) === '.bin') fs.rmSync(full); // command shims: unused here
      else if (e.isSymbolicLink()) links.push(full);
      else if (e.isDirectory()) findLinks(full);
    }
  };
  findLinks(dest);
  if (links.length) throw new Error(`symlinks left in the dashboard bundle:\n${links.join('\n')}`);
  copy(path.join(repo, '.next', 'static'), path.join(dest, '.next', 'static'));
  copy(path.join(repo, 'public'), path.join(dest, 'public'));
  // Native modules output tracing doesn't always pick up, copied explicitly like the Dockerfile.
  for (const mod of ['better-sqlite3', 'bindings', 'file-uri-to-path', '@resvg']) {
    fs.rmSync(path.join(dest, 'node_modules', mod), { recursive: true, force: true });
    copy(path.join(repo, 'node_modules', mod), path.join(dest, 'node_modules', mod));
  }
  copy(path.join(repo, 'lib', 'share-render', 'render-worker.mjs'), path.join(dest, 'lib', 'share-render', 'render-worker.mjs'));
  // Next copies .env files and anything traced from the working folder: none of it ships.
  for (const name of fs.readdirSync(dest)) {
    if (name.startsWith('.env') || ['data', 'keys', 'tailscale', '.git'].includes(name)) {
      fs.rmSync(path.join(dest, name), { recursive: true, force: true });
    }
  }
}

/** The studio's renderer, built in a copy so the checkout's own node_modules stay as they are. */
function bundleStudio() {
  const work = path.join(cache, 'studio-work');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const src = path.join(repo, 'studio');
  for (const name of fs.readdirSync(src)) {
    if (['node_modules', 'dist', 'data', '.claude'].includes(name)) continue;
    copy(path.join(src, name), path.join(work, name));
  }
  run('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: work });
  if (!fs.existsSync(path.join(work, 'vendor', 'fluent-emoji', 'index.json'))) {
    run('bash', ['scripts/fetch-emoji.sh'], { cwd: work });
  }
  run('npm', ['run', 'build'], { cwd: work, env: { ...process.env, BASE_PATH: '/studio' } });
  // Playwright's own headless shell, into the bundle (PLAYWRIGHT_BROWSERS_PATH at run time too).
  run('npx', ['playwright', 'install', 'chromium-headless-shell'], { cwd: work, env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path.join(out, 'browsers') } });
  run('npm', ['prune', '--omit=dev', '--no-audit', '--no-fund'], { cwd: work });
  fs.rmSync(path.join(work, 'node_modules', '.bin'), { recursive: true, force: true });
  const dest = path.join(out, 'studio');
  for (const name of ['server', 'src', 'dist', 'node_modules', 'vendor', 'package.json']) {
    copy(path.join(work, name), path.join(dest, name));
  }
}

async function bundleFfmpeg() {
  const archive = await download(FFMPEG.url, FFMPEG.sha256);
  const tmp = path.join(cache, 'ffmpeg-unpacked');
  extract(archive, tmp);
  copy(path.join(tmp, 'ffmpeg'), path.join(out, 'tools', 'ffmpeg'));
  fs.chmodSync(path.join(out, 'tools', 'ffmpeg'), 0o755);
  fs.writeFileSync(path.join(out, 'licenses', 'ffmpeg.txt'),
    'ffmpeg is a portable GPL build from https://github.com/jellyfin/jellyfin-ffmpeg (v8.1.3-2),\n'
    + 'licensed under the GNU General Public License version 3. Source: https://github.com/jellyfin/jellyfin-ffmpeg\n');
}

/**
 * Native binaries this Mac never loads: prebuilds for other systems (Intel, Linux, Windows, iOS)
 * and Bare-runtime modules (*.bare, which Node doesn't load). Apple's notarization rejects every
 * unsigned binary in the app, used or not, so they go rather than being signed.
 */
function pruneForeignBinaries() {
  let removed = 0;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        // Keeps darwin-arm64 and universal ones like darwin-x64+arm64.
        if (path.basename(dir) === 'prebuilds' && !(e.name.startsWith('darwin') && e.name.includes('arm64'))) {
          fs.rmSync(full, { recursive: true, force: true });
          removed++;
          continue;
        }
        walk(full);
      } else if (e.name.endsWith('.bare')) {
        fs.rmSync(full, { force: true });
        removed++;
      }
    }
  };
  for (const part of ['dashboard', 'studio']) walk(path.join(out, part, 'node_modules'));
  log(`removed ${removed} binaries for other systems or runtimes`);
}

/** Proves the bundle runs here, and that nothing personal went in. */
function check() {
  const node = path.join(out, 'node', 'node');
  log(`node ${execFileSync(node, ['--version'], { encoding: 'utf8' }).trim()}`);
  log(execFileSync(path.join(out, 'tools', 'ffmpeg'), ['-hide_banner', '-version'], { encoding: 'utf8' }).split('\n')[0]);
  const browsers = fs.readdirSync(path.join(out, 'browsers')).filter((d) => d.startsWith('chromium_headless_shell-'));
  if (!browsers.length) throw new Error('the headless browser is missing');
  // The native modules load in the bundled Node.
  execFileSync(node, ['-e', "require('better-sqlite3')(':memory:').prepare('select 1').get(); require('@resvg/resvg-js')"], { cwd: path.join(out, 'dashboard'), stdio: 'inherit' });
  const personal = [];
  const walk = (dir, depth = 0) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.name.startsWith('.env') || /\.(p8|pem|db|sqlite)$/.test(e.name) || (depth < 2 && ['data', 'keys'].includes(e.name))) personal.push(full);
      if (e.isDirectory() && e.name !== 'node_modules') walk(full, depth + 1);
    }
  };
  walk(path.join(out, 'dashboard'));
  walk(path.join(out, 'studio'));
  if (personal.length) throw new Error(`personal or local files in the bundle:\n${personal.join('\n')}`);
}

/** Starts the bundled dashboard on a spare port with an empty data folder and waits for it to answer. */
async function checkDashboardStarts() {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-bundle-check-'));
  const port = 47390;
  const child = spawn(path.join(out, 'node', 'node'), ['server.js'], {
    cwd: path.join(out, 'dashboard'),
    env: { PATH: '/usr/bin:/bin', HOME: os.homedir(), NODE_ENV: 'production', PORT: String(port), HOSTNAME: '127.0.0.1', DATA_DIR: data, DISABLE_SCHEDULER: '1', OPENCONNECT_DESKTOP_TOKEN: 'x'.repeat(64) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  try {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const res = await fetch(`http://127.0.0.1:${port}/api/health`).catch(() => null);
      if (res?.ok && (await res.json()).app === 'OpenConnect') {
        log('the bundled dashboard starts and answers');
        return;
      }
    }
    throw new Error(`the bundled dashboard didn't answer within 60 s:\n${output.slice(-3000)}`);
  } finally {
    child.kill();
    fs.rmSync(data, { recursive: true, force: true });
  }
}

const started = Date.now();
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'licenses'), { recursive: true });
await bundleNode();
bundleDashboard();
bundleStudio();
await bundleFfmpeg();
pruneForeignBinaries();
copy(path.join(repo, 'LICENSE'), path.join(out, 'licenses', 'OpenConnect.txt'));
check();
await checkDashboardStarts();
fs.writeFileSync(path.join(out, 'bundle.json'), JSON.stringify({
  node: NODE_VERSION,
  version: JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).version,
  builtAt: new Date().toISOString(),
}, null, 2));
log(`done in ${Math.round((Date.now() - started) / 1000)} s → ${out} (${execFileSync('du', ['-sh', out], { encoding: 'utf8' }).split('\t')[0]})`);
