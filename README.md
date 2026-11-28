# Mycelium

**See which trackers your phone talks to, live, without installing a VPN app.** Mycelium shows every domain your
iPhone looks up and which ones belong to tracking companies (Google, Meta, …). No account.

## Try it (2 minutes, iPhone + Safari)

1. Open **https://mycelium-dns.mycelium-server.workers.dev** in Safari, read "Before you start", tap
   **I understand, create my ID**.
2. **Download profile** > Allow > Settings > **Profile Downloaded** > Install.
3. Back in Safari: **Show my lookups**. Use any app for a minute: "X of Y lookups went to trackers" and the companies
   appear and update every 10 s.
4. **Block (optional):** tap a company > **Block** on a domain, or **Block all trackers**. Applies to new
   connections in about 30 s; if a page still loads, turn mobile data or Airplane Mode off and on.
5. **Stop:** Settings > General > VPN & Device Management > Mycelium DNS > Remove Profile.

The iPhone app (Expo Go, ask us for the QR code) does the same with one "Start monitoring" button, a Live screen,
other devices, a per-app view from the iPhone's App Privacy Report, and a Block button for tracker domains
(Mycelium server or NextDNS).

## How it works

```
iPhone ──DNS over HTTPS──> Mycelium server (Cloudflare Worker) ──> Cloudflare 1.1.1.1 ──> answer
   (profile with a random ID)        │ stores ID, second, domain, blocked; deleted after 24 h
App / website ──secret──> /logs ─────┘ matches domains against 186 tracker domains -> 103 companies
```

- A configuration profile sets the iPhone's encrypted DNS to our server. The URL holds a random ID; reading needs
  a secret that only your phone has (ID = SHA-256 of the secret), so the profile itself cannot read anything.
- Tracker list and matching come from our Android app (`engine/`), the same code on phone, website and server tests.
- Blocking: domains on your list (and their subdomains) get `0.0.0.0` / `::` answers.
- Per-app view: the iPhone's own App Privacy Report, read on the phone, never uploaded.
- Free: Cloudflare Workers + D1 free plan, Expo Go. No Mac, no paid Apple account.

## Honest limits

- **Our server and Cloudflare see every domain the phone looks up** (not page contents). That is the price of
  capture without an app-store VPN; a free Apple ID cannot sign a VPN/Network Extension.
- **No app names for live lookups.** DNS does not say which app asked; only the App Privacy Report import does.
- Lookups from devices on the iPhone's Personal Hotspot are mixed in. Apps with their own encrypted DNS or fixed IP
  addresses are not seen; iCloud Private Relay may send Safari's lookups around it (not tested).
- Blocking works by DNS, so it is not instant: connections an app already has open keep working, and a tracker
  hidden behind another name (CNAME) is not caught. The server re-reads your block list every 5 s and gives answers
  for tracker domains (blocked or not) a cache time of at most 10 s, so new lookups should get the blocked answer
  within about 15 s, and an unblock takes about as long. With NextDNS, NextDNS's own timing applies. On a real
  iPhone a page or app sometimes still loads until mobile data or Airplane Mode is turned off and on, because open
  connections and answers the phone already has stay; the app and website say so (about 30 s, then that tip).
- The tracker list is small (186 domains); a domain not on it counts as "not a tracker".
- **Free plan: about 12-20 phones in daily use** (estimate: 100,000 requests/day, an iPhone makes roughly 5-8k
  lookups a day). When the daily requests run out, phones with the profile cannot look up names until 00:00 UTC;
  removing the profile fixes it at once. Anyone can use the public server, so strangers count too.
- Anyone with your profile link can send lookups under your ID (noise) and test whether a domain is blocked for it.
  They cannot read your lookups or change your list.

The Android app was built before Hack Days Georgia 2026 by koiafk and LukaPh16, about half each.

## Who built what

- **Before the event:** the Android app (`app/`, `engine/`: Kotlin, local VPN, per app), by koiafk and LukaPh16,
  about half each. koiafk had no GitHub account then, so their work does not appear under their name in that history.
- **At Hack Days Georgia 2026** (`mobile/`, Expo app for iPhone and Android):
  - **Until Nov 28:**
    - **koiafk:** app screens, UI and design directions (`mobile/src/app`, `mobile/src/ui`, `mobile/src/theme`,
      `docs/design`): three designs, live data states, App Privacy Report import screen, Live screen, guided setup.
    - **Luka (LukaPh16):** capture (NextDNS logs, App Privacy Report import, tracker matching) in `mobile/src/capture`,
      and `tools/dns-probe`.
  - **From Nov 28 (roles swapped):**
    - **koiafk:** capture and backend (`mobile/src/capture`, `server/`, `tools/`, `app/`, `engine/`,
      `mobile/src/ui/SetupScreen.tsx`), and the Android/Samsung checks.
      Built the Mycelium DNS capturer that replaces the NextDNS setup on iPhone: the Cloudflare Worker and
      database server (`server/`), its deployment, the iPhone DNS profile, reading it in the app
      (`mobile/src/capture/server.ts`) and the new guided setup screen. Tested on Luka's iPhone together with Luka.
      Built the Mycelium website (`server/public/`): create ID, install the profile, live trackers, blocking
      (per domain, Block all trackers, Unblock all), and App Privacy Report import in the browser.
    - **Luka (LukaPh16):** app screens, UI and design (`mobile/src/app`, the rest of `mobile/src/ui`,
      `mobile/src/theme`, `docs/design`).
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
  is read on the phone and not sent anywhere.
- Stop: remove the profile in Settings > General > VPN & Device Management.

**Website (`server/public/`, served by the same Worker):** the same Mycelium server capture as above, from
Safari without the app, including hotspot devices' lookups (see above). The secret is kept in Safari's storage on
the phone and only sent in the `Authorization` header, to read your lookups and change your block list.
The website can block: per domain (tap a company), or **Block all trackers** (tracker domains seen in the last
24 h that are not blocked yet, up to the 500-domain list limit; it says how many fit and which failed).
**Unblock all** empties the list. The list is stored on the server as described above.
**Forget on this browser** removes the block list from the server first; if that fails it says so and keeps the
ID, because otherwise the profile would keep blocking with nobody able to change the list.
An App Privacy Report chosen on the page is read in the browser and never uploaded.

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
