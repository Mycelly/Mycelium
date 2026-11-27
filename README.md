# Mycelium

The Android app was built before Hack Days Georgia 2026 by LukaPh16.

## Who built what

- **Before the event:** the Android app (`app/`, `engine/`: Kotlin, local VPN, per app), by LukaPh16.
- **At Hack Days Georgia 2026** (`mobile/`, Expo app for iPhone and Android):
  - **Until Nov 28:**
    - **koiafk:** app screens, UI and design directions (`mobile/src/app`, `mobile/src/ui`, `mobile/src/theme`,
      `docs/design`): three designs, live data states, App Privacy Report import screen, Live screen, guided setup.
    - **Luka (LukaPh16):** capture (NextDNS logs, App Privacy Report import, tracker matching) in `mobile/src/capture`,
      and `tools/dns-probe`.
  - **From Nov 28 (roles swapped):**
    - **koiafk:** capture and backend (`mobile/src/capture`, `server/`, `tools/`, `app/`, `engine/`,
      `mobile/src/ui/SetupScreen.tsx`), and the Android/Samsung checks.
    - **Luka (LukaPh16):** app screens, UI and design (`mobile/src/app`, the rest of `mobile/src/ui`,
      `mobile/src/theme`, `docs/design`).
- Task lists: [docs/TASKS-KOIAFK.md](docs/TASKS-KOIAFK.md), [docs/TASKS-LUKA.md](docs/TASKS-LUKA.md).

Mycelium shows which domains and trackers your phone contacts. No account, no analytics, no server of ours.

## Where your data goes

**Android app (works):**
- On device: capture (local VPN, per app), tracker matching, stats, anomalies, template chatbot. Logs stay in a local database.
- Sent elsewhere: DNS lookups of watched apps are forwarded to the network's DNS server (1.1.1.1 if none),
  as they would be without Mycelium. Optional, only when you ask: AI analysis with your own key (OpenRouter or
  Anthropic), sending only the facts you were shown first. Optional, off by default: location rounded to ~11 km
  to Open-Meteo for the weather.

**iPhone app (`mobile/`, in progress):**
- Sent elsewhere: with live capture, all your phone's DNS lookups go to NextDNS (a third-party service), which keeps
  the log. The app reads that log from the NextDNS API with your API key. NextDNS does not see which app made a lookup.
- On device: the API key (secure storage), tracker matching and stats. An imported App Privacy Report is read on the phone.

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
