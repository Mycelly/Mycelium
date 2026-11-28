# Tasks — koiafk

## Since the role swap (Nov 28 2026)
Owns: mobile/src/capture, server/, tools/, app/ and engine/ (Android), mobile/src/ui/SetupScreen.tsx,
docs/STATUS-KOIAFK.md.
Secrets in a gitignored .env. Never commit keys, DNS logs or real report files.

1. [ ] Research how other iPhones can get this with no paid account, including a website version
       (needs a small backend in server/ to hold the key). Write findings to docs/distribution.md (docs/design is Luka's).
2. [ ] Android and Samsung check (moved from Luka). JDK 17 and SDK 36 only if building the Kotlin app.
       Ask before uninstalling anything.
3. [x] Own DNS capturer to replace NextDNS (NextDNS stays as fallback). server/: Cloudflare Worker (free plan),
       DNS-over-HTTPS (RFC 8484, GET + POST) at /dns-query/<id>, forwards to a public resolver, stores only time +
       domain for 24 h (no IPs), still answers if storing fails, iPhone .mobileconfig at /profile/<id>. Reading logs
       needs a secret not in the profile; id derived from it (no signup). Capture code + guided setup use it,
       fetchContacts signature unchanged. README privacy text; list app text Luka must change.
4. [x] Website (option A of docs/distribution.md): plain page served by our Worker in server/ so any iPhone can use
       Mycelium from Safari. Core: create ID, install profile, trackers and companies with live refresh. Then
       App Privacy Report import in the browser, never uploaded. Before install: say our server and Cloudflare see
       every domain, and how to remove the profile. Secret stays in Safari, never in a URL. /dns-query unchanged,
       app setup not broken. Design A. Free plan only.
5. [ ] Minimal setup and multiple devices. One "Start monitoring" button (create ID if none, open profile, show
       only the remaining Settings steps, detect lookups automatically, open Live; DNS picker hint only after 30 s).
       "Add a device": separate ID + secret, named, share only the profile link; device list API in
       mobile/src/capture/devices.ts for Luka's tabs. fetchContacts and types.ts unchanged, no new packages.
       Say plainly: own profile = own list; hotspot devices without one are mixed in. Mac steps from Apple's docs,
       marked untested.

6. [x] Tracker blocking (code done, not deployed). capture/index.ts: canBlock, fetchBlocked, blockDomain,
       unblockDomain for the Mycelium server and NextDNS (errors never contain a key/secret). Server: block list per
       ID (secret only), blocked answer for the domain and its subdomains, correct for A, AAAA, HTTPS. Fail open if
       the check or D1 fails; never block the server's own domain; low delay and D1 reads. Blocked lookups have
       status blocked without breaking the database or older apps. README privacy text. Deploy only with OK.

## Before the swap (koiafk owned UI: mobile/src/app, mobile/src/ui, mobile/src/theme, docs/design)
No gamification. Clean, professional, plain language. Label demo data.

1. [x] Three professional design directions as quick mockups in docs/design. koiafk picks one.
2. [x] Screens on demo data (mobile/src/mocks.ts): overview, company detail, settings (profile ID and API key,
       stored in expo-secure-store), demo mode toggle.
       Design switcher in Settings with all three (A Native, B Report, C Console), A as default, saved between
       launches. All designs share the same data and logic. Colors, fonts and spacing live in mobile/src/theme,
       with separate layout components only where a design really differs.
3. [x] Connect Luka's functions (fetchContacts, summarize) with loading, empty and error states.
       Show that NextDNS receives the user's domain lookups. No per-app claims for live data.
4. [x] Screen to import the iOS App Privacy Report (.ndjson) via expo-document-picker -> importPrivacyReport.
5. [ ] Distribution research — moved to task 1 above.
6. [x] Live screen: Start button, fetchContacts every 5 s only for entries newer than the last one, new lookups
       on top with trackers highlighted, tracker count since Start, catch up after returning from another app,
       slower polling on errors. Plus a short guided setup screen: open https://apple.nextdns.io, then paste the
       profile ID and API key. Use Luka's functions without editing his files.
