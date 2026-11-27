# Status — koiafk

## Done
- Shared base: Expo SDK 58 app in mobile/, types.ts, mocks.ts, capture stubs, CLAUDE.md, task and status files.
- Task 1: three design directions (Native, Report, Console) in docs/design/directions.html + README.md. A chosen.
- Task 2, part 1 (design A Native):
  - Routes: `index` (Overview), `company/[name]` (Company detail), `settings`.
  - `src/theme`: tokens for A/B/C (light + dark; C is dark only), one `Theme` type, `ThemeContext`.
  - `src/ui/prefs.tsx`: design, demo mode, NextDNS profile ID + API key, all in expo-secure-store.
  - `src/ui/data.ts`: one `useData()` for all designs. Demo mode = mocks with the demo label.
    Demo off: "Connect NextDNS" (no config) or "Live capture is not connected yet" (task 3). Stubs are not
    shown as live data.
  - Settings: demo toggle, profile ID / API key (save, remove), design switcher (B, C marked "Coming next").

## In progress
- Task 2, part 2: layouts for B Report and C Console.

## Blocked / needs Luka
- Nothing. Task 3 will call `fetchContacts` / `summarize` from `useData()` in `src/ui/data.ts`.

## How to test
- `cd mobile; npm install; npx expo start`, scan the QR code in Expo Go.
- Overview shows the demo label, 11 of 15, 7 companies. Tap Google: 4 domains, doubleclick marked blocked.
- Settings: turn demo mode off -> Overview says "Connect NextDNS". Save a fake profile ID + key -> "not connected
  yet". Kill and reopen the app: demo mode and saved details stay. Dark mode follows the phone.
- Design: open docs/design/directions.html in a browser.
