# Changelog

## Unreleased

### Added
- **OpenConnect for Mac** (Apple silicon, macOS 13.5+): download, open, add your App Store Connect key, done. The app runs OpenConnect itself (Node, the dashboard, the screenshot studio's renderer and ffmpeg are inside), on this Mac only, signed in by itself with a secret made at every launch: no server, Docker, Tailscale or password. Closing the window keeps syncs running; ⌘Q stops everything. It can also open your own OpenConnect server instead (**Connect to a Server…**): setup checks the address really is an OpenConnect server before saving it, tries https first for named servers, and asks twice before using plain http across the internet. GitHub Actions builds, signs, notarizes and smoke-tests the DMG (desktop/RELEASING.md lists the secrets); a `desktop-v*` tag publishes it as a release.
- **Product page assets, much more to work with** (Screenshot Studio → Product page). **Set up** fills the header and the search results asset in one step from what the app already has (first slide's headline or the app's subtitle, screenshots from the slides, colors from Style, a layout for each) and adds both to the export; words you already wrote stay. A **checklist** on the board shows what's missing or weak on each: no headline or screenshots, too many words, missing translations, and text that runs outside Apple's safe area or over the screenshots. **New layouts**: text right, one big device, screenshots rising from the bottom edge, a straight row, tilted, and screenshots only, plus **Copy look** and **Keep both assets matched**. **Finer controls**: headline size, text width and height, icon and name size, text colors, screenshot spacing, tilt, offsets, device frame, headline and subtitle per language, and 3840 × 2560 or 1920 × 1280 for search results. **Device previews** show the header as the top of a product page on iPhone, iPad and Mac (approximate crops) and the search asset under a search result. Assets saved before look exactly as they did. Also in the `appshot creative` command (`setup`, `--layout`, `--tilt`…) and the `setup_creatives` / `update_creative` tools.
- **Marketing, one view per app**: pick the app in the side bar's app list (as on the Dashboard and ASO). Its promo cards and stats cards show together, filtered with All · Promos · Stats · Animated; All Apps shows the stats cards. One size picker sets both (stats cards come in 4:5 and 9:16). Settings move to a panel on the right: **All cards** (promo look, text, screenshots; stats theme and range), or click a card for its own settings. The corner button enlarges a card, with its animation. On narrower screens the settings open in a popup.
- **Conversion**, a new dashboard section: impressions → product page views → first-time downloads → in-app purchases, with the rate at each step and its change in percentage points against the period before. Under it: impressions to downloads, proceeds per download, proceeds per 1,000 impressions and the share of redownloads. Under All Apps, every app's conversion rate side by side; apps with fewer than 20 page views are greyed out, since their rate is mostly noise. Click an app to open it.
- **New key metrics** worked out from the others: Conversion Rate, Page View Rate, Impression Conversion, Proceeds per Download, Purchases per Download, Redownload Share, Downloads per Day and Proceeds per Day. Rates change in percentage points. Hover over one to see how it's calculated. Conversion Rate and Proceeds per Download are switched on; add the others from Customize. The Apps table gets a Conversion column.
- **Four more hero cards**, Hook's siblings: **Spotlight** (one big tilted phone with a magnified detail of its screen lifted out beside it), **Cascade** (three phones stepping up across the card), **Big Number** (a giant figure in the accent colour: downloads, else the rating, or a number you type) and **Quote Hook** (a short 5★ review as the headline, trimmed to its first sentences; pick the review in the card's popup).
- **Six more promo cards**, each a different kind of post: **Full Screen** (the app's screen edge to edge, no phone, with the words on a dark fade), **How It Works** (three numbered steps, each a phone with its words under it), **Versus** (a table that ticks what the app does and crosses it for "Other apps"; type the rows and the other column's name), **Notifications** (a Lock Screen with the app's notifications stacked under the time), **Screen Wall** (a tilted wall of the app's screens behind its icon, words and badge) and **Price Tag** (the price on a swing tag, with an older price struck out when you type one). How It Works, Versus and Notifications start from the App Store description's features; type your own lines in the card's popup. All but Versus also come animated, and each has its own caption, short post and alt text.
- **Animated cards.** Hook, Launch, Spotlight, Cascade, Big Number and Quote Hook also come as a 6-second MP4 (H.264, 60 fps, the card's size) for Reels, TikTok, Shorts and X: the words rise in one after another, then the phones slide up and settle. Switch a card's popup to Animated to watch it, and Download MP4 to save it; the first one takes a few seconds, after that it's kept. Cards that animate have a clapperboard by their name. Also for scripts and Claude: `/api/marketing/video` with the card's parameters, and `video: true` on the marketing_card tool. The image now includes ffmpeg for this.
- **Choose the numbers on promo cards.** Rating, Downloads, Countries and Price can each be switched on or off for all cards (Show, in the toolbar) or for one card (its popup). Countries is off by default, and the default wording no longer mentions countries (Loved By now reads "Loved Around The World").
- **Milestone picks what it celebrates**: downloads, ratings, average rating, written reviews, countries, time on the App Store or the new version. The picker shows each with the app's figure and greys out the ones not reached yet. Automatic takes downloads, else ratings, else time on the App Store.
- **Badges you pick.** In a promo card's popup, choose which badges it shows and in what order: rating, downloads, ratings, reviews, price, category, time on the App Store, version or countries. They fill the laurels, the chips and the App Store page's info strip. Big Number and Top Rated can also pick what their big figure shows, from the same list as Milestone.
- **Remove an app completely** (Settings → Customize → Apps → Remove): its sales, subscriptions, impressions, ratings, chart positions, reviews and ASO data are deleted, and syncs leave it out from then on even while App Store Connect still lists it. Removed apps can be restored.
- **Edit button** on every promo card, to open its settings (clicking the picture still works too).
- **Stats cards can be set up too**, in the toolbar under each template. Milestone: what it celebrates (first-time downloads, ratings, average rating, years on the App Store, apps, countries), up to three tiles under it in any order, and the small line and the words under the number. Rating: what sits under the rating (review breakdown, top storefronts, both or nothing) and whether to show the storefront count. Review: whether to show the reviewer's country. Countries are off everywhere by default; the Overview's Countries Reached and Storefronts tiles come off once and can be turned back on.
- **More of each card can be typed over** in its popup: the small capitals line (Launch, What's New, Milestone), the big number (Big Number, Milestone, Top Rated) and the words under it (Milestone, Top Rated). The post kit's captions follow the same choices. For scripts: `nums`, `eb`, `fig`, `figl` and `ms` on `/api/marketing`, and the same options on the marketing_card tool.

### Removed
- The README screenshots, which showed real sales figures.
- Four unused interface components and their packages (Select, Tabs, Tooltip, Separator).

### Fixed
- One app that App Store Connect refuses reviews for (often one deleted there) no longer stops reviews for every app after it; the error now names the app and suggests removing it.
- The Stats Milestone card drew the promo Milestone card instead (both are called Milestone). Stats links now say `kind=stats`; older ones still work.
- Promo review cards no longer show the reviewer's country unless Countries is on.
- A rating used as a big figure ("4.6★") drew its star as an empty box. It's drawn as a star now.
- **Hook**, a new promo card made for organic posts: one big scroll-stopping line (the App Store description's first sentence until you type your own) with two iPhones tilting up from the bottom edge, and the app's rating, downloads and countries in laurels.
- **Promo cards match each app.** The accent now comes from the app's icon by default ("Icon" in Accent), so every app's cards are in its own colours. The palette colours and custom colour still work.
- **Two new styles: Aura** (a soft mesh of the app's colour on warm white) **and Ink** (near-black with the colour glowing up from below). Aura is the default for new setups. The darker styles get a fine film grain, so large areas of colour don't band.
- **Serif headlines.** Type: Sans or Serif, for all cards or one. Serif sets headlines in an editorial serif with the accent words in italic.
- **Accent words in headlines.** Put \*stars\* around words to set them in the accent colour (or on a marker, on Gradient and Bold, or in italic, in Serif). The cards' own headlines use it ("Meet \*Fen\*", "Loved In \*103 Countries\*").
- **Laurels.** Launch, Hook and Download show the rating, downloads and countries between laurel branches, as award-winning App Store pages do.
- **Post kit.** A card's popup has the words to post with it: a caption with hashtags (Instagram, Threads, TikTok, LinkedIn), a short post that fits X with the link, and alt text, each with a Copy button. They follow the card's own wording.
- **Customize on the dashboard.** The button next to the date range switches the dashboard into customizing: drag sections by their handle and metrics by their card to move them (or use the arrows on a touch screen), make sections full or half width, hide them, add hidden ones back, and set metrics per row. Changes save as you go.

### Changed
- **Stats you can trust.** Comparisons now cover the same number of reported days: December so far is compared with the same days of November, not all of it, and a week Apple has reported six days of with the six days before. Downloads per Day and Proceeds per Day work under All time (they used to show the lifetime total). A range that starts inside a month Apple only keeps as one total no longer counts that whole month; a note says which days are left out. When the analytics reports (impressions, page views) end before the sales reports do, rates divide only the downloads up to that day and say "Through …". Proceeds in a currency without an exchange rate are left out with a warning, never counted 1:1 as dollars. Ratings ignore storefronts not seen in the last week and the ratings trend skips half-finished checks.
- **Clearer metric names.** Downloads ÷ impressions is now **Conversion Rate**, as in App Store Connect; downloads ÷ product page views is **Page Conversion**. In-App Purchases and Proceeds per Download say that subscription renewals are included.
- **ASO is built on real data only.** A throttled or failed App Store request is no longer saved as "rarely searched" or "200+"; the last good figure stays. Ranks say "—" before the first check and "Not in N" when search returned fewer than 200 apps, show the date of the last good check when recent checks failed, and moving into or out of the top 200 shows New or Out instead of an invented number of places. Popularity and difficulty are labelled as estimates, with what they're based on. The listing score is now **Search space used**: the share of the 160 indexed characters (name, subtitle, keywords) doing work, and a field over its limit is an error. Filler-word and plural checks only run on English listings. Keyword ideas show how many competing apps use each word, and openings are only suggested when the listing doesn't already have them in the name or subtitle.
- **One look across the app.** Buttons match the inputs' heights and space their icons the same way; banners share one style; small type uses one size; the world map and reach map use the chart colours; every page title names the page.
- **New app icon.** A white area chart on solid black, in the browser tab, on the Home Screen and in the side bar.
- **A new look, shared with Coffer and Quire.** Pages sit on a grey canvas beside a floating side bar with OpenConnect's places, and the app list moves into it on the dashboard and ASO pages. Fold the side bar down to icons with the button at its top; it stays folded. Each page has a large title (the selected app's name on the dashboard), with its controls beside it. Inter throughout, softer greys, rounder cards, and a blue accent. On phones, the large title scrolls away into a small one in the top bar.
- Settings → Customize no longer has "App list: left or right side", since the app list is in the side bar.
- **Promo cards look sharper.** A proper "Download on the App Store" badge with the Apple mark, larger phones that run off the edge, soft shadows under the phones, bigger type on Launch so it reads in a feed, and 9:16 cards keep their words clear of the bars Stories, Reels and TikTok draw over the top.

## 1.6.0

### Added
- **Review Highlight**, a new promo card: one real review, as large as it fits, with its stars, title, who wrote it and where, and the app underneath. Pick the review in the card's popup from all of the app's written reviews (newest first, filtered by rating); until you do, it shows the newest short 5★ one. Long reviews get smaller text instead of being cut off. Also for scripts and Claude: `&review=<id>` on `/api/marketing`, with the ids in `/api/marketing/promo`.

### Fixed
- **Cleaner promo cards.** Headlines shrink to fit instead of ending in "…" (Top Rated on 9:16), and a headline's lines stay as typed (Loved By no longer breaks "102 Countries" in two). Release notes and features wrap to three lines before they're shortened, so the last one isn't cut mid-sentence. On the Reviews card the two reviews behind show their first two lines in full instead of fragments under the front one. The App Store Page card floats as a whole card when it fits, rather than stopping short with square corners. On 16:9, Features, Loved By and Reviews put the app and the App Store button along the bottom of the whole card. Milestone's confetti stays clear of the text.
- A promo card's popup opens at full width again: on most screens it was cut to half the window, hiding the card's settings.
- On phones, Marketing's size buttons show just the ratio (4:5), and each option's label stays with its controls when the row wraps.

### Security
- **minimatch 11** for the linter and the studio's ZIP export (GHSA-g3hv-75wg-m249). Both only match file names they generate themselves, so OpenConnect wasn't exposed, but it clears the alert.

## 1.5.0

### Added
- **Today, Yesterday and any single day.** The dashboard's range menu now starts with **Today** and **Yesterday**, and **Pick a day…** opens a calendar. A one-day view gets a day bar with ‹ › to step day by day, every number is compared with the day before, and the History chart shows the two weeks up to that day with it marked. Days follow Apple's reports (Pacific time); a day Apple hasn't published yet (Today, or Yesterday early in the morning) says so instead of comparing zeros with the day before.
- **Apps**, a new dashboard section: every app's first-time downloads, redownloads, updates, IAP units, proceeds, impressions and page views side by side, with an All apps total and the change against the previous period. It follows the selected range, so on one day it's that day for every app; click a row to open that app. Columns can be switched off in the section or in Settings → Customize.

### Changed
- Container logs are capped at three files of 10 MB each, so a long-running install can't fill the disk with logs.

## 1.4.0

### Added
- **ASO**, a new page in the top bar for App Store search. **Keyword ranks:** track keywords per app and storefront and get your daily rank in the top 200, 90 days of history, a popularity estimate from App Store search suggestions, a difficulty score, the top results, and suggestions to track next. **Listing audit:** every locale's name, subtitle, keywords and promotional text from App Store Connect, scored, with the wasted characters spelled out and a keyword editor that cleans them up live. **Search funnel:** search vs browse vs links, impressions → page views → Get taps, by week and storefront, with the storefronts worth localizing. **Changes & impact:** keyword and description changes from version history, name and subtitle changes from each sync, and your own notes, each with search and downloads two weeks before and after. **What to do next** sums it up. Also at `GET /api/aso`. Listings sync with Sales & analytics (needs an App Manager, Developer, Marketing or Admin key; Settings → Sync → App Store listings) and keyword ranks with Ratings & Rankings. The page has the dashboard's app sidebar, and **All Apps** compares every app's listing, keyword ranks and search side by side with what to do first in each.
- **Keyword fields are tracked automatically.** Every term in each locale's keyword field is ranked in that language's storefront (German in Germany, Japanese in Japan…) and follows the field as it changes in App Store Connect; tabs on the ASO page switch between the listing's languages. Turn it off in Settings → Sync → Track keyword fields.
- **ASO from Claude.** New `aso_*` MCP tools and `appshot aso` commands read every app's ASO, search keywords live, track keywords, and change listings in App Store Connect: keywords, subtitle, name, promotional text, description and What's New. Changes are planned first (old → new text, score before and after) and only written when applied. A new token scope, **ASO changes**, allows it; Marketing tokens can read ASO. The page's keyword editor can also **Save** to the version being prepared.
- **Signal notifications** (Settings → Notifications), through your own signal-cli-rest-api server, to a phone number or a group by name: a message as soon as an app enters a top 100 chart, and a **daily recap** at a time you pick of each app's downloads and proceeds, ratings, new reviews and chart moves. The recap is also at `GET /api/notify`.
- **Projections** on the dashboard: first-time downloads, impressions, product page views and proceeds over the next 30 days, 90 days or 12 months, each with a likely range and its pace against the last 28 days, charted after the actual numbers. It also shows your impressions → page views → downloads funnel and conversion rate (and your best 28 days), a **what-if** with sliders for more impressions and a better conversion rate (extra downloads, and proceeds at your recent proceeds per download), and when you'll pass your next download milestone. Also at `GET /api/forecast`.
- **Marketing for Claude and scripts.** API tokens now have scopes: **Screenshot studio**, **Marketing**, or both. With Marketing, the `appshot` CLI (`appshot marketing apps|stats|forecast|promo|card`) and the MCP connector (`marketing_catalog`, `marketing_stats`, `marketing_forecast`, `marketing_promo_material`, `marketing_card`) read the figures the cards show, the projections, and render any stats or promo card to PNG. New endpoints: `/api/marketing/catalog` and `/api/marketing/stats`. Existing tokens keep opening the studio only.
- **A faster Marketing page with more cards.** **Customize** folds away the option rows so the cards get the room, and **S / M / L** sets the card size. Four new promo cards: **Features** (a checklist from your description), **App Store Page** (a mock product page with your screenshots and rating), **Top Rated** and **Milestone**. Cards draw on several cores at once; App Store listings, icons, screenshots and drawn cards are kept on disk (under `data/cache/marketing`), and the cards you use are drawn ahead after each sync and on start, so the page opens with them ready and stays fast after a restart or update.
- **OpenConnect as an app on your phone.** Add it to your iPhone's Home Screen (Share → Add to Home Screen) or install it from Chrome, and it opens full screen with its own icon, like an app. On phones, Dashboard · ASO · Marketing · Studio · Settings sit in a **tab bar** along the bottom, each page's title and controls sit in the top bar, popups slide up from the bottom as **sheets**, and pages fit around the notch and home indicator. In the installed app, **pull down** at the top of a page to refresh it, and if the server can't be reached, an offline screen shows (and reopens the page when the server's back).

### Changed
- **better-sqlite3 12**, which ships prebuilt binaries for Node 22 and 24, so running OpenConnect outside Docker on Node 24 no longer needs a compiler.
- On touch screens, buttons dim while pressed, hover highlights no longer stick after a tap, taps respond at once, and tapping a field no longer zooms the page. On phones, Marketing's option rows scroll away with the page instead of staying pinned under the top bar.
- Under the hood: Tailwind CSS 4 (pages look the same), eslint 10, and newer Docker actions for the release builds.

### Security
- **fflate 0.7.5**, which the card renderer uses to read its fonts, for an infinite loop on malformed ZIP64 archives (GHSA). OpenConnect never opens ZIP files from anyone else, but it clears the alert.

## 1.3.0

### Added
- **One top bar on every page:** OpenConnect, Dashboard · Marketing · Studio, the page's own controls and Settings, always in the same place (the studio included, in its own colours). The studio starts in your OpenConnect light/dark setting.
- **Edit each promo card on its own.** Clicking a card opens it large with a settings panel beside it: size, style, accent, iPhone colour, App Store button and rating, its own text (headlines keep line breaks), its own screenshots, and for Reviews which reviews to quote. Anything left alone follows the toolbar, which now sets every card; Reset puts a card back.
- **Loved By shows where people love it:** "Loved In / 42 Countries" over the dashboard's world map with every App Store country, green where the app has downloads and red where it doesn't yet.
- **Reviews**, a new promo card for your 5★ reviews: one review, or three with the first in front and the other two fanned out behind it. Pick which reviews it shows, in order, with the rating above them.
- **Promo screenshots from the studio.** App promo cards show screenshots you pick on the Marketing page, in order: the app's raw screens from its studio project (matched by Apple ID, bundle ID or name) or its App Store ones. They're drawn in the studio's iPhone, with Dynamic Island and side buttons, in a frame colour you choose.
- **Screenshot studio** at `/studio`, behind the same sign-in. Design, localize and export App Store screenshots for iPhone, iPhone Duo, iPad and Mac. It runs as a second container with headless Chromium (`openconnect-studio`), and its data lives in `./data/studio`.
- **API tokens** (Settings → Security). Claude's `appshot` CLI and MCP server reach the studio with `OPENCONNECT_URL` and `OPENCONNECT_TOKEN`. A token only opens the studio, never your sales data or settings, and each one can be revoked.
- **App promos.** The Marketing page has a second mode that makes promo cards for one app you pick, built from its live App Store listing: **Launch** (screenshots in phone frames), **What's New** (the current version's release notes), **Screenshots**, **Loved By** (where in the world it's downloaded), **Reviews** (rating and your best short 5★ reviews) and **Download** (call to action with rating, downloads, countries and price). Every template renders at once, so **Download all** gives you a full set.
- Promo cards come in five styles (**Studio**, **Light**, **Gradient**, **Bold**, **Glow**), any accent colour, and four sizes: 1:1, 4:5, 9:16 and 16:9. You can override the headline, tagline, button text and release notes, and the text is kept per app. You can also hide the App Store button or the rating.

### Changed
- **Marketing loads much faster.** The grid's previews are drawn smaller (full size when you open or download a card), Reviews cards no longer use a costly blurred shadow, and app icons and listings download once, outside the one-at-a-time render queue.
- **Loved By's legend** counts the countries without downloads too: "10 of 175 App Store countries · 165 not yet".
- **A more consistent look:** every input and select shares one style (with placeholders and focus rings), status colours match in light and dark, popups use the same headings, Settings lines up with the top bar and shows "Saved" once, and every button has a keyboard focus ring. Section names in Customize match the dashboard's (History, Breakdowns).
- **Screenshots** cards read "See Daybook / In Action" on two lines.
- Card images are tied to the build, so a browser never keeps showing a card drawn by an older version after an update.
- **What's New** cards read "Version / 1.4.0 / Is Here!" on three lines, and release notes are trimmed to what fits.
- **Reviews** cards shorten a long front review to what fits under the headline and rating, so it never runs into the header.
- The studio's editor and its data API are part of the dashboard app itself; the studio container only renders (slide images, previews, exports) and can be restarted without interrupting editing.
- The dashboard's icons are on lucide-react 1.x, the same as the studio.
- **Share is now Marketing**, at `/marketing`. The old `/share` address redirects there.

### Security
- **Next.js 16.4.3**, fixing a critical remote code execution in the image optimizer (OpenConnect has it turned off) and a denial of service in Server Actions. Next.js now refuses to build 16.4.0.
- The screenshot studio's dependencies: body-parser (denial of service), fast-uri, ip-address and zod; zod and postcss-selector-parser in the dashboard too. The studio container moves to **Playwright 1.64.1** and its Chromium.
- **satori 0.33.5**, the card layout engine, which escapes text properly in the SVG it draws (GHSA-wx4j-mvgx-mqwp): review text, app names and descriptions come from other people. Cards look the same apart from headlines wrapping more evenly.
- Every other dependency is on its latest compatible release (React 19.3.1, Radix UI, Lucide, Express 5.3, Vite 8.3.5, dotted-map 3).

### Fixed
- **Revoking an API token** works again: Revoke asks inside the page (Revoke / Cancel) instead of a browser pop-up that some browsers block, and says so if the server refuses. Full re-sync and Reset layout ask the same way.

## 1.2.0

### Added
- **More share card designs.** Alongside Overview, the Share page now makes **Global Reach**, **World Map**, **Rating**, **Review** (one of your best recent 5★ written reviews, with "Another review" to pick a different one) and **Milestone** cards, all in the dashboard's look and in both 4:5 and 9:16.
- **Global Reach** on the dashboard: in how many of the 175 App Store storefronts each app has been downloaded, all time, with a map, a per-app comparison and the countries not reached yet. A **Countries Reached** KPI shows the count and how many are new in the selected range.

### Changed
- The **World Map** counts **first-time downloads** (new customers) instead of first-time plus redownloads, on the dashboard and on the World Map share card. The country tooltip still lists redownloads.
- Dashboard sections added in an update appear next to the section they belong with, instead of at the end of a saved layout.

## 1.1.0

### Added
- **Sync report.** When a sync you started finishes, a popup shows exactly what changed: sales totals and per-app deltas, new and revised report dates, impressions and subscriptions, new reviews and responses, rating changes, and chart positions gained, lost or moved. The latest report for each job is under **Sync → What changed**.
- **Optional password.** `OPENCONNECT_PASSWORD_REQUIRED=false` turns sign-in off for single-user, localhost-only setups. Cross-site request protection stays on, and pages are only served under local hostnames to block DNS rebinding (`OPENCONNECT_ALLOWED_HOSTS` adds more).
- `OPENCONNECT_PASSWORD_FILE` reads the password from a file, such as a Docker secret.
- A startup warning when the password is off or `OPENCONNECT_PASSWORD` is too short.
- Security policy, contributing guide, issue templates and CI.
- Dependabot updates for npm, the Docker base image and GitHub Actions.
- Published Docker images for Intel and ARM at `ghcr.io/oddomens/openconnect`. `docker compose up -d` now pulls the image, and `--build` builds from source.
- Licensed under MIT with the Commons Clause: free to use, modify and share; not to be sold.

### Changed
- Upgraded to Next.js 16 and React 19. Next.js 14 no longer receives security fixes, and production dependencies now have no known vulnerabilities.
- The Docker image runs on Node.js 22 LTS (Node 20 reached end of life).
- `npm run lint` uses ESLint 9 with a flat config.
- Password hashes use OWASP's recommended scrypt cost. Existing hashes upgrade on next sign-in.
- A password set with `OPENCONNECT_PASSWORD` is now checked against a scrypt hash too, instead of a plain SHA-256 comparison.
- Native scrollbars follow the light/dark theme.

### Fixed
- Production builds no longer trace the whole project. Before, a local `npm run build` could copy `data/` and `keys/` into `.next/standalone`; the Docker image was never affected, thanks to `.dockerignore`.
- `/api/reviews` no longer accepts a negative `limit`, which used to return every review in one response.
- Sync summaries use singular wording for single items ("1 daily sales report").

## 1.0.0

- Initial release.
