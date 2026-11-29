# Status — koiafk (Sun Nov 29)

## Now
- Docs and wording pass (Nov 29 ~14:00, on known-good-8, no feature or layout change): README Jetson brain section,
  Nov 28-29 progress, Not tested yet list, Who built what for Nov 29 (Luka's Jetson work is built, not research
  only). Privacy texts corrected: with a Jetson address, Analyze/Ask send lookups, device name, block list and the
  report's apps, domains and permission uses over plain HTTP (README, docs/DEMO.md, TECHNICAL-REPORT row 7 and
  diagram labels, BrainCard, Settings Jetson note,
  Apps privacy line in Soft and Pixel, demo notices). Old Android notes (PROGRESS, NEEDS_ME, REPORT) marked.
  Tests: mobile 101/101, tsc, export ios. CLAUDE.md Ownership still says "research only, not built" (shared, ask).
- Second pass (Nov 29 ~13:25, screenshots on the iPhone): demo data (`mocks.ts`) spread over 24 h, same 15
  lookups and counts, still labelled. Log shows categories capitalised like other screens. Tools > Block list
  subtitle no longer repeats the demo notice. Block list: demo/not-set-up state explains itself with Start
  monitoring; an error shows once; no divider under the last row; typed blocks no longer name the domain as company.
  Apps: "Choose report file above" (button is above). Tests: mobile 80/80, server 70/70, tsc, export ios.
- Solidity pass (Nov 29 ~12:50, checked on the iPhone with screenshots via pymobiledevice3, no redesign): one shared
  chart (`ui/HourChart.tsx`) on its own panel for Simple/Detailed/Pro Home and company pages: tracker lookups per
  clock hour, refused vs got through, one gridline with its value, baseline, real hour labels (no "now" on old demo
  data), tap a bar, empty state, other lookups as one number. Detailed "refused" and "tracker domains" now count the
  same way as Pro. Simple hero says "last 24 hours" (was "today"). Pro Overview no longer scrolls under the status
  bar. "Grey: ..." and "Tap a domain ..." moved to the info sheet. Settings device row no longer "This phone / This
  phone". Pro rows show one time when first = last seen. Report import caps a damaged row's hits (10,000) so it
  cannot hang. Tests: mobile 80/80, server 70/70, tsc, export ios.
- UI polish (Nov 29 ~10:10, NOT tested on a phone yet; redesign stash rejected, not restored): Appearance labels
  grouped with their controls (no negative margin), Density and Corners stacked full width so "Comfortable" fits.
  Tapping the active tab scrolls to top (`useTabScrollRef` in soft/Screen.tsx, also Pro Overview); pushed pages
  cover the tab bar, so they return by swipe-back. Header title shrinks before truncating next to a long device
  name; compact view-card hints get 3 lines; hour-chart labels fixed line height. Tests 77/77, tsc, export ios.
- UI Step 1 (Nov 29 ~08:40, NOT tested on a phone yet): design system + screenshot fixes. Settings > Appearance:
  theme (Match system = Graphite dark / Paper light, Graphite, Paper, Midnight, Terminal; palettes in
  `theme/palettes.ts`, no green, refused neutral), font (Plex default, Editorial, System; `theme/Text.tsx` maps
  weights, Plex Mono only for domains), density, corners, preview, Reset; keys `uiTheme/uiFont/uiDensity/uiCorners`.
  Solid compact header that collapses on scroll, status as a dot (`soft/Screen.tsx`, `DeviceLine`). Themed switches
  (`SoftSwitch`). One segmented filter + sort menu. Domain rows count refused in the same range (`domainTable`, test).
  Non-tracker domains full contrast. One-line notice + info sheet (`soft/InfoNote.tsx`). Live/Log open with the last
  15 min, new rows animate in, no zero tiles, no "poll 5 s". Settings: view cards in a row, no giant button.
  Packages (npx expo install): react-native-svg, @expo-google-fonts/ibm-plex-sans, ibm-plex-mono, newsreader.
  Tests: mobile 77/77, server 70/70, server check, tsc, export ios.
- Three views (Nov 29 morning, app only, NOT tested on a phone yet): Simple (default: big number, plain words, tabs
  Home / Activity / Settings), Detailed (category chart, filters; + Companies, Tools) and Pro (Overview, Log,
  Domains table with search/filter/sort/first-last seen, block list, CSV/text export, long-press copy). Chooser
  "How do you want to see it?" once on first open (also existing users), Settings > Appearance; key `uiView`.
  Shared logic `ui/model.ts` (tested), design tokens `TYPE`/`SPACE`/`categoryColor` in theme/soft.ts, parts in
  `ui/soft/kit.tsx`. Pixel kept in the code, hidden (`ready: false`). Route `report` -> pushed `/apps`; new
  `/blocklist`, tabs `companies`, `tools`. Haptics on Block/Allow/Undo/Shield, count-up numbers, charts grow once,
  all off with Reduce Motion. New packages: expo-haptics, expo-clipboard (`npx expo install`).
  Fix: a failed Block/Allow/Shield change kept its error only until the follow-up list read cleared it; now
  `blockErrors` keeps it until the next change (test). Tests: mobile 71/71, server 70/70, probe 6/6, tsc, export ios.
  docs/DEMO.md and docs/design/DEMO.md rewritten; README: 187 tracker domains, views, credits.
- Roles from Nov 29 05:45 (agreed with Luka): koiafk owns app troubleshooting and all app UI. Luka researches a
  Jetson integration (phone integrity check station): research only, not built.
- `main` = 77c4ecf, tag `known-good-4`. Live server version `2b81b88b-8462-4644-a11b-793bde41b85b`; to go back to
  it after a later deploy: `cd server; npx wrangler rollback 2b81b88b-8462-4644-a11b-793bde41b85b`.
- Seen working on Luka's iPhone (iOS 26.6.1, Expo Go, Nov 29): setup from zero, Block known trackers, Allow / Undo,
  manual Block, website recovery key, wrong-profile fix.
- App check (c218377): Live or Apps > Check one app > Start, use one app, Stop > tracker companies in that time,
  marked "Seen before" if looked up in the 2 minutes before Start, last 20 saved on the phone. Says DNS can't prove
  which app. Worked on the iPhone (koiafk, Nov 29). Tests: capture 44/44.
- Take action per company: company screen > Take action: the company's own settings page (Google, Meta, Microsoft,
  X, LinkedIn, Pinterest, Yahoo, LiveRamp, TikTok; Snapchat as steps), AppChoices for ad companies, and "Ask apps
  not to track" (iPhone Settings > Privacy & Security > Tracking) for every company.
  Test: every link https and NOT on a tracker domain (the opt-out pages of AppsFlyer, Adjust, Branch, Mixpanel,
  Criteo and Amazon's redirect are, so Block known trackers refuses them; measured). Tests: capture 48/48.
  iPhone (koiafk, Nov 29): every link opens on the company's own site. Google My Ad Center (link 1) opened already
  signed in and showed the right page. The others stop at sign-in (no account): where they land after sign-in is
  not verified. Which links show the right page without sign-in: not checked. Settings > Privacy & Security >
  Tracking (Allow Apps to Request to Track) exists on the iPhone (iOS 26.6.1).
- Hotspot test (Nov 29, iPhone iOS 26.6.1): a Xiaomi with Private DNS off and Chrome secure DNS off, on the
  iPhone's hotspot, showed up in the app's Live list (android.googleapis.com and much more). Apple's docs: neither
  `com.apple.dnsSettings.managed` (our profile) nor its iOS 27 replacement `com.apple.configuration.network.
  dns-settings` (supervised only) has a hotspot/tethering key; OnDemandRules match only the iPhone's own interface
  (Ethernet/WiFi/Cellular), SSID, DNS domain/server or a probe URL. Profile unchanged. App: `HOTSPOT_NOTICE`
  (capture/index.ts) shown in Setup (under This phone) and Live (Soft + Pixel, Mycelium source, not demo). No IP or
  domain filtering. App check counts can include hotspot devices (its note already says so). Blocks for hotspot
  devices: not tested. README limits + both demo prep lists: hotspot off.
- Not tested: "Nothing found for this key" dialog on a phone (unit tests only), Safari after a full close, Pixel,
  NextDNS, Android, other iPhones.

## Who did what (from `git log`, commit times, Tbilisi UTC+4)
Commit time is when work was committed, not when it started. Before the event: the Android app (`app/`, `engine/`)
by both, about half each (see README).

Sat Nov 28
- 00:39 Luka: initial commit (repo with the Android app).
- 01:36-03:09 koiafk: shared Expo base (SDK 58, types, demo data, task/status docs); 3 design directions (A chosen);
  design A screens + Settings; live NextDNS data with loading/empty/error; App Privacy Report import screen;
  B/C layouts; Live screen (polling, catch-up, backoff) and guided NextDNS setup.
- 02:04-02:58 Luka: `tools/dns-probe`; capture `fetchContacts` (NextDNS) + `summarize`; `importPrivacyReport` with
  fixture; tracker list test fix (CRLF).
- 03:37 Role swap: koiafk capture/backend, Luka UI.
- 04:00-05:19 koiafk: Mycelium DNS server (Worker + D1) and deploy; website (create ID, profile, live trackers,
  report import); hotspot finding; Start monitoring in one tap + other devices.
- 04:24-04:39 Luka: source-aware capture texts; first iPhone test passed (Live via Mycelium server, report import).
- 05:16-06:43 Luka: 3-design plan; "needs blocking" logic + hook; Soft building blocks and Soft Overview; tabs
  Home/Live/Apps/Settings, Live auto-start; linked the Expo project for EAS Update.
- 06:26 koiafk: expo-updates + runtime for Expo Go; Setup screen in Soft layout.
- 07:02-07:17 koiafk: blocking on the server + capture API (`blockDomain` etc.), deployed.
- 12:19-13:07 Luka: blocking wired into the app (Block / confirm / Undo); Soft polish (large text, VoiceOver, dark
  contrast); Pixel design (assets, island scene, animation, pan/zoom, selectable); demo script + 2nd-iPhone checklist.
- 12:23 koiafk: review pass (SERVFAIL on upstream failure, body caps, smoke test, README judge section, DEMO.md).
- 15:35-17:22 Luka: removed Native/Report/Console; Soft iOS steps S1-S6 (radii, type, SF Symbols, glass tab bar,
  white hero); Appearance setting; Home reload on return; themed loading screen; CLAUDE.md step workflow.
- 17:17-18:44 koiafk: faster blocking (TTL 10 s, 5 s list) + install page, deployed; website blocking; README
  credits; website one-tap redesign + Home Screen icon; android-clean app start (CI build).
- 17:43 Luka: `docs/RESEARCH-LUKA.md` (competitors, feature ideas, pricing, pitch facts).
- 19:33-20:11 Luka: Pixel terrarium from the Android garden (pets placed like Android, parasites orbit, Apps/Trackers
  sheet, docked tab bar); merged as PR #1 at 22:54.
- 19:33-23:44 koiafk: CI fix; website request limits + block proof; android-clean Network tab; iOS research docs;
  website Apps view; Shield "Block known trackers" (server + website); fresh-list wait fix; app accepts the website's
  recovery key + checks which DNS profile is in use; app shows Block known trackers (in Luka's files, approved).

Sun Nov 29
- 01:19-01:35 koiafk: technical report.
- 04:04-04:41 koiafk: USB diagnosis on Luka's iPhone -> Install profile fix, recovery key check; status history.
- 04:41 koiafk: App check (Start, use one app, Stop).
- 05:39 koiafk: Take action per company.
- 05:45 Roles: koiafk app troubleshooting + all app UI; Luka Jetson integration research (not built).

## History: what worked, what didn't, why
| Step | Worked | Didn't, and why | Changed |
|---|---|---|---|
| NextDNS capture (Route A) | Lookups on a real iPhone | No app names: DNS does not say which app asked | Kept as fallback; per app only from the App Privacy Report |
| Own DNS server (Worker + D1, Nov 28) | Setup saw 58 lookups in 10 min on the iPhone | — | Default source on iPhone |
| Website | Profile installed from it, trackers shown | — | One-tap Start, recovery key |
| Personal Hotspot | — | A laptop's lookups appeared: hotspot devices use the phone's DNS | Said in app, website, profile text |
| Blocking v1 (TTL 60 s, list cache 30 s) | Blocked on the server | Phone kept old answers and open connections; often needed Airplane Mode | Tracker TTL 10 s, list cache 5 s, tracker names wait for a fresh list |
| Install | Profile installs | A downloaded but not installed profile left Setup "Waiting" | Install page with 6 steps, hint after 30 s |
| Block known trackers (Shield) | Refused Chartbeat on its first lookup | Turned on after a visit: open connections continue | On by default on the website |
| Profile check (probe name) | Detects whether lookups reach this ID | Nov 29: "Not in use" although "Mycelium DNS · ksj3" was selected | See USB diagnosis |
| Recovery key | Website key works in the app | Any well-formed key was accepted (server derives an ID from anything) | App checks the key first: "Nothing found for this key" |

## USB diagnosis (Nov 29)
koiafk ran a USB diagnosis of Luka's iPhone with Claude (AI coding assistant): phone log and packet capture
(pymobiledevice3), the Worker's live log, laptop lookups through the phone's USB tether.
- The installed "Mycelium DNS · ksj3" profile had been downloaded from the team's test server. A profile's name and
  identifier depend only on the ID, so it looked identical to production while lookups went to the test server
  (shown by the server name in the encrypted DNS connection; production got 0). Fix: Setup says "Tap Install
  profile"; the new profile has the same identifier and replaced it (still 1 profile, 8 of 8 test lookups reached
  production).
- Timing measured on the phone: its DNS cache keeps answers 15 s (server sends at most 10 s), and a change applies
  when the kept answer ends: Allow 3.2 s, Undo 11.4 s, so 0-15 s plus at most 5 s on other server instances.
- Open connections survive a block: Safari reused a Chartbeat connection 4.5 min after Undo; it closed after
  2 min 41 s idle. Safari also opened new connections to the old address about 30 s after a block; cause not proven
  (likely Safari's own address memory).

## Needs Luka
- Proposed text (`ui/blocking.tsx`): BLOCK_NOTE / SHIELD_NOTE say that connected apps, Safari too, can keep going for
  several minutes.
- `npx tsc --noEmit` on Windows: `ui/pixel/Home.tsx` imports `./Scene` and `./scene` (3 errors on a case-insensitive
  disk). Done Nov 29 (koiafk, now owns app UI): `ui/pixel/Scene.tsx` renamed `SceneView.tsx`, tsc clean.
- `ui/nextdnsForm.ts` Remove text says the Mycelium ID is deleted; `clearConfig()` keeps it (Reset ID deletes it).

## Ideas, not done
- Server (needs deploy): put the host in the profile name when it is not production, so a test profile can be told apart.

## How to test
- Server: `cd server; npm install; npm test; npm run check`. After a deploy:
  `node tools/server-smoke.mjs https://mycelium-dns.mycelium-server.workers.dev`.
- Capture: `cd mobile; node --import ./src/capture/tests/register.mjs --test "src/capture/tests/*.test.ts"`.
- App: `cd mobile; npx expo start --tunnel`, open in Expo Go.
- From zero (iPhone): no Mycelium profile. Settings > Manage devices > Start monitoring > Download profile > Allow >
  Settings > Profile Downloaded > Install > back: Live opens by itself; Manage devices shows "On".
- Block known trackers: switch on in Manage devices; Safari `static.chartbeat.com` -> "address is invalid"; Home >
  Chartbeat: Blocked, "Confirmed: 1 lookup refused". Allow -> page loads (403 from Chartbeat) within ~15 s; Undo.
- Wrong profile: a second ID's profile selected -> "Not in use" -> Install profile -> iOS uses the new one -> "On".
- Recovery key: key with a character missing -> format error; full website key -> replace dialog -> Use key.
- Windows PowerShell 5.1 and the server: use curl.exe or set TLS 1.2 first.

## Earlier log

# Status — koiafk

## Done
- Shared base: Expo SDK 58 app in mobile/, types.ts, mocks.ts, capture stubs, CLAUDE.md, task and status files.
- Task 1: three design directions (Native, Report, Console) in docs/design/directions.html + README.md. A chosen.
- Task 2, part 1 (design A Native):
  - Routes: `index` (Overview), `company/[name]` (Company detail), `settings`.
  - `src/theme`: tokens for A/B/C (light + dark; C is dark only), one `Theme` type, `ThemeContext`.
  - `src/ui/prefs.tsx`: design, demo mode, NextDNS profile ID + API key, all in expo-secure-store.
  - Settings: demo toggle, profile ID / API key (save, remove), design switcher (B, C marked "Coming next").
- Task 3: live data connected.
  - `src/ui/live.tsx`: `DataProvider` + `useData()` (one fetch shared by all screens and designs).
    Demo = mocks. Live = `fetchContacts(config)` (last 24 h) -> `summarize`. Reloads when demo/config change.
  - States (`DataState` in `src/ui/data.ts`): loading, ready, empty, error, needs-setup.
    Error shows `e.message` + Try again / Open Settings. A failed refresh keeps the old data and shows the message.
  - Pull to refresh on Overview, empty and error screens.
  - Live Overview top line: "Live from NextDNS · last 24 hours · updated … NextDNS receives these lookups."
    Full NextDNS notice at the bottom and on empty/error screens. No app names in live data.
- Task 4: App Privacy Report import (route `report`, `src/ui/ReportScreen.tsx`, `src/ui/report.tsx`).
  - expo-document-picker -> `new File(uri).text()` -> `importPrivacyReport` -> `summarize`. Kept in memory only.
  - Shows how to export on iPhone, then apps that contacted trackers (bundle IDs) and companies with app counts.
    Errors show `e.message`. Demo mode adds "Try sample report" (mockReportContacts, labelled demo).
  - Reached from Overview ("Per app") and Settings. Styled for A, B (serif sentence) and C (mono summary).
  - B and C are now selectable in the design switcher.
- Task 2, part 2: real B (Report) and C (Console) layouts for Overview and Company, as in directions.html.
  - `src/ui/report/` (serif hero sentence, figures, category bars, company lines) and `src/ui/console/`
    (tiles, category segments + legend, companies log, last 30 lookups log, domain log with ok/blocked).
  - Routes pick the layout by design. Loading/empty/error/needs-setup use the shared `NotReady` (mono in C);
    live data shows `LiveHeader` (incl. failed refresh) in all three. Pull to refresh in all three.
  - Report screen: readable names for ~45 well-known bundle IDs (`src/ui/apps.ts`), ID underneath, else the ID.
  - Renamed `src/ui/report.tsx` -> `src/ui/privacyReport.tsx` (clash with the `report/` folder).

- Task 6: Live screen + guided setup (Luka's files untouched).
  - Route `live` (`src/ui/LiveScreen.tsx`, hook `src/ui/liveFeed.ts`). Start/Stop. Every 5 s
    `fetchContacts(config, since)` with since = newest seen minus 30 s (late NextDNS entries); duplicates dropped
    by timestamp+domain+status; nothing older than Start. New rows on top (max 200 kept), trackers get a category
    color bar, company and category. Counts since Start: lookups, trackers, companies.
    Back from another app (AppState active): checks at once, so missed lookups arrive together (max 10k, Luka's limit).
    Errors: shows message, retries after 10/20/40/60 s, back to 5 s after a success. Leaving the screen stops it.
    Demo mode: plays mock lookups with the current time, demo label shown.
  - Route `setup` (`src/ui/SetupScreen.tsx`): 1 account at my.nextdns.io, 2 apple.nextdns.io (Android: Private DNS
    hostname), 3 API key from my.nextdns.io/account, 4 paste ID + key -> Save and test (fetches last 10 min;
    saves only if NextDNS accepts; turns demo off). Links open in Safari via `Linking`.
  - Entry points: "Live" on all three Overviews, "Guided setup" in Settings, "Set up NextDNS" on Connect NextDNS.

- Role swap (Nov 28): koiafk now owns capture (mobile/src/capture, server/, tools/, app/, engine/,
  mobile/src/ui/SetupScreen.tsx); Luka owns the UI. Updated CLAUDE.md, both TASKS files, README "Who built what".
  Android/Samsung check moved from Luka to koiafk.

- Task 3 (code done, not deployed): own DNS capturer, NextDNS kept as fallback.
  - `server/`: Cloudflare Worker + D1 (free plan). DoH GET/POST at `/dns-query/<id>` -> cloudflare-dns.com.
    Stores only (id, second, domain), D1 table WITHOUT ROWID with PK (id, ts, domain) = 1 row written per new
    lookup; same name in the same second (A/AAAA/HTTPS) is one row. Store runs after answering, errors ignored;
    undecodable queries are still forwarded. Hourly cron deletes > 24 h. Observability off, no IPs read.
    `POST /new` -> {secret, id}, id = base32(SHA-256(secret))[:24]. `/logs` needs `Bearer <secret>`, since ISO or
    -24h/-10m, max 1000 per page, cursor, newest first. `/profile/<id>`: .mobileconfig (dnsSettings, id only).
    Checked against Apple's schema (manual install allowed, deprecated in iOS 27 but works) and Cloudflare limits.
  - App: `capture/server.ts`. `fetchContacts` unchanged; a config whose profileId is a 24-char Mycelium id reads
    our server (apiKey = secret), else NextDNS. New exports: `captureSource`, `sourceName`, `captureNotice`.
    `MYCELIUM_SERVER` is empty until deploy (setup then says "not set up in this version, use NextDNS").
  - SetupScreen: choose Mycelium server (default on iPhone) or NextDNS (default on Android: Private DNS needs DoT,
    Workers can't do it). Create ID only if none saved (kept in own secure-store keys, survives switching to
    NextDNS); Reset asks first. Open profile in Safari, Save and test. Notice says our server and Cloudflare see
    every domain.
  - README "Where your data goes" rewritten. server/README.md has test and deploy steps.

  - Deployed (Nov 28): https://mycelium-dns.mycelium-server.workers.dev, D1 `mycelium-dns` (EEUR), cron 17 * * * *.
    `MYCELIUM_SERVER` set. Laptop test passed: /new; real GET example.com (2 answers) and POST google.com
    (1 answer); both in /logs (since -5m and ISO), id matches; /logs without secret 401; profile downloads as
    application/x-apple-aspen-config, valid plist, dnsSettings HTTPS with the right URL, no secret inside.

  - Built by koiafk: Mycelium DNS capturer replacing the NextDNS setup on iPhone (Worker + D1 server, deployment,
    iPhone DNS profile, reading it in the app, new guided setup screen).
  - Passed on a real iPhone (Luka's, tested together with Luka), Sat 28 Nov: setup test saw 58 lookups in the last
    10 minutes; Overview showed 8 tracker lookups of 162 and 3 companies.

- Task 1: distribution research in docs/distribution.md. koiafk picked option A (website).
- Task 4 (built and tested locally, NOT deployed): website in `server/public/`, served by the Worker as static
  assets (free, not counted). Design A (light + dark).
  - Before install: our server and Cloudflare see every domain looked up; how to remove the profile.
  - Create ID (`POST /new`, never replaces a saved secret), Download profile (`/profile/<id>`, id only),
    dashboard: "X of Y lookups went to trackers", companies (tap for domains), latest 30 lookups, live every
    10 s (incremental, paused in background, backoff on errors). Copy secret / Restore with secret / Forget.
  - App Privacy Report import: parsed in the browser, never uploaded; apps that contacted trackers + companies.
  - Profile name now "Mycelium DNS · <first 4 of id>" (app and website profiles can be told apart).
    `/dns-query` unchanged.
  - Tests: parity of `public/lib.js` with the app's capture code (matching on every list entry, report summary,
    id derivation), trackers.json sync. Headless Edge at iPhone size against `wrangler dev`: intro text, create,
    create-again keeps secret, empty state, 6 real DNS queries answered, live refresh showed "4 of 6 lookups went
    to trackers", Google 2 / Meta 2; secret never in a URL; report import: bad file error, fixture
    "2 of 2 apps", only request GET /trackers.json; no console errors.

  - Refresh is incremental: full day only on first load; then `since` = newest lookup's second (deduped), or
    page-open minus 5 s while there are none. Query uses the primary key range; on Cloudflare D1: refresh
    rows_read=2 (1 new row), empty id rows_read=1, full day = rows returned. One open page ~ 8.6k reads/day of 5M.
  - Deployed Nov 28 (version 6e9812f7; previous d3582579 for rollback). After deploy: GET/POST DNS answered,
    lookups in /logs, website + assets 200, profile name "Mycelium DNS · xxxx".

  - Built by koiafk: the Mycelium website (create ID, install the profile, live trackers, App Privacy Report
    import in the browser).
  - Passed on a real iPhone (Luka's, tested together with Luka), Sat 28 Nov: profile installed from the website;
    dashboard showed 8 of 138 lookups went to trackers, 4 companies. The website's report import was not tested
    on the iPhone (only in headless Edge with the fake fixture).

- Found Sat 28 Nov: devices on the iPhone's Personal Hotspot are captured too (a laptop's YouTube and Hack The Box
  lookups showed up). Today's iPhone test counts (app: 8 of 162, 3 companies; website: 8 of 138, 4 companies)
  may include the laptop's lookups. Now said plainly in README, website (before install and on the dashboard),
  setup screen (`captureNotice('mycelium')`) and the profile's description.
  Deployed (version b254f2ba; previous 6e9812f7 for rollback): DNS GET/POST answered, in /logs, website and
  profile show the hotspot text.
- Hotspot test (Sat 28 Nov): with the laptop's DNS set to 1.1.1.1 on the hotspot, its lookups (archive.org,
  Pinterest) did not appear. After undoing it, laptop lookups came back. So a hotspot device is captured only
  when it uses the iPhone's DNS.

- Task 5 (code done, not tested on a device): minimal setup + multiple devices.
  - `capture/devices.ts`: `listDevices`, `ensureThisDevice`, `resetThisDevice`, `addDevice(name)`, `renameDevice`,
    `removeDevice`, `deviceConfig(id)` -> CaptureConfig for fetchContacts, `deviceForConfig`, `shareDeviceProfile`
    (share sheet, profile link only), `onDevicesChanged`. This phone keeps the task 3 secure-store keys; other
    devices: list in `myceliumDevices`, secret per device in `myceliumSecret.<id>`. Max 10.
  - SetupScreen: one "Start monitoring" (creates ID if none, never replaces one; opens the profile; shows only
    Allow / Profile Downloaded > Install / come back). Checks every 5 s and on return to the app; first new lookup
    -> saves config, demo off, opens Live. DNS picker hint only after 30 s with nothing while the app is open.
    NextDNS under "Use NextDNS instead" (default on Android). "Other devices": own profile = own list, hotspot
    devices without one are mixed in. Add (name) -> share sheet; Share link / View (switches the app to that
    device) / Remove. iPhone/iPad steps; Mac steps from Apple's Mac Help (General > Device Management), untested.
  - Server: profile description says "this device". Deployed (version 131e5a37; previous b254f2ba for rollback):
    DNS GET/POST answered, in /logs, website 200, profile has the new text.
  - Tests: 5 devices tests (in-memory secure store + share stubs via register.mjs, real Worker code): created once,
    add/rename/remove, share text has the link and not the secret, lookups stay separate per device, max 10.

- Run without a laptop (code done, not published): `expo-updates` ~58.0.23 installed (`npx expo install`).
  app.json: name "Mycelium", slug "mycelium", `runtimeVersion: "exposdk:58.0.0"`. Expo's docs only say "run
  eas update and then browse to the update in Expo Go"; the runtime value comes from community reports, so it is
  unconfirmed until Luka opens the update. No updates.url / projectId yet (Luka's `eas init` adds them).
  `npx expo start` still works (checked) and stays the fallback.
- Setup screen cleanup: Soft cards and buttons (Luka's `ui/soft` parts, not edited), 16 pt margins, spacing
  8/16/24/32. "This phone" card first: one primary button (Start monitoring / Open Live / View this phone when
  another device is shown), three numbered steps + "Waiting for lookups" while waiting, "Install profile again"
  and Reset as small links. Other devices lists only added devices (tap one: View / Share link / Remove).
  "This phone" is the only name. Route `/setup` unchanged.

- Task 6 (code done, tested locally, NOT deployed): tracker blocking.
  - App (`capture/index.ts`): `canBlock(source)`, `fetchBlocked(config)`, `blockDomain(config, domain)`,
    `unblockDomain(config, domain)`. Mycelium server and NextDNS (`/denylist`: GET, POST `{id, active}`, DELETE;
    re-adding an existing or inactive entry is fine). Demo config throws "Demo data: nothing can be blocked."
    Errors are plain and never contain the key/secret (tested).
  - Server: table `blocks` (id, domain), `GET/POST /blocks`, `DELETE /blocks/<domain>`, secret only, max 500.
    Blocked domain + subdomains: A 0.0.0.0, AAAA ::, HTTPS/other types no records, TTL 60 s.
    Block check runs in parallel with the upstream fetch, list cached 30 s per isolate, waits max 250 ms; D1 down or
    slow -> normal answer. Own host (and parents like workers.dev) never blocked, adding it is refused.
  - `lookups.blocked` column (migration `server/migrations/0001_blocking.sql`); `/logs` entries get
    `status: 'default' | 'blocked'`. Older apps already read `status`, the website ignores it.
  - Apply time (Mycelium): at once in the isolate that took the change, elsewhere within 30 s, plus the phone's
    DNS cache (earlier real answer until its TTL; open connections keep working). Unblock: 30 s + up to 60 s.
    NextDNS: its own propagation (not documented) + the same phone cache.
  - D1 reads: one list read per id per isolate per 30 s (rows = list size), e.g. 20 domains ~ 60k/day of 5M.
  - Tests: server 13 (A/AAAA/HTTPS answers, subdomains, secret, own domain, D1 down and hanging, 1 read per
    window, migration from the old schema, blocked-in-same-second), capture 31, UI 6, probe 6, tsc, expo export ios.
    Local `wrangler dev` on an old-schema D1 + migration, real upstream: google-analytics.com blocked for A/AAAA/HTTPS
    (~8 ms), example.com answered, unblock restored the real answer, /logs status blocked.
  - Not covered: CNAME to a blocked domain; the website shows no blocking.
  - Deployed (Nov 28): migration `0001_blocking.sql` applied, then version 45c0bfce-e1d5-4929-8bd5-99dea12b41e9
    (previous 131e5a37-dadc-43e8-bd5e-74b9af51e3fa for rollback:
    `cd server; npx wrangler rollback 131e5a37-dadc-43e8-bd5e-74b9af51e3fa`).
- Published app (EAS Update) opens in Expo Go on the iPhone without the laptop. Home loaded data after the deploy.

- Review pass (Sat 28 Nov, tested locally, deployed):
  - Server: upstream down/5xx/hanging -> one retry, 5 s cap, then DNS SERVFAIL (was HTTP 502 or an endless wait);
    request bodies capped while reading (DoH 64 KB, /blocks 4 KB); padded GET accepted; a stuck block-list read is
    replaced after 10 s (was: blocking off for that ID for the isolate's life); a block/unblock during a read is not
    overwritten by that read. Profile description names the blocked flag and "deletes after 24 hours".
  - App: `resetThisDevice` / `removeDevice` empty the device's block list on the server first (best effort, now
    return `false` if that failed; callers that ignore the result still work). Setup alerts say so; "Overview" button
    is "Home"; VoiceOver labels on inputs; empty device name shows the error.
  - Website: small "blocked" tag + count, VoiceOver fixes (alerts, labels, real "Choose file" button), focus ring.
  - Docs: README top section for judges (try it, how it works, honest limits); docs/DEMO.md; server/README costs.
  - `tools/server-smoke.mjs`: one-command check after a deploy.
  - Tests: server 20, mobile 38 (+ checks in existing tests). Local `wrangler dev` (real workerd): DNS GET/POST
    A/AAAA/HTTPS, 40 concurrent lookups on a cold block list, SERVFAIL on hanging/refused upstream, D1 without
    tables, cron purge.
  - Deployed Sat 28 Nov 15:30: version 8b8f72cf-54f8-4952-acbd-9e9fa32e6d45, no database change (no migration).
    Rollback: `cd server; npx wrangler rollback 45c0bfce-e1d5-4929-8bd5-99dea12b41e9`.
    Live smoke test (`tools/server-smoke.mjs` against the deployed server): 16/16 passed.
    Blocking not tested on the iPhone yet.

- Faster blocking + clearer install (Sat 28 Nov, tested locally, server deployed). iPhone today: blocking worked
  only after toggling Airplane Mode; a downloaded but not installed profile left Setup on "Waiting".
  - Server, tracker names (`public/trackers.json` = the app's list, same suffix matching, `src/trackers.ts`):
    answer read whole, every record TTL in answer/authority/additional capped at 10 s (`capTtls` in dns.ts; OPT
    untouched; names skipped, so compression stays valid), `cache-control: max-age` = lowest TTL. Unparsable ->
    upstream bytes unchanged. Body error, > 65,535 bytes or not done in 5 s -> SERVFAIL. Other names streamed as before.
  - `BLOCK_TTL` 60 -> 10. Block list cached 5 s (was 30). Failed or slow (> 250 ms) read -> last good list
    (was: treated as empty). A change through this isolate also updates that copy; other isolates after their next read.
  - `GET /install/<id>`: install page (light + dark, inline CSS, no scripts/external assets, CSP, `no-store`,
    id only): Download profile (`/profile/<id>`, unchanged) + 6 steps incl. "Not Signed" in red is expected,
    8-minute limit, other DNS profile, Mac (untested), who sees the lookups.
  - App: `myceliumInstallUrl`, `INSTALL_STEPS` (capture/server.ts, test keeps them equal to the page's).
    Setup opens the install page (Start monitoring, Install profile again, Open install page again); Share link
    sends it. Setup shows the 6 steps; 30 s hint: VPN & Device Management > downloaded profile > Install, name
    selected under DNS, then the other-profile advice, then the 8-minute note. Other devices: only iPhone, iPad,
    Mac (not Windows/Linux); Personal Hotspot off keeps other devices out.
  - README: Block button line, blocking timing (not instant, ~15 s, open connections continue). server/README.
  - Tests: server 29 (+9: capTtls A/AAAA/CNAME chain/HTTPS/SOA/OPT, every truncated prefix, GET/POST through the
    Worker, streaming kept for other names, body error/too big/hang, list parity, stale list on fail/hang, change
    from another isolate, local change while reads fail, install page), app 44. Smoke 21 checks (+5: tracker TTLs,
    blocked TTL, block/unblock apply time, install page, bad id): all passed on local `wrangler dev` (real upstream).
  - Upstream TTLs today (cloudflare-dns.com, A): google-analytics 251, app-measurement 231, googletagmanager 238,
    mixpanel 72, braze 16-256, graph.facebook.com 7 (CNAME 3547), googleads.g.doubleclick.net 10.
  - Cost estimate: tracker requests ~5% of lookups (today's tests: 8 of 162, 8 of 138); with TTL 10 s instead of
    ~60-250 s, likely 2-5x on that part -> +5-20% requests and rows written per phone (worst case much higher
    while an app opens new connections non-stop). Free plan ~10-19 phones instead of 12-20. D1 reads: list check
    up to 6x (per id, per isolate, per 5 s with lookups): 20 blocked domains, busy all day = ~346k rows/day per
    isolate (was ~58k) of 5M.
  - Deployed Sat 28 Nov: version 55341ee3-8177-4424-a585-89cd65ae4b88, no database change.
    Rollback: `cd server; npx wrangler rollback 8b8f72cf-54f8-4952-acbd-9e9fa32e6d45`.
    Live smoke test: 21/21 passed (tracker TTLs 10, block and unblock seen after 0.1 s, install page, bad id 404).
    example.com still answered with its upstream TTL (69 s). Not yet tested on the iPhone.

- Website blocking (Sat 28 Nov, task 1, not deployed). Luka's iPhone: blocking works, sometimes only after mobile
  data off/on (open connections, saved answers).
  - `server/public`: tap a company -> its domains with Block (confirm sheet, `<dialog>`) / green Blocked + Undo;
    "blocked with x.com" when a parent covers it (Undo removes that entry). "Blocked" pill on blocked lookups.
    Blocking card: "N tracker domains not blocked" + Needs blocking / Blocked pill, Block all trackers, Unblock all.
  - Block all: fresh list first, tracker domains of the last 24 h not blocked yet, most lookups first, cut to the
    room left of 500 (confirm says how many stay unblocked); 4 calls at a time; stops on 409 full / 401; result
    line "Blocked X of N. K failed: <reason>. M not sent." Unblock all: whole list, confirm with count.
  - Forget on this browser: removes every block list entry first; on any failure it keeps the ID, says how many
    are left and that the profile keeps blocking, and offers "Forget anyway" (second confirm).
  - Texts: about 30 s + "turn mobile data or Airplane Mode off and on"; privacy texts (site, /install page,
    profile description) mention the block list. `lib.js`: coveredBy, trackerDomains, blockAllPlan, blocksApi,
    runBatch, batchSummary. Secret only in the Authorization header.
  - Tests: server 34 (+5: 24 h tracker domains, 500 limit + list full stop, partial failures, unblock all/forget,
    error codes; secret never in URL/body), app 46 (+1 parity: website blocked status = app's blockingView on the
    Mycelium server). tsc (Windows: only the known pixel Scene/scene error), expo export ios OK.
  - Local preview (wrangler dev, headless Edge, fake lookups in the local D1): block one, Block all (7), Forget
    emptied all 9 entries and showed the intro.

- README "Who built what" rewritten from `git log` (Sat 28 Nov): before/after the role swap (both on Nov 28),
  specific work per person; website blocking marked as not tested on an iPhone, Android/Samsung check as not done.

- Website: QR code to results in fewest taps (Sat 28 Nov, not deployed). Only server/, tools/, README.
  - Start screen: headline, 3 privacy points (server + Cloudflare see every domain; deleted after 24 h; remove the
    profile any time), full text under Details, one Start button (bottom at 559 px of 844). Start = POST /new, then
    the profile download in the same tap (location.assign; WebKit keeps a tap's permission across a fetch for 10 s).
    Download profile stays as the fallback on the install screen.
  - Install screen: the same 6 steps as /install/<id> (test), checks /logs?limit=1 every 5 s and on return
    (visibilitychange, pageshow), opens the results on the first lookup. Status says "Waiting for the first lookup"
    until then, never "installed". "Show my lookups" replaced by a small Skip.
  - Results: tracker lookups (big number, "N blocked" pill, hourly chart), Block all trackers + "Something broke?
    Unblock all", company cards (count, first/last time, 4 domains + "N more", Block/Undo). Folded: Latest
    lookups, App Privacy Report, Privacy and settings (recovery key copy, Add to Home Screen tip, Forget unchanged,
    how to remove the profile). One status indicator top right (live / waiting / error).
  - Add to Home Screen: manifest.webmanifest (standalone, start_url /), own icon (tools/make-icons.mjs ->
    icon.svg, icon-180/192/512.png). iOS Home Screen apps have their own storage (WebKit bug 181849, not fixed):
    the Home Screen app opens on Start with "Have a recovery key?" open + Paste button. Key never in a URL.
  - Design: Soft colours from mobile/src/theme/soft.ts, violet accent, light + dark, rem sizes on
    -apple-system-body (Dynamic Type). CSP unchanged, no inline code.
  - "secret" is "recovery key" on the page; localStorage keys unchanged, so saved IDs keep working.
  - Tests: server 34 -> 43 (first-lookup check via the Worker, key only in the header, company cards, hourly chart,
    pasted key; site: CSP, no inline code/outside assets, install steps = INSTALL_STEPS, every id exists, key never
    in a URL, manifest + icon sizes). App 34/34 (website parity). tsc OK.
  - Headless Edge at 390x844 on local wrangler dev (iPhone UA, fake day of 1,160 lookups): one tap -> download of
    /profile/<id>, results opened 3.3 s after the first lookup, folds closed, no horizontal scroll (also at 150 %
    text), pasted key in a separate-storage Home Screen copy opens the same results, no console or CSP errors.
    Not tested in iOS Safari: the download after the fetch, Home Screen install, Dynamic Type.

- Website + server reliability (Nov 28, not deployed):
  - Every website request goes through `requestJson` (lib.js): 8 s limit incl. the body, abort signal passed on.
    Block / Undo / Unblock / Forget always release their buttons. A timed-out single change says "Not sure it was
    applied" and re-reads the block list. Batches stop after 3 timeouts/network errors in a row and report
    done / failed / not sent. Polling resumes after a timeout; return to the page checks at once. Only the newest
    block list read counts.
  - Server: a tracker name with no cached block list waits up to 1500 ms for D1 (other names 250 ms), so a slow
    read no longer lets a blocked tracker through.
  - Blocked domains show "Waiting for next lookup", then "Confirmed: N lookups refused" (refused lookups in the logs
    after the last allowed one). Company cards: status pill removed.
  - Tracker list (engine, app, website): app-analytics-services.com = Google, analytics (187 entries).
- Website: which app uses which tracker (Nov 28, not deployed), from Apple's App Privacy Report only.
  - "Apps" fold: each app (friendly name from the same 44 bundle IDs as mobile/src/ui/apps.ts, tested; else the ID),
    its tracker companies and domains, counts, dates; Block / Undo + proof line on the results page.
  - Company cards and latest lookups: "Apps in your report: …" (all matching apps). Labelled "From Apple's App
    Privacy Report, <dates>… not which app made a live lookup."
  - localStorage `mycelium.report`: only [app, domain, count, first, last]. Remove report data; Forget clears it.
    Never uploaded (test: the page's only requests are /trackers.json and /new besides logs/blocks). Privacy text updated.
  - Tests: server 58/58, app 34/34. Headless Edge on local wrangler dev: Apps view, app lines, proof, Remove, no
    console errors, no horizontal scroll at 390 px. Not tested in iOS Safari.

- android-clean redesign, Step 1 "Network" (Nov 28, CI build only, not run on a phone yet):
  - Dark-only Soft violet theme (Theme.kt), Reduce Motion = Android "Remove animations".
  - Hero card: tracker lookups (24 h) + hourly sparkline (engine `timeline`), lookups / companies / blocked, Start/Stop.
  - Live map (NetworkMap.kt, one Canvas): This phone in the centre, top 8 apps (real icons) on the inner ring,
    top 10 tracker companies outside, placed near the apps that contact them. Glowing threads, width = lookups.
    Blocked (company rule, everywhere or for that app) = red, cut in the middle. Guessed/unknown apps = dashed ring.
    Every live engine dns/tripwire event sends a pulse phone -> app -> company (blocked: stops red at the cut).
    Threads grow in on first load; tap dims everything not connected.
  - Tap app / company / phone -> bottom sheet with details. Company: Block/Unblock everywhere. App: per company
    Block everywhere, and "Block in this app" only when >= 90 % of its lookups are uid-attributed.
  - "Needs blocking" list (top 6 unblocked companies, Block). Usage access card when missing.
  - Live data only (sim=0, last 24 h). Help (Private DNS etc.) and Block all / Unblock all return in Step 2 Settings.

- Shield, "Block known trackers" (Nov 28, server + website, NOT deployed): per-ID switch that refuses every domain
  on `server/public/trackers.json` (and subdomains) from its first lookup, so no mobile-data toggle is needed.
  Reserved rows `~shield` / `~allow:<domain>` in `blocks`: no migration, no extra D1 read per lookup, hidden from
  `/blocks` and its 500 limit (published app safe). New routes `/shield`, `/shield/allow`. Allow exceptions override
  Shield only, own host never refused, refused lookups logged as blocked. Website: switch on Start (on by default,
  saved before the profile download), "Shield on, N lookups refused", master switch + Undo, Allow / Undo per domain
  (cards and Apps view), Forget clears Shield first. Tests: server 69/69 (11 new), app capture 34/34.

- One iPhone product, CP1 (Nov 28, app + website code, NOT deployed, not tested on an iPhone yet):
  - App accepts the website's recovery key (Setup > "Already use the Mycelium website? Use its recovery key"):
    `adoptRecoveryKey` in capture/devices.ts. The server gives the ID for the key (GET /logs), so no crypto package.
    Key only in secure-store (`myceliumSecret`, flag `myceliumFromWebsite`). Same ID, profile, Shield and block list
    as the website, no install page. Replacing an own ID first clears its Shield + block list (asks first).
  - Which DNS profile iOS uses: `checkMyceliumProfile` (capture/server.ts) looks up a random `p-<x>.<server host>`
    and checks whether it reached this ID's log: active / inactive / unknown. Setup shows "On" / "Not in use" with
    the exact fix (choose Mycelium DNS · xxxx under DNS) on open and on return from Settings. Start monitoring
    with a saved ID whose profile already works goes straight to Live. Probe names are hidden in app + website.
  - Shield API for the app: fetchShield, setShield, clearShield, allowDomain, unallowDomain, canShield.
  - Reset: own ID also turns Shield off; website key = "Remove key" (only this phone, the website keeps its lists).
  - Local wrangler dev timing (api.mixpanel.com): Shield on / Allow / Undo / Block / Unblock all apply to the very
    next lookup (6-116 ms), TTL 10 + max-age=10. Production adds at most 5 s (per-isolate cache). Longer delays on the
    iPhone = no new lookup (open connection), not the server.
  - Tests: server 70/70, app 52/52 (Shield via the real Worker, key -> ID, profile check active/other/none/offline,
    adopt + reset keep the website's lists). tsc: only the known Windows Scene/scene error. expo export ios OK.

- CP2 (Nov 28, Luka approved, app only, not tested on an iPhone yet): the app shows Block known trackers.
  - ui/blockingView.ts: statuses shield (Blocked + Allow), allowed (Allowed + Undo), yours (Blocked + Undo on the
    list entry, also a parent like facebook.com), needs; `refused` + `proofText`: "Waiting for next lookup" /
    "Confirmed: N lookups refused" (website rule, parity test). Shield-refused trackers no longer show "Needs blocking".
  - ui/blocking.tsx: reads Shield with the block list, again on every data reload (website changes show), only the
    newest read counts, re-read after every change; quiet reloads for 2 min after a change so the proof appears.
    BLOCK_NOTE / SHIELD_NOTE: already open connections can continue; Airplane Mode on and off closes them.
  - Soft Company + Pixel CompanyCard: new statuses and proof line. Soft Home: "Block known trackers is on · N refused".
  - Setup (This phone, monitoring): "Block known trackers" switch, "Same setting as on the website" with the key.
  - Tests: app 55/55 (Shield statuses, parent Undo, proof rule, website parity with Shield), server 70/70.
    tsc: only the known Windows Scene/scene error. expo export ios OK.

- Deployed Nov 29: version 2b81b88b-8462-4644-a11b-793bde41b85b (website hides the app's profile checks).
  Rollback: `cd server; npx wrangler rollback 1b0d1536-ab2d-47d1-81f3-1b0aa6873a11`.
  server-smoke: all checks passed (block 0.2 s, unblock 0.0 s, TTL 10). Production Shield on / Allow / Undo / off:
  the next lookup is right. Block/unblock across isolates: 12 changes, worst 1.1 s until every lookup agrees
  (code limit 5 s, CACHE_MS). Longer delays on the iPhone = no new lookup (open connection), not the server.

- iPhone test over USB (Nov 29, Luka's iPhone, iOS 26.6.1, Expo Go 58.0.5, `npx expo start --tunnel`). Evidence: phone
  syslog + pcap (pymobiledevice3), `wrangler tail`, laptop lookups through the phone's USB tether. App only, no deploy.
  - Fixed: "Not in use" although "Mycelium DNS · ksj3" was selected. The installed profile came from Luka's test
    Worker (decrypted QUIC Initial: SNI mycelium-dns-test…workers.dev); same ID = same name and identifier, only
    ServerURL differs, so production got 0 lookups. The old fix text ("choose ksj3 under DNS") was impossible.
    SetupScreen: one instruction, Install profile (same identifier, iOS replaced it: still 1 profile; 8/8 test lookups
    then reached production).
  - Fixed: any well-formed 43-char key was accepted (server derives an ID from anything, 200 + empty), so a wrong key
    silently replaced this phone's ID. `inspectRecoveryKey` + `keyHasData` (lookup in 24 h, Shield, Allow or block
    list); Setup asks "Nothing found for this key" (Cancel / Use anyway) first. Tests: capture 40/40 (new checks).
  - Works on the phone: from zero (no profile, no ID) Start monitoring > install page > install > Live opened by itself;
    "On"; Block known trackers refused static.chartbeat.com on its first lookup ("Confirmed: 1 lookup refused",
    Safari "address is invalid"); Allow / Undo; manual Block (static.hotjar.com, Safari "address is invalid");
    short key -> format error; website key -> replace dialog -> "Not in use" -> Install profile -> iOS made the new
    DNS profile active by itself -> Live opened by itself, "On".
  - Measured: the phone's DNS cache keeps answers 15 s (server sends <= 10). A change applies when the cached answer
    ends: Allow 3.2 s, Undo 11.4 s (so 0-15 s, + max 5 s other isolates). Open connections survive: Safari reused
    its Chartbeat connection 4.5 min after Undo; it closed after 2 min 41 s idle. Safari also opened NEW connections
    to the old IP after the block (Chartbeat 31 s after the phone answered 0.0.0.0, ~3 KB; Hotjar 30 s after,
    aborted in 1 s). Cause not proven (likely Safari's own address memory).
  - Proposed to Luka (not applied): BLOCK_NOTE / SHIELD_NOTE say apps (Safari too) can keep going for several minutes.
  - Server idea (needs deploy, not done): put the host in the profile name when it is not production.

## In progress
- Not verified yet: the new website on an iPhone (Start downloads the profile in one tap? results open alone?
  Add to Home Screen + paste key), not deployed. Faster blocking and the install page on the iPhone (server deployed, app not republished);
  Add a device on a second Apple device or a Mac.
- Next: 1) iPhone: Block and Undo without Airplane Mode, time them (target < 30 s). 2) Luka republishes
  (SetupScreen changed). 3) Setup > Start monitoring -> install page -> Live. 4) Rehearse docs/DEMO.md.
  5) Submit by Sun Nov 29 15:00 Tbilisi.

## Luka: publish for Expo Go (your own Expo account; never paste tokens in chat)
1. `git pull --rebase --autostash`, `cd mobile`, `npm install`.
2. `npx eas-cli@latest login`
3. `npx eas-cli@latest init` (creates the project "mycelium" under your account, adds `extra.eas.projectId`).
4. `npx eas-cli@latest update:configure` (adds `updates.url`). Check app.json still says
   `"runtimeVersion": "exposdk:58.0.0"`; if it changed it, set it back.
5. `npx eas-cli@latest update --branch main --platform ios --environment production --message "Mycelium"`
6. expo.dev > your project > Updates > open the update > scan its QR code with the iPhone camera -> Expo Go.
   If Expo Go refuses, send the exact error text.
7. Commit app.json, and eas.json too if one was created. Later versions: repeat step 5.
- Saved setup: Expo Go keeps secure-store data per project, so the published app most likely starts empty
  (no saved ID, design or demo choice). Renaming the slug from "mobile" to "mycelium" may also reset the saved
  setup in `npx expo start`. Not tested yet. If it starts empty: Settings > General > VPN & Device Management,
  remove the old "Mycelium DNS · xxxx", then Setup > Start monitoring.

## Blocked / needs Luka
- CP2 changed Luka's ui/blockingView.ts, ui/blocking.tsx, ui/soft/Company.tsx, ui/soft/Home.tsx,
  ui/pixel/CompanyCard.tsx (approved). Pixel Home shows no Shield line yet (Luka, if wanted).
- `npx tsc --noEmit` fails on Windows (3 errors, TS1149/TS2305 in `ui/pixel/Home.tsx`): it imports `./Scene` and
  `./scene`; on a case-insensitive disk `./Scene` resolves to `scene.ts`. Works on Ubuntu; expo export is fine.
  Suggest renaming `ui/pixel/Scene.tsx` (e.g. `SceneView.tsx`).
- `ui/nextdnsForm.ts` line 35 (Remove, Mycelium config): the text says "The Mycelium server ID and secret are deleted
  from this phone", but `clearConfig()` only removes the shown config; the ID and secret stay in Setup (Reset ID
  deletes them). Suggested text: "This phone stops showing these lookups here. The ID stays in Setup (Reset ID there
  deletes it). The DNS profile stays installed until you remove it in iPhone Settings."
- Blocking is ready to wire in `blockApiFor` (ui/blocking.tsx); the server is deployed:
  `import { blockDomain, canBlock, fetchBlocked, unblockDomain } from '../capture'`;
  `if (canBlock(src) && config) return { api: { fetchBlocked: () => fetchBlocked(config), block: (d) => blockDomain(config, d), unblock: (d) => unblockDomain(config, d) }, reason: '' }`.
  Show `e.message` on errors. A domain covers its subdomains, so match blocked lookups by suffix
  (or use `Contact.status === 'blocked'`, now set by both sources). Suggested text after Block: "Blocked for new
  lookups within a minute. Apps that already connected may keep working until they reconnect."
  Note: blocking a domain the app itself needs (e.g. the NextDNS API) is possible; only our server's own domain is protected.
- Done by Luka: source-aware texts (`captureNotice`), Settings no longer reuses the Mycelium secret for NextDNS.
- Device tabs (task 5), using `../capture/devices`:
  `const list = await listDevices()` (this phone first, `self: true`), `deviceConfig(id)` -> pass to
  `fetchContacts`, `onDevicesChanged(cb)` returns an unsubscribe. Until then, "View" in setup switches the
  saved config to a device.
- Overview / Live / Settings should say which device is shown when it isn't this phone, e.g. "MacBook" from
  `deviceForConfig(config)`. Right now after "View" the app shows that device's lookups without saying so.
- Live: setup opens `/live` when the first lookups arrive; it would be nicer if Live started on its own then
  (e.g. a `start=1` param). Setup screen title in `_layout.tsx`: maybe "Start monitoring".
## How to test
- Shield (after "deploy"; or locally with `npx wrangler dev`): new Safari tab > Start with Block known trackers on
  > install profile > open a news site: tracker domains show "Blocked" + "Confirmed: N lookups refused", no mobile
  data toggle. Allow on one > Allowed + Undo. Switch off > "Needs blocking" + Block buttons, Undo turns it on.
  Forget > Shield and list removed, intro shown. Old app: its block list and Unblock all still work.
- Setup screen (iPhone, `npx expo start`): no ID yet -> one Start monitoring button. After tapping: 3 numbered
  steps and "Waiting for lookups"; Live opens when lookups arrive. Then Setup shows "On" + Open Live, with
  Install profile again / Reset as links. Add a device, tap it > View -> Setup shows "View this phone"; tap it ->
  back to this phone's lookups. Light + dark mode.
- Server: `cd server; npm install; npm test; npm run check` (node:sqlite as D1; includes 10,000 rows paged).
- Capture: `cd mobile; node --import ./src/capture/tests/register.mjs --test "src/capture/tests/*.test.ts"`
  (26 tests: app client against the real Worker code with 10,000 rows, website parity, devices).
- Local server: see server/README.md (`wrangler dev`, local D1).
- After a deploy: `node tools/server-smoke.mjs https://mycelium-dns.mycelium-server.workers.dev` (throwaway IDs,
  public domains, ~60 requests; DNS GET/POST, blocking, unblock, logs, profile, website). Also works against
  `http://127.0.0.1:8787`.
- iPhone (Mycelium server): Settings > Guided setup > Mycelium server > Create ID > Open profile in Safari > Allow,
  Settings > Profile Downloaded > Install (if NextDNS is installed too, pick Mycelium DNS under General > VPN &
  Device Management > DNS). Open Safari, back to the app > Save and test -> "Connected… saw N lookups". Then Live.
  Create ID again does nothing while one is saved; Reset asks first.
- Website: open https://mycelium-dns.mycelium-server.workers.dev in Safari > I understand, create my ID >
  Download profile > Allow > Settings > Profile Downloaded > Install > back > Show my lookups. Open a few sites:
  counts grow within 10 s. Choose file with an App Privacy Report: apps + companies, nothing uploaded.
  Same iPhone as the app: both profiles show in Settings > General > VPN & Device Management > DNS as
  "Mycelium DNS · xxxx"; only the chosen one is active. Pick the app's one again (its 4 letters are the start of
  the ID in the app's Guided setup) to switch back; removing the website's profile also switches back.
- Website blocking: dash > Blocking > Block all trackers > confirm (count) > "Blocked N domains…". Tap a company >
  Block on a domain > confirm > Blocked + Undo. Open a site using it: within ~30 s new lookups show "Blocked"
  (else mobile data off/on). Unblock all > confirm > list empty. Forget on this browser > confirm -> block list
  removed first, then the intro. Airplane Mode + Forget -> error, ID kept, "Forget anyway" shown.
- Local website: `cd server; npx wrangler d1 execute mycelium-dns --local --file=schema.sql; npx wrangler dev`,
  open http://127.0.0.1:8787 (PowerShell 5: use 127.0.0.1, not localhost).
- Windows PowerShell 5.1 talking to the server: set TLS 1.2 first
  (`[Net.ServicePointManager]::SecurityProtocol = 'Tls12'`), or use curl.exe.
- `cd mobile; npm install; npx expo start`, scan the QR code in Expo Go.
- Demo on: Overview shows the demo label, 11 of 15, 7 companies. Tap Google: 4 domains, doubleclick blocked.
- Demo off, no details: "Connect NextDNS".
- Demo off, wrong key: spinner, then "Could not load lookups" + "NextDNS rejected the API key." Try again works.
- Demo off, real profile ID + key: live counts and the "Live from NextDNS" line. Pull down to refresh.
  Airplane mode + pull: old data stays, "Refresh failed: Could not reach NextDNS…" shows.
- New/unused profile: "No lookups yet" with setup hints.
- Import: Overview > Import App Privacy Report. Demo on: Try sample report -> demo label, 4 of 4 apps, 4 companies.
  Real: iPhone Settings > Privacy & Security > App Privacy Report > Save App Activity, then Choose file.
  A non-report file shows "This file does not look like an App Privacy Report (.ndjson)."
  Switch design in Settings (A/B/C) and reopen the screen.
  Sample report: Instagram / TikTok show the name with the bundle ID underneath; com.example.* shows the ID.
- B: "11 of 15 lookups from your phone went to trackers", 73%, bars Analytics 8 / Social 2 / Ads 1 (by each lookup's category). Tap Google:
  4 lookups, 4 domains, doubleclick "blocked".
- C: tiles 15 / 11 / 7, colored category bar, companies log, recent lookups. Tap a tracker row -> company log.
- B and C with demo off: no details / wrong key / airplane refresh show the same states as A.
- Live, demo on: Overview > Watch lookups live > Start. 1-2 demo rows every 5 s, trackers with color bar, counts grow.
- Live, real: Start, open Safari/Instagram, come back: the missed lookups appear at once on top.
  Airplane mode: red message "Could not reach NextDNS… Trying again in 10 s", then 20, 40, 60. Wi-Fi back: 5 s again.
- Setup: Settings > Guided setup. Wrong key -> "NextDNS rejected the API key." and nothing is saved. Right values ->
  "Connected…", demo off, Open Live works. The apple.nextdns.io button opens Safari.
