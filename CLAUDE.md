# Mycelium — project rules

## GIT RULE (read first)
- Claude never runs git commit, git push, git merge or gh repo create, and never adds itself as author or co-author.
- Before a task: Claude pulls and installs (see Step workflow), then reads the other person's STATUS file.
- At each checkpoint: update your own STATUS file, say what changed and how to test it, then print:
  `git add <own files>`, `git commit -m "..."`, `git pull --rebase --autostash`, `git push`. Wait for "pushed".

## Team and deadline
- koiafk: Windows, Xiaomi 15T (Android). Luka (LukaPh16): Ubuntu, iPhone.
- Deadline: Sun Nov 29 2026, 15:00 Tbilisi (UTC+4).
- Short replies. Ask before installing or deleting. Never ask for keys in chat.
  Check current docs (https://docs.expo.dev/versions/v58.0.0/, https://nextdns.github.io/api) instead of guessing.

## Product
Mycelium shows people which domains and trackers their phone contacts. The Android app (Kotlin, local VPN,
per app) existed before the event and works. Organizers want tracker capture on Apple, a rebuild for Apple and
Samsung, and more professional UI design options. Reverse engineering is approved by the organizers.
Priorities: 1) runs on our iPhone, 2) works on other iPhones, 3) professional UI.

## UI rule
Designs, same data and screens, chosen in Settings. Bottom tab bar: Home, Live, Apps, Settings.
- Soft (default): calm and premium. Off-white background (true dark in dark mode), large rounded cards with soft
  shadows, one hero card per screen (white in light mode, dark in dark mode;
  key number + thin line chart, real data only), round icon buttons, pills
  (red = needs blocking, green = blocked). Floating iOS-style tab bar with text labels (Liquid Glass on iOS 26). One accent colour.
  Dot-matrix texture only as a subtle accent.
- Pixel: pixel-art skin with the Android demo's assets (mobile/assets/pixel, from docs/design/pixel_assets.py).
  Home = island scene: one "This phone" island for live data, app islands only from an imported report,
  parasites = tracker companies. Live/Apps/Settings in pixel font and borders, docked pixel tab bar.
Blocking UI ("Needs blocking", Block buttons) shows only for live sources that can block (Mycelium server, NextDNS);
demo data never blocks. On the Mycelium server only the user's own list counts as blocked.
Words: "This phone", "lookups", "tracker lookups", "companies", "monitoring".
All designs: iPhone feel (native stack, large titles, swipe-back, safe areas, light + dark). Quiet Reanimated
motion on the UI thread that respects Reduce Motion. Plain language. Demo data labelled. Notice of who receives
the lookups. A shared "needs blocking" indicator with a Block action. Never fake a block.
Keep the old Android code (app/, engine/) as it is.

## Stack (mobile/)
- Expo SDK 58, Expo Router, TypeScript strict. Routes in mobile/src/app, other code in mobile/src.
- Must run in Expo Go on iPhone and Android: no custom native modules, no dev builds.
- Install only with `npx expo install <pkg>` (ask first). No Mac, no paid Apple account, no budget.
- expo-file-system: use the new `File` / `Directory` / `Paths` API, not `expo-file-system/legacy`.
- Check: `cd mobile; npx tsc --noEmit; npx expo export --platform ios`. Run: `npx expo start`, scan in Expo Go.

## Capture
An iOS Network Extension cannot be signed with a free Apple ID. Do not port the VPN.
- Route A (untested): encrypted DNS through NextDNS.
  iPhone: profile from apple.nextdns.io. Android: Private DNS `<profileID>.dns.nextdns.io`.
  `GET https://api.nextdns.io/profiles/:profile/logs`, header `X-Api-Key`. Free up to 300k queries/month. No app names.
- Route B: import the iOS App Privacy Report `.ndjson` (domains per app).
- Tracker matching: `engine/src/main/assets/trackers.json` (`{domain: {company, category}}`), same logic as
  `engine/.../classify/Trackers.kt`: lowercase, trim trailing dot, walk suffixes (a.b.x.com, b.x.com, x.com, com),
  first hit wins. Tracker categories: ads, analytics, fingerprinting, social.

## Honesty
- No per-app claims for live capture (NextDNS has no app names). Only Route B data may show apps.
- Label demo data everywhere it is shown.
- Tell the user in the app that NextDNS receives their domain lookups.

## Secrets (public repo)
- The API key is typed into the app and kept in expo-secure-store. Tools read a gitignored `.env`.
- Never commit keys, DNS logs or report files. Fake fixtures go in `**/fixtures/*.ndjson`.

## Shared contract
mobile/src/types.ts: Contact, CompanySummary, Summary, CaptureConfig. mobile/src/mocks.ts: demo data.
Capture functions (koiafk since the swap, mobile/src/capture):
- `fetchContacts(config, since?): Promise<Contact[]>`
- `summarize(contacts): Summary`
- `importPrivacyReport(text): Contact[]`

## Ownership
Roles swapped on Nov 28 2026 (before: koiafk did UI, Luka did capture) and changed again on Nov 29 05:45
(see README "Who built what"). Luka's earlier UI work stays credited to him.
- koiafk: all of mobile/ (routes, ui, theme, capture), server/, tools/, app/ and engine/ (Android), docs/design,
  app troubleshooting, docs/STATUS-KOIAFK.md.
- Luka: Jetson integration research (phone integrity check station; research only, not built), his research
  docs (docs/RESEARCH-LUKA.md and new research files), docs/STATUS-LUKA.md.
- Shared, ask the human first: types.ts, mocks.ts, package.json, CLAUDE.md, README.md.
- Tasks: docs/TASKS-KOIAFK.md, docs/TASKS-LUKA.md.

## How to work
- Never skip a failing step: read the error, fix the cause, re-run. No stubbing to pass, no deleting tests.
  After 5 failed attempts on the same error: stop, print the error, what you tried, your best guess.
- Do only the current task. One clear file beats three abstract ones. No long comments.
- End every task with a short summary: done, verified, not verified, next risk.

## Step workflow
- Do only the step asked. grep first, read only needed files, no re-reads, short replies.
- Start: Claude runs `git pull --rebase --autostash` and `cd mobile; npm install`; Luka runs `npx expo start` and presses r.
- End: changed files; tsc --noEmit + expo export ios; iPhone test list max 5 lines; STATUS updated; git commands
  from repo root; wait "pushed". Claude runs no git command except that pull (nothing that reaches GitHub).
Designs: Soft (default) and Pixel only.

## Old Android app (app/, engine/) — facts to respect
- Build: JDK 17, Android SDK 36: `./gradlew :engine:testDebugUnitTest :app:assembleDebug`. Only install if building it.
- Kotlin, minSdk 30, compileSdk/targetSdk 36. :engine = all logic, :app = debug UI. API in docs/api.md.
- Local VPN, DNS-only: sees DNS lookups and tripwire SYNs, not HTTPS contents.
- Only addAllowedApplication (never mixed with addDisallowedApplication). allowFamily(AF_INET6) is required.
- getConnectionOwnerUid works only for traffic inside our tunnel (API 29+).
- Strict Private DNS, hardcoded IPs and app-level DoH bypass the VPN. Document, do not work around.
  So the VPN and Route A (NextDNS Private DNS) cannot be used at the same time on Android.
- Data stays on device; the only optional network calls are the user-keyed AI call and opt-in Open-Meteo weather.
- Xiaomi HyperOS: no battery restrictions, autostart on, or the VPN is killed in the background.

## Test repo (Mycelium-test) — Luka
- This is a TEST copy. Follow the GIT RULE above: never run git commands; print them for me.
- Never deploy the server (`wrangler deploy`) and never touch the live server.
- Work areas: tools/brain/ (Jetson), web test mode, permission data. Plan: docs/brain-plan.md.
- Each step: do only that step, grep before reading, no re-reads, short replies.
- End of step: files changed; tests run; how to test (laptop/web or Jetson); git commands for me; wait for "pushed".
- NEVER run Ollama or any AI model on this laptop (it freezes). All brain tests run on the Jetson:
  `ssh jetson 'cd ~/Mycelium-test && git pull --rebase --autostash'`, restart the brain there, then test from
  the laptop with `curl http://192.168.55.1:8787/health` and `node tools/brain/demo.mjs http://192.168.55.1:8787 …`.
  Unit tests (node --test with the fake Ollama) may run on the laptop. You may run those ssh commands;
  still never commit/push yourself.
