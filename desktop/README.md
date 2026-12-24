# OpenConnect for Mac

A small native window onto your own OpenConnect server, built with [Tauri](https://tauri.app).
It holds no copy of the dashboard: on first launch it asks for your server's address (for
example `https://openconnect.your-tailnet.ts.net`), then opens that server's own dashboard. It
stays a few MB and is always the same version as your server.

- **Change Server…** is in the OpenConnect menu. Reload is ⌘R.
- The window only shows the picker and your server. Other links open in your browser.
- Camera, microphone, location, notifications and the rest are denied: OpenConnect uses none.

## First launch

1. Enter your server's address. A name like `openconnect.your-tailnet.ts.net` is tried over
   https first; an IP address or `.local` name on http (port 3000 first).
2. The app checks that an OpenConnect server answers there before it saves anything. Plain http
   across the internet (not this network, not the tailnet) gets a warning and needs a second
   press of **Connect anyway**. An https address that redirects to http is refused.
3. The window then opens your server's own sign-in. On a brand-new server, OpenConnect asks for
   the one-time setup code printed in the server's log (`docker logs openconnect`) before
   you choose a password, so nobody else on the network can claim it first.

The app keeps only the server address (`server.json` in its settings folder). Your password and
session cookie stay in the window's own web storage, like a browser's; nothing else is stored.
macOS may ask to let OpenConnect reach your local network: allow it for a server on your LAN.

## Getting the DMG

GitHub builds it: **Actions → Desktop → Run workflow** (or push a `desktop-v*` tag to publish a
release). The run's artifact holds `OpenConnect-macOS.dmg`, a universal build for Apple silicon
and Intel.

With the Apple secrets set on the repository (`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`,
`APPLE_API_ISSUER`, `APPLE_API_KEY_ID`, `APPLE_API_KEY_P8`) it is signed with your Developer ID
and notarized. Without them it is signed ad hoc: the first time, right-click the app → **Open**.

## Building on a Mac

```sh
cd desktop
npm ci
npm run dmg     # → src-tauri/target/release/bundle/dmg/
```

Needs Rust (`rustup`) and the Xcode command line tools. `npm test` runs the URL-guard tests.
