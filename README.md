# Mycelium

**See which trackers your phone talks to, live, without installing a VPN app.** Mycelium shows every domain your
iPhone looks up and which ones belong to tracking companies (Google, Meta, …). No account.

## Try it (2 minutes, iPhone + Safari)

1. Open **https://mycelium-dns.mycelium-server.workers.dev** in Safari and tap **Start**. That creates your ID
   and downloads the profile in one tap (if Safari shows nothing, tap **Download profile**). **Block known
   trackers** above Start is on by default: it is saved before the profile exists, so tracker domains are refused
   from their very first lookup (switch it off to only watch).
2. **Allow** > Close > Settings > **Profile Downloaded** > Install.
3. Back in Safari the results open by themselves after the first lookup (the page checks every 5 s and on return):
   tracker lookups of the last 24 h, then the companies with first and last time, updated every 10 s.
4. **Block:** with Block known trackers on, the results say "Shield on, N lookups refused"; tap **Allow** on a
   domain if something breaks (Undo refuses it again), or use the switch. With it off: **Block** on a domain in a
   company card, or **Block all trackers** ("Something broke? Unblock all" undoes it). Blocking a domain after it
   was visited applies to new connections in about 30 s; if a page still loads, turn mobile data or Airplane Mode
   off and on.
5. **Stop:** Settings > General > VPN & Device Management > Mycelium DNS > Remove Profile.

The iPhone app (Expo Go, ask us for the QR code) does the same with one "Start monitoring" button, live activity,
App check (tracker companies looked up while you use one app: a time window, not proof of which app), other
devices, an Apps view from the iPhone's App Privacy Report (the only place app names appear), and Block / Allow /
Undo for tracker domains (Mycelium server or NextDNS). Three views of the same data, chosen on first open and in
Settings > Appearance: **Simple** (one big number, plain words), **Detailed** (charts, filters) and **Pro** (dense
domain table, search, sort, block list, export). Optional: a check by our brain on your own Jetson (see
[Jetson brain](#jetson-brain-optional-toolsbrain)).

## How it works

```
iPhone ──DNS over HTTPS──> Mycelium server (Cloudflare Worker) ──> Cloudflare 1.1.1.1 ──> answer
   (profile with a random ID)        │ stores ID, second, domain, blocked; deleted after 24 h
App / website ──secret──> /logs ─────┘ matches domains against 187 tracker domains -> 103 companies
```

- A configuration profile sets the iPhone's encrypted DNS to our server. The URL holds a random ID; reading needs
  a secret that only your phone has (ID = SHA-256 of the secret), so the profile itself cannot read anything.
- Tracker list and matching come from our Android app (`engine/`), the same code on phone, website and server tests.
- Blocking: domains on your list (and their subdomains) get `0.0.0.0` / `::` answers. **Block known trackers**
  (Shield, per ID) does the same for every domain on the tracker list from its first lookup, except domains you allow.
- Per-app view: the iPhone's own App Privacy Report, read on the phone and not saved. It is sent only to a Jetson
  brain whose address you typed, when you tap Analyze or Ask (see [Where your data goes](#where-your-data-goes)).
- Free: Cloudflare Workers + D1 free plan, Expo Go. No Mac, no paid Apple account.

## Honest limits

- **Our server and Cloudflare see every domain the phone looks up** (not page contents). That is the price of
  capture without an app-store VPN; a free Apple ID cannot sign a VPN/Network Extension.
- **No app names for live lookups.** DNS does not say which app asked; only the App Privacy Report import does.
- Lookups from devices on the iPhone's Personal Hotspot are mixed in. Tested Nov 29: a Xiaomi (Private DNS off,
  Chrome secure DNS off) on the iPhone's hotspot showed up in Live (android.googleapis.com and more). Apple's DNS
  profile has no setting to keep hotspot devices out, so the app says so in Setup and Live and does not try to
  filter them. App check counts can include hotspot devices too. Whether blocks apply to hotspot devices is not
  tested. Turn the hotspot off for a clean result. Apps with their own encrypted DNS or fixed IP
  addresses are not seen; iCloud Private Relay may send Safari's lookups around it (not tested).
- Blocking works by DNS, so it is not instant: connections an app already has open keep working, and a tracker
  hidden behind another name (CNAME) is not caught. The server re-reads your block list every 5 s and gives answers
  for tracker domains (blocked or not) a cache time of at most 10 s, so new lookups should get the blocked answer
  within about 15 s, and an unblock takes about as long. With NextDNS, NextDNS's own timing applies. On a real
  iPhone a page or app sometimes still loads until mobile data or Airplane Mode is turned off and on, because open
  connections and answers the phone already has stay; the app and website say so (about 30 s, then that tip).
  Block known trackers avoids this when it is on before the first lookup; switched on later, connections already
  open can continue until they close. It covers only the domains on our list and never blocks all tracking.
- The tracker list is small (187 domains); a domain not on it counts as "not a tracker".
- **Free plan: about 12-20 phones in daily use** (estimate: 100,000 requests/day, an iPhone makes roughly 5-8k
  lookups a day). When the daily requests run out, phones with the profile cannot look up names until 00:00 UTC;
  removing the profile fixes it at once. Anyone can use the public server, so strangers count too.
- Anyone with your profile link can send lookups under your ID (noise) and test whether a domain is blocked for it.
  They cannot read your lookups or change your list.

## Jetson brain (optional, `tools/brain/`)

A small Node server (port 8787) that runs on an NVIDIA Jetson and gives a plain-language check of the data the app
shows. Setup, service and env: [tools/brain/README.md](tools/brain/README.md).

- **In the app:** Settings > Jetson brain: type its address (for example `192.168.55.1:8787`). Home (Simple,
  Detailed, Pro) then shows **Analyze with Jetson** (summary and findings with Why it matters / How to fix) and
  **Ask about your data** (three question chips and a text box). Nothing is sent until you tap one; what is sent is
  in [Where your data goes](#where-your-data-goes).
- **Rules find everything** (`rules.mjs`): top tracker companies, domains new since the last Analyze, night lookups
  (00:00-06:00), permission use at night, a permission that may not fit the app (a guess, said so), a permission
  use followed by tracker lookups within 60 s, apps with the most tracker companies, and matches on local bad lists.
  Each finding has evidence and fix steps; a Block action shows only for a live source that can block, asks first,
  and demo data never blocks.
- **What the local model does:** Ollama on the Jetson (default `qwen2.5:3b`) only writes text: the one-sentence
  summary, Why it matters / How to fix for one finding, and the wording of answers to typed questions, rephrasing
  fact sentences the code built from your data.
- **What it does not do:** it does not find, add or remove findings, evidence or Block actions, and it does not
  count. Text with numbers, domains or times that are not in the facts, or with accusing or vague words, is
  rejected and the rule text is shown instead. The three chips are answered from the facts without the model.
  When the model is slow (over 6 s, 8 s for Ask) or down, you get rule text ("The Jetson is busy, try again." for
  Ask). AI text is labelled "Written by the local AI on your Jetson"; the rest says "Standard summary (not written
  by the AI)", "Standard explanation" or "From your data". `LLM=off` runs rules only. The 3b model can still get
  things wrong: in a live test after the last wording guard, 2 of 4 AI summaries were accepted.
- **Device switch:** with a laptop added (Settings > Devices > Add laptop: a DNS-over-HTTPS link with its own
  Mycelium ID for Chrome, Edge, Brave or Firefox, or the Mac profile page), Home shows **iPhone | Laptop | All
  devices**. Demo mode always shows it, with made-up laptop data. All devices merges both lists with each row
  tagged, and blocking is off there (one block list cannot cover both). The Jetson gets the shown device's name.
- **Permission view:** Apps > Permissions, from the permission rows of an imported App Privacy Report: per
  permission, which apps used it, how often and the last time (phone time). The brain's permission rules use the
  same rows.

## Progress, Nov 28-29 (Tbilisi time, from git history)

- **Nov 28, 00:39-03:37:** shared Expo base; first app screens; NextDNS capture and App Privacy Report import with
  tests. 03:37 role swap.
- **Nov 28, 04:00-05:20:** own DNS-over-HTTPS server (Cloudflare Worker + D1) deployed; live data and report import
  passed on Luka's iPhone (04:39); website passed on a real iPhone (04:57); Start monitoring in one tap, more devices.
- **Nov 28, 07:00-13:10:** blocking (server block list, capture API, Block / Undo in Soft); Pixel design.
- **Nov 28, 15:30-23:45:** Soft iOS pass and older designs removed; faster blocking and install page; website
  blocking and redesign; Pixel terrarium; Block known trackers on server, website and app.
- **Nov 29, 04:00-05:45:** Install profile fix after a USB diagnosis; App check; Take action per company. 05:45
  roles changed again.
- **Nov 29, 07:00-13:25:** three views (Simple, Detailed, Pro), themes and fonts, shared hour chart, demo data over
  24 h. In parallel: web test mode, Jetson brain (rules, local model, systemd service, Ask), Jetson card in the app,
  device switch, permission view.
- **Nov 29, 13:32:** Jetson brain, device switch and permission views merged into main (tag `known-good-8`).

## Not tested yet

- **The Jetson brain from a real iPhone: never tried.** Analyze, Why it matters / How to fix and Ask were tested
  from the laptop (the app's `brain.ts`, mostly demo data; Analyze and Why also in web test mode in headless
  Chrome) against the brain and the Jetson's model. Not tried: plain HTTP from Expo Go on iOS, iOS's Local Network
  prompt, the iPhone and the Jetson on the same network, and Block from a finding with a live source.
- The brain with real live lookups and a real App Privacy Report together (rule tests use fixtures and demo data).
- The device switch with a real laptop: the laptop link in a browser, Laptop and All devices on the phone. Separate
  lookups per ID were checked only on a local copy of the server.
- The Permissions section with a real report on the iPhone.
- Website blocking on an iPhone; the Android/Samsung check; whether blocks apply to hotspot devices; iCloud Private
  Relay; the Mac profile.

The Android app was built before Hack Days Georgia 2026 by koiafk and LukaPh16, about half each.

## Who built what

- **Before the event:** the Android app (`app/`, `engine/`: Kotlin, local VPN, per app), by koiafk and LukaPh16,
  about half each. koiafk had no GitHub account then, so their work does not appear under their name in that history.
- **At Hack Days Georgia 2026** (Nov 28-29; `mobile/` Expo app, `server/`, website). From git history:
  - **Before the role swap (early Nov 28):**
    - **koiafk:** the shared Expo base (SDK 58 app, types, demo data, task and status docs) and the first app
      screens: three design directions, live NextDNS data with loading/empty/error states, the App Privacy Report
      import screen, the Live screen (polling, catch-up, backoff) and the guided NextDNS setup. Most of these
      screens were later replaced by Luka's Soft and Pixel designs.
    - **Luka (LukaPh16):** capture: NextDNS logs (`fetchContacts`, `summarize`), App Privacy Report import and
      tracker matching in `mobile/src/capture`, with tests; `tools/dns-probe`; confirmed NextDNS capture on a real
      iPhone.
  - **After the role swap (Nov 28, 03:37, until Nov 29, 05:45):**
    - **koiafk:** capture and backend (`mobile/src/capture`, `server/`, `tools/`, `mobile/src/ui/SetupScreen.tsx`).
      - Mycelium DNS server: Cloudflare Worker + D1 (DNS-over-HTTPS, lookups kept 24 h), the iPhone DNS profile,
        deployment, `tools/server-smoke.mjs`, and reading it in the app (`capture/server.ts`, NextDNS kept as fallback).
      - Setup screen: Start monitoring in one tap, other devices with their own profile (`capture/devices.ts`).
      - Blocking, server and capture side: block list per ID (blocked answers, 500 limit, never blocks its own
        host, keeps answering if the database fails), `canBlock` / `fetchBlocked` / `blockDomain` / `unblockDomain`
        for the Mycelium server and NextDNS, and Reset ID / Remove device emptying that device's list first.
      - Faster blocking: tracker answers cached at most 10 s, block list re-read every 5 s with a last-good copy.
      - The install page (`/install/<id>`) that the app opens and shares.
      - Website (`server/public/`): create ID, install the profile, live trackers, App Privacy Report import in
        the browser, and blocking (per domain, Block all trackers, Unblock all, Forget removes the block list first).
      - "Block known trackers" (refuses every known tracker from its first lookup, Allow exceptions) on the
        server, website and app; the app's screens for it changed Luka's blocking files, with his OK.
      - The app accepts the website's recovery key and checks which DNS profile iOS really uses; a USB diagnosis
        of Luka's iPhone found a profile from the test server and led to the Install profile fix and a recovery
        key check; measured how long a block takes on the phone.
      - App check (tracker companies seen while one app is used) and Take action per company (the company's own
        privacy settings, AppChoices, iPhone Tracking setting).
      - Website: Home Screen icon, one-tap start, Apps view from the App Privacy Report; technical report; the
        separate android-clean app (CI build).
      - Privacy texts, README, `docs/DEMO.md`; Expo Go publishing settings (expo-updates, app name, runtime).
      - Server capture and the website were tested on Luka's iPhone together with Luka; blocking from the app was
        tested there too. Website blocking is not tested on an iPhone yet. The Android/Samsung check is assigned
        to koiafk and not done yet.
    - **Luka (LukaPh16):** app screens, UI and design (`mobile/src/app`, the rest of `mobile/src/ui`,
      `mobile/src/theme`, `docs/design`).
      - Tabs Home / Live / Apps / Settings; the Soft design (tokens, cards, hero with 24 h chart, iOS sizes, glass
        tab bar, light/dark, Appearance setting, large text and VoiceOver work, themed loading screen).
      - The Pixel design: assets from the Android app's art (`docs/design/pixel_assets.py`), island scene,
        animation, pan and zoom, and the terrarium from the Android garden (pets placed like Android, parasites
        orbiting their pet, Apps/Trackers sheet, docked pixel tab bar).
      - The Soft iOS pass: removed the older designs, iOS radii and type, SF Symbols, Liquid Glass tab bar,
        white hero card in light mode.
      - The app's blocking UI: "needs blocking" logic and hook (`ui/blockingView.ts`, `ui/blocking.tsx`), wired to
        koiafk's capture API, Block with confirm / Undo in Soft and Pixel.
      - Source-aware texts, Live that starts by itself and catches up on return, Home refresh on return, device
        list in Settings.
      - Linked the Expo project for publishing; `docs/design/DEMO.md` (demo script, second-iPhone checklist),
        `docs/RESEARCH-LUKA.md` (competitors, pricing, pitch facts); tested the app on Luka's iPhone (live data,
        App Privacy Report import) and lent it for every iPhone test.
  - **From Nov 29, 05:45 (agreed by both):**
    - **koiafk:** app troubleshooting and app UI, building on Luka's Soft and Pixel work: the three views (Simple,
      Detailed, Pro) with a first-open chooser, built on the Soft design (Pixel kept in the code but hidden); Pro
      Overview; themes, fonts, density and corners in Appearance; UI polish; the shared tracker hour chart and
      consistent counts, checked with screenshots on the iPhone; demo data over 24 h and Block list fixes; hotspot
      notice, limits and demo prep; credits; merged Luka's Jetson work into main.
    - **Luka (LukaPh16):** the Jetson brain (`tools/brain/`), first planned as research (`docs/brain-plan.md`), then
      built: HTTP server, rules, local model through Ollama, `/ask` with a fact sheet, systemd service, tests with a
      fake Ollama, timing runs on the Jetson. In the app: the Jetson address in Settings and the Jetson card on Home
      (`ui/brain.ts`, `ui/soft/BrainCard.tsx`); web test mode (`expo start --web`); the iPhone / Laptop / All
      devices switch with demo laptop data (`ui/DeviceSwitch.tsx`, `ui/deviceSelection.ts`, laptop setup in
      `capture/devices.ts`); App Privacy Report permission rows (`capture/privacyReport.ts`) and the Permissions
      section in Apps.
- Task lists: [docs/TASKS-KOIAFK.md](docs/TASKS-KOIAFK.md), [docs/TASKS-LUKA.md](docs/TASKS-LUKA.md).

Mycelium shows which domains and trackers your phone contacts. No account and no analytics. Live capture on iPhone uses our own small DNS server (`server/`), described below.

## Where your data goes

**Android app (works):**
- On device: capture (local VPN, per app), tracker matching, stats, anomalies, template chatbot. Logs stay in a local database.
- Sent elsewhere: DNS lookups of watched apps are forwarded to the network's DNS server (1.1.1.1 if none),
  as they would be without Mycelium. Optional, only when you ask: AI analysis with your own key (OpenRouter or
  Anthropic), sending only the facts you were shown first. Optional, off by default: location rounded to ~11 km
  to Open-Meteo for the weather.

**iPhone app (`mobile/`, in progress):**
- Live capture, default on iPhone: the **Mycelium server**, a Cloudflare Worker in `server/`. With its profile
  installed, every domain your iPhone looks up is sent, encrypted (DNS-over-HTTPS), to our server and on to
  Cloudflare's public resolver (1.1.1.1) for the answer. **Our server and Cloudflare see every domain looked up.**
  Cloudflare also sees your IP address when the phone connects, as any website host does.
  The server stores only the time (to the second), the domain and whether it was blocked, under a random ID, and
  deletes it after 24 hours (an hourly clean-up, so at most about 25 hours). It does not store your IP address, the
  query type or the answer, and Cloudflare request logs are turned off for it (while connected, we as operators
  could still watch live requests with Cloudflare's tools; nothing is kept). **If you block domains, the server
  also stores your block list (the domains, under the same random ID) until you unblock them**, so it can answer
  those lookups with "blocked". Only someone with the secret can read or change it. Reset ID and Remove device
  in the app empty that device's list first; if you delete the app without that, the list stays.
  It does not know which app made a lookup. **While this DNS profile is on, lookups from devices using the
  iPhone's Personal Hotspot (for example a laptop) can be included too, and we can't tell which device made
  them.** Other devices (iPhone, iPad, Mac; Mac untested) can get their own profile from the app's setup
  ("Add a device"): each has its own ID, secret and list. Only the profile link is shared; the secrets stay on
  the phone. Reading the stored lookups needs a secret that exists only on your
  phone (in secure storage). The profile holds only the ID derived from it, so the profile cannot read anything.
- Live capture fallback (and on Android, whose Private DNS cannot use our server): **NextDNS**, a third-party
  service. All DNS lookups go to NextDNS, which keeps the log; the app reads it with your NextDNS API key.
  NextDNS does not see which app made a lookup. Domains you block are added to your NextDNS denylist, which
  NextDNS stores.
- On device: the secret or API key (secure storage), tracker matching and stats. An imported App Privacy Report
  is read on the phone and not saved; it is sent only to the Jetson brain, as below.
- **Jetson brain (optional, nothing is sent until you type an address in Settings and tap Analyze or Ask on Home):**
  each tap sends to that address over **plain HTTP (not encrypted, no login; the brain has no HTTPS)**: the newest
  3,000 lookups shown on Home (domain, company, category, time, blocked or not; with All devices, both devices'),
  the device name, your block list (only for a live source that can block), the phone's time zone offset, and, if a
  report is imported, its app IDs with their domains, lookup counts and times, and its permission uses (app,
  permission, time). Ask also sends your question; Why it matters / How to fix send that one finding. In demo mode
  it sends the demo data, plus an imported report if there is one. The brain listens on all network interfaces and
  answers anyone who can reach it, so others on that network could read the data or send their own. On the Jetson
  it keeps the last Analyze's domain names and device name (`tools/brain/out/state.json`, to spot new domains),
  explanations in memory until it restarts, and its log can hold up to 300 characters of rejected AI text (which
  can name apps or domains). The model runs on the Jetson (Ollama at `127.0.0.1`); the brain calls nothing else.
- Stop: remove the profile in Settings > General > VPN & Device Management.

**Website (`server/public/`, served by the same Worker):** the same Mycelium server capture as above, from
Safari without the app, including hotspot devices' lookups (see above). The secret (called "recovery key" on the page)
is kept in Safari's storage on the phone and only sent in the `Authorization` header, to read your lookups and change
your block list, never in a URL. **Add to Home Screen** works (manifest, own icon, opens without Safari's bars), but
iOS gives a Home Screen web app its own storage, separate from Safari: copy the recovery key under Privacy and
settings, then paste it in the Home Screen app ("Have a recovery key?").
The website can block: per domain (in each company card), or **Block all trackers** (tracker domains seen in the last
24 h that are not blocked yet, up to the 500-domain list limit; it says how many fit and which failed).
**Unblock all** empties the list. The list is stored on the server as described above.
**Block known trackers** (on by default on Start, saved before the profile download) refuses every domain on the
tracker list and its subdomains from the first lookup; **Allow** on a domain makes an exception (Undo removes it),
the switch in the results turns it off or on again (with Undo). The server keeps the setting and your exceptions
until you change them or Forget. Manual blocking works as before when it is off.
**Forget on this browser** removes Block known trackers, your exceptions and the block list from the server first;
if that fails it says so and keeps the ID, because otherwise the profile would keep blocking with nobody able to
change it.
A blocked domain shows "Waiting for next lookup" until the logs show a refused lookup, then "Confirmed: N lookups
refused". Every website request has an 8 s limit, so a stalled one never holds the buttons or the polling.
An App Privacy Report chosen on the page is read in the browser and never uploaded. It gives the **Apps** view
(each app, its tracker companies and domains, counts, dates, Block) and "Apps in your report: …" on company cards
and latest lookups, labelled as Apple's report with its dates, never as live attribution. The browser keeps only
app, domain, count and dates from it, until **Remove report data** or Forget.

## Build

Requirements: JDK 17, Android SDK (platform 36), `python3` (Pillow optional, for the sprite checks).

```
echo "sdk.dir=$HOME/Android/Sdk" > local.properties
./gradlew :engine:testDebugUnitTest :app:assembleDebug
```
The build also runs `scripts/check_presets.py` (organism sprites). `python3 scripts/check_api_docs.py` checks that
every engine method is documented in [docs/api.md](docs/api.md).

## Install and first run

```
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
1. **Status → Choose apps**: tick the apps to watch (only these go through the VPN), Apply, pick an organism.
2. **Grant usage access** (foreground detection and per-app byte counts).
3. **Start VPN** and accept Android's VPN dialog. Without internet (airplane mode, Wi-Fi without internet) Mycelium
   runs in *Sanctuary*: it answers lookups locally, sends nothing, and processes what it caught once you are online.

Tabs: Status, Live (events), Terrarium (organisms), Garden, Stats, Tools (SQL, export, wipe, demo simulation), Chat.

## Your own AI key (optional)

Chat answers come from on-device templates by default (works offline, no key). For cloud answers:
Chat → **Key** → paste your OpenRouter (default) or Anthropic API key → Save. The key is encrypted with the Android Keystore and never
stored in the database, logs or exports. Then turn on **Ask AI**: each question first shows the exact payload in
"This will be sent to the AI provider"; nothing is sent until you tap **Send**. Without a key, offline, or on any
error, you get the on-device answer. Default models: `openrouter/auto` (OpenRouter), `claude-opus-5-5` (Anthropic);
change with `call("ai_settings", {"provider": "openrouter|anthropic", "model": ...})`.

## Phone setup

- **Private DNS: Off** (Settings → Network & internet → Private DNS). A Private DNS hostname bypasses the VPN.
- **Chrome: Use secure DNS off** (Settings → Privacy and security), or Chrome's own DNS-over-HTTPS bypasses it.
- **Xiaomi HyperOS / MIUI**, so the VPN is not killed in the background:
  - App info → **Pause app activity if unused: off**
  - Battery saver → **No restrictions**
  - **Autostart: on**

## Pull the database

```
adb exec-out run-as app.mycelium cat databases/mycelium.db     > mycelium.db
adb exec-out run-as app.mycelium cat databases/mycelium.db-wal > mycelium.db-wal   # recent writes; keep next to the .db
sqlite3 mycelium.db "SELECT kind, COUNT(*) FROM event GROUP BY kind"
```
Or Tools → **Export DB** (a consistent single file) and `adb pull` the path it shows. Schema: [docs/schema.sql](docs/schema.sql).

## Known limits

- **DNS-only view.** Mycelium sees DNS lookups, tripwire connection attempts and OS byte totals per app. It does not
  see contents, and does not see normal HTTPS/HTTP/QUIC traffic itself (those types are shown as "not seen").
- **Bypass cases** (documented, not worked around): Private DNS with a hostname, app-level DNS-over-HTTPS (Chrome
  Secure DNS, Firefox), hardcoded IP addresses, and answers an app cached before the VPN started (TTLs are capped at 10 s).
- **Attribution** uses the connection owner uid; when Android reports the system resolver instead, the event falls
  back to the foreground app (`how=guess_fg`) or stays unknown.
- **Byte counts are coarse**: NetworkStatsManager reports in buckets of about two hours, with a delay; cellular
  totals can be incomplete on dual-SIM phones.
- Only one VPN can run at a time; starting another VPN app stops Mycelium.

## Docs

- [docs/api.md](docs/api.md): every `MyceliumEngine.call()` method with an example, events, the WebView adapter
- [docs/terrarium.md](docs/terrarium.md): real sprites, thresholds and colors, replacing the terrarium UI
- [docs/schema.sql](docs/schema.sql): the database
- `CLAUDE.md`: project rules
