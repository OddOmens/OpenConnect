# OpenConnect for Mac

OpenConnect as a Mac app, built with [Tauri](https://tauri.app). Download it, open it, add your
App Store Connect API key in Settings, and it works: no server, Docker or Tailscale. Your data
stays on your Mac.

If you already run OpenConnect on a server, the app can open that instead: **Connect to a
Server…** in the OpenConnect menu.

- Apple silicon Macs, macOS 13.5 or later.
- Closing the window keeps OpenConnect running (syncs carry on); click the Dock icon to bring it
  back. **⌘Q** quits and stops it. Reload is ⌘R.
- **Use OpenConnect on This Mac** and **Connect to a Server…** switch between the two at any
  time. Your data on this Mac stays put either way.
- **Show Logs** opens the log folder, for when something goes wrong.

## On this Mac

The app carries everything OpenConnect needs (made by `scripts/prepare-bundle.mjs`): Node, the
dashboard, the screenshot studio's renderer with a headless Chromium for exports, and ffmpeg for
animated cards. On launch it starts them in the background and opens the dashboard.

- **No password.** OpenConnect listens on this Mac only (127.0.0.1), and the window signs itself
  in with a random secret the app makes at every launch. Other computers can't reach it at all.
- **The studio renderer** only answers the dashboard (another random secret per launch), so other
  accounts on the same Mac can't use it either.
- **Your data** (the database with your API key, screenshots, exports) is in
  `~/Library/Application Support/com.oddomens.openconnect/data`, readable by your account only.
  Logs are in `~/Library/Logs/com.oddomens.openconnect`.
- To move to a server later, copy `data/dashboard.db` (and `data/studio`) into the server's data
  folder while both are stopped.

Signal notifications need a Signal gateway (see the main README), which the app doesn't include.
Everything else works the same as on a server.

## Connecting to a server

1. Enter your server's address. A name like `openconnect.example.com` is tried over https first;
   an IP address or `.local` name on http (port 3000 first).
2. The app checks that an OpenConnect server answers there before it saves anything. Plain http
   across the internet (not this network, not a tailnet) gets a warning and needs a second press
   of **Connect anyway**. An https address that redirects to http is refused.
3. The window then opens your server's own sign-in. On a brand-new server, OpenConnect asks for
   the one-time setup code printed in the server's log (`docker logs openconnect`) before you
   choose a password, so nobody else on the network can claim it first.

The app keeps only the server address (`server.json` in its settings folder); your session stays
in the window's own web storage, like a browser's. macOS may ask to let OpenConnect reach your
local network: allow it for a server on your LAN.

In both modes the window only shows OpenConnect; other links open in your browser. Camera,
microphone, location, notifications and the rest are denied: OpenConnect uses none of them.

## Getting the DMG

GitHub builds it: **Actions → Desktop → Run workflow**, or push a `desktop-v*` tag to publish a
release. The run's artifact holds `OpenConnect-macOS.dmg`. Signing and notarizing need five
repository secrets: [RELEASING.md](RELEASING.md) walks through them step by step.

## Building on a Mac

```sh
npm ci && npm run build                 # in the repo root: the dashboard
node desktop/scripts/prepare-bundle.mjs # Node 24 on Apple silicon: fills desktop/bundle/
cd desktop
npm ci
npm run dmg                             # → src-tauri/target/release/bundle/dmg/
```

Needs Rust (`rustup`) and the Xcode command line tools. `npm test` runs the app's tests. Without
`desktop/bundle/` (a plain `mkdir bundle` is enough to compile) the app can only connect to
servers.
