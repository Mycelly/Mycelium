# Tasks — Luka

## Since the role swap (Nov 28 2026)
Owns: mobile/src/app (routes), mobile/src/ui (except SetupScreen.tsx, now koiafk's), mobile/src/theme,
docs/design, docs/STATUS-LUKA.md.
No gamification. Clean, professional, plain language. Label demo data.

1. [ ] Test the full app on the iPhone in Expo Go (carried over).

## Before the swap (Luka owned capture: mobile/src/capture, tools/, app/ and engine/)
Secrets in a gitignored .env. Never commit keys, DNS logs or real report files.

1. [x] tools/dns-probe: poll NextDNS logs (GET /profiles/:profile/logs, X-Api-Key), match trackers with
       engine/src/main/assets/trackers.json, compare default vs raw=1, confirm real iPhone traffic appears.
2. [x] fetchContacts and summarize in mobile/src/capture, with tests. Same matching as Trackers.kt.
3. [ ] Test the full app on the iPhone in Expo Go — carried over as task 1 above.
4. [x] importPrivacyReport, developed against a real export locally; only fake fixtures in the repo
       (mobile/src/capture/fixtures/*.ndjson).
5. [ ] Android and Samsung check — moved to koiafk (owns app/ and engine/ now).
