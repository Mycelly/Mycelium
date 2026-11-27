# Tasks — koiafk

Owns: mobile/src/app (routes), mobile/src/ui, mobile/src/theme, docs/design, docs/STATUS-KOIAFK.md.
No gamification. Clean, professional, plain language. Label demo data.

1. [ ] Three professional design directions as quick mockups in docs/design. koiafk picks one.
2. [ ] Screens on demo data (mobile/src/mocks.ts): overview, company detail, settings (profile ID and API key,
       stored in expo-secure-store), demo mode toggle.
3. [ ] Connect Luka's functions (fetchContacts, summarize) with loading, empty and error states.
       Show that NextDNS receives the user's domain lookups. No per-app claims for live data.
4. [ ] Screen to import the iOS App Privacy Report (.ndjson) via expo-document-picker -> importPrivacyReport.
5. [ ] Research how other iPhones can get this with no paid account, including a website version
       (needs a small backend to hold the key). Write findings to docs/design/distribution.md.
