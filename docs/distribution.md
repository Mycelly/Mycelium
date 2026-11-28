# Distribution: other people's iPhones by Sun Nov 29, 15:00

Research only, nothing built. Docs checked 2026-11-28 (sources at the end).
Constraints: no Mac, no paid Apple account, no budget, Expo Go only.

## Options

| | Option | Works for strangers' iPhones? | Needs | Cost | Time |
|---|---|---|---|---|---|
| A | **Website** served by our Worker | Yes, Safari only, nothing to install except the DNS profile | A web page in `server/` (static assets) | $0 | ~3–4 h (plain page) |
| A2 | Expo web export of the app | Yes, Safari | Web fallbacks in Luka's files (secure store, file import), hosting | $0 | ~5–8 h, touches Luka's files |
| B | Expo Go + EAS Update link | **Unverified** on iOS | Free Expo account, `eas update`, people install Expo Go | $0 (Free: 1,000 MAUs) | ~1 h + a test on a second iPhone |
| C | Expo Go + `expo start --tunnel` QR | **No**: iOS Expo Go only opens a dev server signed in to the same Expo account | Our laptop running | $0 | — |
| D | TestFlight | Yes | Apple Developer Program, App Review for external testers | $99/year | Days (review) |
| E | Free Apple ID sideloading | No (3 devices, 7-day expiry, needs a signed build) | Our own phones only | $0 | — |

### A. Website (recommended)
- The Worker also serves a static page at `/`. Static asset requests are free and don't count toward the 100k/day
  limit, and the page is on the same origin as `/logs`, so no CORS is needed.
- Flow in Safari:
  1. Create ID: `POST /new`. The secret stays in the browser's `localStorage`. It is not sent anywhere except as
     the `Authorization` header to `/logs`.
  2. Install profile: Safari downloads `/profile/<id>`. Then Settings > Profile Downloaded > Install.
     Apple: it must be installed within 8 minutes, only one profile can wait at a time, and Stolen Device
     Protection may block the install away from familiar locations.
  3. Results: read `/logs` and match against `trackers.json` in the browser (same suffix walk). Show tracker
     lookups, companies and the latest lookups, plus the same notice that our server and Cloudflare see every domain.
  4. Optional: import the App Privacy Report with a file input. It is parsed in the browser and never uploaded.
- Risks: the secret is lost if Safari site data is cleared (then Reset and reinstall the profile).
  Private Browsing loses it at once.
- It doesn't touch Luka's files. The look can follow design A (tokens copied as CSS).

### A2. Expo web export
- `npx expo export -p web` gives a static `dist/` (single-page). `react-native-web` is already installed.
- `expo-secure-store` does not support web, so `ui/prefs.tsx` (Luka) needs a web fallback.
  The App Privacy Report import also needs a web path.
- The benefit is the same three designs on the web. The cost is more work in Luka's files the day before the deadline.

### B. Expo Go + EAS Update
- Free Expo plan: unlimited updates, 1,000 monthly active users.
- Expo's docs say the "same account" check does not apply to published updates. But the Expo Go + EAS Update
  page returned 404, and no page I read confirms that another person's iPhone can open our update in Expo Go.
  Test it on one other iPhone before promising it.
- Users must install Expo Go and the profile. Expo describes Expo Go as a "playground", which is weak for a public
  demo.

## Shared limits (server, Cloudflare free plan)
- 100,000 Worker requests/day (one per DNS lookup) and D1 100,000 rows written/day, for all users together.
  Luka's iPhone: 58 lookups in 10 minutes, so a heavily used phone is roughly 5–8k lookups a day.
  That is about **10 active iPhones** a day.
- If it runs out, DNS answers stop with Cloudflare error 1027 when the request limit is hit (phones lose
  internet until the profile is removed or the limit resets at 00:00 UTC). If only D1 runs out, DNS still works
  and logging stops.
- Workers Paid: $5/month, with 10M requests/month and 50M D1 rows written/month included. That is enough for
  hundreds of phones.

## Recommendation
A (website on the Worker) for strangers, plus Expo Go on our own phones for the full app. Try B on one other
iPhone only if there is time left. Before sharing widely, either decide on Workers Paid ($5) or cap users.

## Sources
- Cloudflare Workers pricing and limits: developers.cloudflare.com/workers/platform/pricing/, /workers/platform/limits/
- D1 pricing: developers.cloudflare.com/d1/platform/pricing/
- Apple: support.apple.com/en-us/102400 (profiles from websites); developer.apple.com/support/compare-memberships/;
  developer.apple.com/testflight/; developer.apple.com/programs/
- Expo: docs.expo.dev/troubleshooting/expo-go-sign-in-required, /more/expo-cli (tunnel), /guides/publishing-websites,
  /versions/v58.0.0/sdk/securestore, /build/internal-distribution, expo.dev/pricing
