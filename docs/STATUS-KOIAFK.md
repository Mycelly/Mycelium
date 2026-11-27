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

## In progress
- Nothing. Next: task 5 (distribution research).

## Blocked / needs Luka
- `trackers.json is in sync with the engine copy` test fails on Windows (`core.autocrlf=true` gives one copy CRLF).
  Same result before my changes. Suggest comparing parsed JSON, or a `.gitattributes` `*.json text eol=lf`.

## How to test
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
