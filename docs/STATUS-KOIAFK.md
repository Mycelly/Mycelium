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
  - B and C are now selectable in the design switcher (their Overview/Company still use the A layout).

## In progress
- Task 2, part 2: layouts for B Report and C Console.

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
