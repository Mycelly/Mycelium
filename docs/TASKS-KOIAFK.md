# Tasks — koiafk

Owns: mobile/src/app (routes), mobile/src/ui, mobile/src/theme, docs/design, docs/STATUS-KOIAFK.md.
No gamification. Clean, professional, plain language. Label demo data.

1. [ ] Three professional design directions as quick mockups in docs/design. koiafk picks one.
2. [ ] Screens on demo data (mobile/src/mocks.ts): overview, company detail, settings (profile ID and API key,
       stored in expo-secure-store), demo mode toggle.
       Design switcher in Settings with all three (A Native, B Report, C Console), A as default, saved between
       launches. All designs share the same data and logic. Colors, fonts and spacing live in mobile/src/theme,
       with separate layout components only where a design really differs.
3. [ ] Connect Luka's functions (fetchContacts, summarize) with loading, empty and error states.
       Show that NextDNS receives the user's domain lookups. No per-app claims for live data.
4. [ ] Screen to import the iOS App Privacy Report (.ndjson) via expo-document-picker -> importPrivacyReport.
5. [ ] Research how other iPhones can get this with no paid account, including a website version
       (needs a small backend to hold the key). Write findings to docs/design/distribution.md.
6. [ ] Live screen: Start button, fetchContacts every 5 s only for entries newer than the last one, new lookups
       on top with trackers highlighted, tracker count since Start, catch up after returning from another app,
       slower polling on errors. Plus a short guided setup screen: open https://apple.nextdns.io, then paste the
       profile ID and API key. Use Luka's functions without editing his files.
