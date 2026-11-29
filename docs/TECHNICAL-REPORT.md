# Mycelium: technical report

Hack Days Georgia 2026 · Sun 29 Nov 2026 · code `af78b30` · live Worker `1b0d1536` · repo `Mycelly/Mycelium`

**One line:** Mycelium shows which tracker companies an iPhone talks to, and blocks them by DNS — with Shield, every
tracker on our list is refused from its first lookup — with no app installed, no account and no paid Apple
developer account: a configuration profile points the phone's encrypted DNS at our own server on Cloudflare's free
plan. Each phone gets its own ID and its own profile; the website and the Expo Go app both read that ID's own logs
(they are separate IDs, not shared data).

Every number below comes from this repository, tonight's test runs, or a linked document. We quote no
market-size figures and claim no user counts.

## 1. The problem

A phone asks a name server where `graph.facebook.com` is before any app can talk to Meta. That lookup is the
one place where tracking is visible without decrypting anything, and it exists on every app, including the ones
that never show a permission prompt. iOS has no user-facing way to see it:

- Apple added **App Privacy Report** (iOS 15.2+) precisely because apps contact third-party domains; it shows
  which apps contacted which domains, but only as a delayed, on-demand export
  ([Apple](https://support.apple.com/en-us/102188)).
- Seeing it **live for this phone** does **not** need an app or a Network Extension: a DNS settings profile
  (`com.apple.dnsSettings.managed`) can point the phone's encrypted DNS at any DoH server, which is exactly what we
  do — an unsigned profile, installed by hand, on a free Apple ID.
- Seeing it **live per app** does need one. iOS never tells a DNS server which app asked, so attribution has to
  happen on the device, in a **Network Extension**. Apple's capability table ticks "Network extensions" and
  "Personal VPN" only for paid memberships ([Apple](https://developer.apple.com/help/account/reference/supported-capabilities-ios)),
  and the provider types are narrower than they look: **DNS proxy providers require supervised devices**
  ([TN3134](https://developer.apple.com/documentation/technotes/tn3134-network-extension-provider-deployment)), so
  the paid route has to be a **packet tunnel** VPN, which TN3134 allows on ordinary unsupervised phones (full-device;
  per-app mode is what needs a managed device).
- Android has no such wall: a local VPN can be built and sideloaded, which is how our Android app has worked
  since before the event.

Measured on one iPhone (Luka's, Sat 28 Nov, 24 h, first day of the service):

| Measurement | Value | Where it comes from |
|---|---|---|
| Lookups stored | 162 | `/logs` for the ID the app created ("8 of 162" in the app); **Shield was off for that ID** |
| Lookups to known trackers | 8 (≈5 %) | same |
| Tracker companies seen | 3 in the app's ID, 4 in the website's separate ID (different IDs, not the same logs) | app + website |
| Apps contacting trackers | 11 of 29 apps | one imported App Privacy Report |
| Tracker domains we match | 187 domains, 103 companies (ads 88, analytics 85, fingerprinting 11, social 3) | `server/public/trackers.json`, counted tonight, test-locked to `engine/` |

Those are one phone, one day, with Shield off for that ID — so they show what the phone does when nothing is
blocked. The Shield result is separate and later: §2 row 4. They are the only usage numbers we claim.

## 2. What works today

| # | Feature | Evidence |
|---|---|---|
| 1 | **DNS capture on iPhone** via an unsigned configuration profile: every lookup, encrypted (DoH) to our Worker | **Tested on device** (Luka's iPhone: profile installed in Safari, 162 lookups in 24 h) |
| 2 | **Tracker matching** with the Android app's list and suffix walk (`a.b.x.com` → `b.x.com` → `x.com` → `com`, first hit wins) | **Automated tests only** (39 capture/parity tests; identical logic in `engine/`, `mobile/src/capture`, `server/public/lib.js`) |
| 3 | **Website** (`server/public/`): create an ID, install the profile in one tap, live dashboard, company cards, per-domain Block/Undo, Block all trackers, Unblock all, Forget; Shield as its own row 4 | **Tested on device** for install, dashboard and one manual block (`api.mixpanel.com` on Luka's iPhone, Sat 28 Nov); **Shield is not part of that test** |
| 4 | **Shield ("Block known trackers")**: one switch per ID that refuses every listed tracker domain from its **first** lookup, with Allow exceptions | **Tested on device** (Sat 28 Nov ~23:40 Tbilisi, Luka's iPhone: with Shield on, `api.segment.io` failed to load, many tracker lookups were refused at once, apps worked in a short check) · deployed 17:27 UTC, live `1b0d1536` · 11 of the 70 server tests |
| 5 | **Blocking at the DNS layer**: blocked names get `0.0.0.0` / `::`, tracker answers TTL-capped to 10 s | **Automated tests only** on the server (70 tests) + **live smoke test 21/21 tonight**; effective on device for **new** lookups |
| 6 | **Expo Go app** (SDK 58): Home, Live, Apps, Settings, two designs (Soft/Pixel), guided setup, block buttons, **Block known trackers** with Allow/Undo and "Confirmed: N lookups refused", multiple devices; **takes the website's recovery key** (Setup > "Already use the Mycelium website? Use its recovery key") and then shows that ID's lookups | **Tested on device**: live data, App Privacy Report import, the website's recovery key accepted with that ID's lookups shown (commit `cebe121`). **The Shield switch, Allow/Undo and the refusal count are covered by tests only** (commit `af78b30`) — **not confirmed on a phone** yet; some screens not retested after tonight's changes |
| 7 | **App Privacy Report import**, read on the phone and in the browser; the website never uploads it, the app sends it only to a Jetson brain the user set up, on Analyze or Ask (plain HTTP, added Nov 29) | **Tested on device** in the app; browser import **automated tests + headless Edge only** |
| 8 | **Android per-app capture** (local VPN, UID attribution): the pre-event app in `app/` + `engine/`, and `android-clean/` (Kotlin + Compose rebuild, built today) | `app/`: **tested on device** before the event. `android-clean/`: **built today and ran on koiafk's Xiaomi 15T**; the later Network tab redesign has **no confirmed phone run**; engine tests passed in an earlier CI run today |
| 9 | **Live per-app attribution on iPhone** | **Not possible** with a free Apple ID (§7). Do not claim it |
| 10 | **Per-app on the paid roadmap**: a packet tunnel VPN plus the imported report, apps attached as "these apps contacted this company", never to a single live lookup | **Planned** (§10) |

## 3. Architecture

```mermaid
flowchart LR
  subgraph phone["iPhone: unmanaged, free Apple ID"]
    apps["Apps and Safari"]
    prof["DNS profile<br/>com.apple.dnsSettings.managed"]
    expo["Mycelium app<br/>Expo Go, SDK 58"]
    report["App Privacy Report<br/>.ndjson (read on phone)"]
  end

  subgraph cf["Cloudflare, free plan"]
    worker["Worker: DoH forwarder<br/>block list, Shield, TTL cap"]
    d1[("D1<br/>id, second, domain<br/>24 h, no IPs")]
    site["Website + /install page<br/>static assets"]
  end

  upstream["1.1.1.1<br/>upstream DoH"]

  apps -->|"DNS lookup"| prof
  prof -->|"DoH GET/POST<br/>/dns-query/ID"| worker
  worker -->|"forward"| upstream
  upstream -->|"answer"| worker
  worker -->|"answer, TTL max 10 s<br/>blocked: 0.0.0.0 / ::"| prof
  worker --- d1
  expo -->|"Bearer secret: /logs, /blocks, /shield"| worker
  site -->|"reads, blocks, Shield"| worker
  expo -.->|"import"| report
  report -.->|"apps only; to a Jetson only on Analyze/Ask"| expo
```

- `POST /new` returns `{secret, id}` with `id = base32(SHA-256(secret))[:24]`. The profile carries only the id, so
  a leaked profile cannot read anything.
- **The app and the website share data only when you connect them.** Each ID is created by whoever starts first, and
  the app keeps its own ID per device, so two IDs never see each other's data. In Setup the app can take the
  website's recovery key instead ("Already use the Mycelium website? Use its recovery key"); the key never leaves
  secure storage, and from then on both read that one ID's lookups, block list and Shield setting.
- Storage is one row per `(id, second, domain)`: A/AAAA/HTTPS for the same name in the same second is one row.
  Time to the second, domain, blocked flag. No IP, no query type, no answer, no app.
- Shield and its Allow exceptions live as reserved rows in the same table (`~shield`, `~allow:<domain>`). `~` can
  never appear in a domain, so the older `/blocks` calls (and the published app) cannot add, see, count or remove
  them, and they cost no extra D1 read: they arrive with the one block-list read.
- Hourly cron deletes rows older than 24 h. D1 counts each `DELETE` as a row written, so a stored lookup costs two
  rows written: one to store it, one to purge it ([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)).

## 4. How blocking works

**Two ways to refuse a name, one decision.** A name is refused when it is on the user's own list (Block, max 500
entries, a domain covers its subdomains) **or** when Shield is on, the name is on `server/public/trackers.json`,
and no Allow exception covers it. Allow exceptions (max 500) only override Shield — they never override the user's
own list. Our own host can never be refused.

Two deploys carry this section (UTC, Sat 28 Nov): Shield at **17:27**, the tracker wait fix at **18:27**; the live
version is `1b0d1536-ab2d-47d1-81f3-1b0aa6873a11`. Tonight's live test ran at 19:00 UTC, after both, so the numbers
it produced show the fixed behaviour.

1. **Shield off:** the user taps **Block** on a domain (website or app) → `POST /blocks {domain}` → a row in D1.
2. **Shield on** ("Block known trackers", one switch, on by default on the website's Start screen and saved
   **before** the profile download): every **listed** tracker name is refused from its **first** lookup, so a domain
   does not have to be blocked one by one first. **Allow** / **Undo** per domain sits on the card and in the Apps
   view; **Forget** clears Shield and its exceptions first. Refusing the *next* lookup is not the same as cutting
   what is already open: an app that holds a connection may need to reconnect before the block shows.
3. Each Worker isolate keeps a copy of that ID's list — the user's entries, `~shield`, the `~allow:` rows — for
   **5 s**. A change made through that isolate is live immediately (also in its fallback copy); other isolates pick
   it up on their next read. A failed read keeps the last good copy.
4. **The wait fix.** A non-tracker name waits at most **250 ms** for a fresh list read, hidden behind the upstream
   fetch. A **tracker** name now always waits up to **1500 ms**; before the 18:27 deploy it waited that long only
   when the isolate had never read a list, which could let a just-blocked tracker through during a refresh. Refused
   lookups are logged as `blocked`, which is what lets the page say "Confirmed: N lookups refused".
5. **Cache cap.** For a tracker name the Worker reads the upstream answer whole and caps **every** record TTL at
   **10 s** (OPT untouched, names skipped so compression stays valid), with `cache-control: max-age` at the lowest
   TTL. Upstream alone would allow minutes: measured `google-analytics.com` 251 s, `app-measurement.com` 231 s,
   `googletagmanager.com` 238 s.
6. **Refused answer:** A → `0.0.0.0`, AAAA → `::`, every other type → NOERROR with no records, TTL 10 s.
7. **Measured tonight** (live smoke test against the live Worker, version `1b0d1536`, a manual block): block applied
   in **1.2 s**, unblock in **0.1 s**, 40 concurrent lookups with **0 wrong, slowest 277 ms**. The "within 15 s"
   figure is **server-side reasoning** (5 s list cache + 10 s TTL), not what a person sees; on the iPhone the team
   measured a block **12 s to 2 min** before it showed on a reload.

**The honest limit.** DNS decides where the *next* connection goes; a socket that is already open keeps the address
it has. On Luka's iPhone the website blocked `api.mixpanel.com`, and in one diagnostic run the phone made no new
lookup for that name for **40 s** afterwards, with the block already stored on the server. **Connection reuse is
the likely cause, not a proven one**: the run shows that the phone did not ask again, not what the app did with the
socket it held. So we never promise "the page stops loading now" — the website, the app and the profile text all
say that new lookups and new connections are what change.

## 5. iPhone vs Android

| | Android (pre-existing app) | iPhone (this build) |
|---|---|---|
| Mechanism | local VPN, DNS-only, per-app via UID | configuration profile + DoH to our server |
| Needs paid account | no (sideload), Play Store yes | no |
| Sees | DNS lookups, tripwire SYNs, per-app byte totals | DNS lookups only |
| **Per app** | **yes** (connection owner uid; foreground fallback) | **no** — DNS carries no app identity; only the imported App Privacy Report has apps |
| Blocking | DNS answers in the tunnel, per app or everywhere | DNS answers from our server, per ID (one phone); optional Shield refuses every domain on our tracker list from its first lookup, with Allow exceptions |
| Bypasses | Private DNS hostname, app-level DoH, hardcoded IPs | app-level DoH, hardcoded IPs, CNAME to a blocked name, iCloud Private Relay (untested) |
| Other limits | one VPN at a time | one DNS profile at a time; hotspot devices' lookups get mixed in; manual DNS profile deprecated at **iOS 27** |
| Open connections after a block | the tunnel answers the next lookup; same socket problem | same: the next lookup is refused, an open socket is not. On device: 40 s with no new lookup after a block, connection reuse the likely cause (not proven) |

## 6. Every option we rejected

| Option | Why not | Source |
|---|---|---|
| Port the Android VPN to iOS | Network Extension cannot be signed with a free Apple ID | [Apple capability table](https://developer.apple.com/help/account/reference/supported-capabilities-ios) |
| A DNS proxy provider instead of a VPN (needs a paid account too) | DNS proxy providers run only on **supervised** devices; the packet tunnel VPN is the type allowed on ordinary phones (full-device mode; per-app mode needs a managed device) | [TN3134](https://developer.apple.com/documentation/technotes/tn3134-network-extension-provider-deployment) |
| Sideload our own filter app with a free account | 7-day certificate, 3 apps, and the Network Extension entitlement is not in a free profile; the extension will not start | same table |
| iOS 26 URL Filter (`NEURLFilterManager`) | paid team, entitlement Apple must approve, plus a PIR server and Bloom filter; reports blocked URLs only, never which app | [Apple](https://developer.apple.com/documentation/networkextension/neurlfiltermanager), [WWDC25 234](https://developer.apple.com/videos/play/wwdc2025/234/) |
| Safari content blocker | needs Xcode + an app + user enabling it; Safari and web views only; no per-app data | [Apple](https://developer.apple.com/documentation/safariservices/creating-a-content-blocker) |
| DNS profile keys (`OnDemandRules`, per-domain exceptions) | static file, no remote edit, cannot cut a connection; deprecated at iOS 27 | [DNSSettings](https://developer.apple.com/documentation/devicemanagement/dnssettings) |
| Screen Time "Limit Adult Websites / Never Allow" | hand-typed list, no API, reports nothing, web content only | [Apple](https://support.apple.com/guide/iphone/set-communication-limits-block-apps-content-iph3ff83f3b1/ios) |
| MDM / supervised device | requires erasing and supervising the phone; out of scope by the rules | [Apple](https://support.apple.com/guide/deployment/welcome/web) |
| iCloud Private Relay, HTTP Toolkit, mitmproxy, custom CA | rejected by the team: they decrypt or bypass, and break the privacy promise | — |
| AdGuard / NextDNS apps as the blocker | their lists, one VPN at a time, conflicts with our profile, still DNS-only | [NextDNS](https://nextdns.io) |
| App Store release this weekend | review time, paid account, and the product needs the profile anyway | — |
| TTL 0 / no-cache / NXDOMAIN instead of `0.0.0.0` | changes only the next lookup; open sockets are unaffected | our own measurements, §4 |
| WireGuard (free app) + our own filtering server | the right v2: kills existing flows, but needs a public UDP endpoint (Workers cannot host it) and money | [WireGuard iOS](https://apps.apple.com/us/app/wireguard/id1441195209) |

## 7. Privacy and security

**What we store:** time to the second, domain, blocked flag, under a random 24-character ID. Lookups are **kept for
24 h** (readable while they are there), then deleted by an hourly job.
**Also retained, only if you use blocking:** your block list, the Shield switch and its Allow exceptions — kept
until you remove them (Forget or Unblock), not 24 h.
**What we do not store:** IP address, query type, DNS answers, app names, device names.
**What the user is told before installing:** our server and Cloudflare see every domain looked up; the block list
is kept until removed; how to remove the profile. That text is on the start screen, the install page, the profile
description, in the app's setup screen and in the README.

Design choices that carry the promise:

- **The profile cannot read data.** It holds `base32(SHA-256(secret))[:24]`; reading needs the secret, which stays
  in `expo-secure-store` or Safari storage. Tests assert that the profile carries only the ID, that the secret is
  never placed in a URL, and that `/logs` without the secret is 401 (server tests + live smoke test).
- **One key, one ID.** The app and the website see the same data only when the app is given the website's recovery
  key; that key is the only link, it stays in secure storage, and it is never put in a URL (tested). "Remove key"
  ends the link on the phone, and the website keeps its own lists.
- **Transport** is DoH over TLS for capture and `Authorization: Bearer` for reads and blocks. The website ships a
  strict CSP (`default-src 'self'`, no inline script, no outside asset) and the install page is stricter still
  (`default-src 'none'`); both are asserted by tests.
- **Storage of reports**: an imported App Privacy Report is parsed on the device or in the browser and never
  uploaded (tested: the page's only requests are the tracker list, logs and blocks).
- **No faked blocking**: only live sources can block (Mycelium server, NextDNS); demo data throws
  "Demo data: nothing can be blocked."
- **Failure modes are safe**: a D1 failure does not stop DNS; a slow block-list read falls back to the last good
  copy; an unparsable upstream answer is passed through untouched; a stuck upstream gives SERVFAIL within 5 s
  rather than hanging the phone.

| Threat | Reality |
|---|---|
| Someone gets the profile link | can send lookups under that ID and test whether a domain is blocked; cannot read logs or change the list |
| Someone gets the secret | full access to that ID's logs and block list; mitigations: secure storage only, Reset ID and Forget |
| We, the operators | hold the Cloudflare account, so we can read what is stored: the last 24 h of lookups and every ID's block list and Shield setting. We can also watch live requests while a phone is connected (Cloudflare's own request logs are off). We say this; it is the strongest argument for self-hosting |
| Cloudflare | sees IP + domain per request, as any host does |
| Stranger abusing the public endpoint | no per-IP rate limit; per-second de-duplication and the 24 h purge limit the damage, and the free-plan request cap is the hard stop |
| A user's own device data | hotspot devices' lookups are mixed in unless they get their own profile; the app says so |

Known gaps we do not paper over: any app with its own encrypted DNS or a hardcoded IP is invisible; a CNAME from
an unblocked name to a blocked one is not caught; **Shield refuses the 187 domains on our list, not "all
tracking"** — a tracker we do not list is not refused, and connections already open can continue until they close.

## 8. Test evidence

Run on Sun 29 Nov 2026, Windows 11, Node 22 (Cloudflare runtime via `wrangler dev` for the DNS paths).

| Suite | Result | How |
|---|---|---|
| Server + website tests (`server/test`, 70 tests) | **70/70 pass** (rerun 00:0x) | `cd server; npm test` — node:sqlite stands in for D1, fake and real upstream |
| Shield (11 of those 70) | **pass**, incl. "refuses tracker names and subdomains from the first lookup", Allow lets a domain through while your own block list still wins, own host never refused, Forget clears the setting but not the list, **no extra D1 read per lookup**, old `/blocks` calls blind to the reserved rows, allow limit 500. Deployed 17:27 UTC | same run |
| App + UI tests (55: 39 capture/parity, 16 UI) | **55/55 pass** (rerun 00:0x) | `cd mobile; node --import ./src/capture/tests/register.mjs --test "src/ui/tests/*.test.ts" "src/capture/tests/*.test.ts"` |
| Live smoke test, live Worker version `1b0d1536` (after the 18:27 wait fix) | **21/21 pass** (run 23:00, 19:00 UTC) | `node tools/server-smoke.mjs https://mycelium-dns.mycelium-server.workers.dev` |
| DNS behaviour | A, AAAA, HTTPS, NXDOMAIN; oversized bodies refused; tracker TTLs capped (observed exactly 10 s this run, max-age matching); block and subdomain with mixed case and trailing dot → `0.0.0.0`; own host 409; **block applied in 1.2 s, unblock in 0.1 s**; **40 concurrent lookups, 0 wrong, slowest 277 ms** | same smoke test |
| Website (headless Edge at iPhone size, local `wrangler dev`) | create, install steps, live refresh, block one, Block all, Forget, report import, no console or CSP errors, no horizontal scroll at 390 px | recorded in `docs/STATUS-KOIAFK.md` |
| iPhone, real device | profile installed from Safari; 162 lookups in 24 h on the app's own ID, **Shield off**; the website's Block blocked `api.mixpanel.com` (a separate ID, same phone); no new lookup of that name for **40 s** in one diagnostic run | authors, with Luka |
| iPhone, Shield on (~23:40 Tbilisi) | `api.segment.io` failed to load, **many tracker lookups refused at once**, apps worked in a short check | Luka, with koiafk |
| iPhone, recovery key | the app took the website's recovery key and showed that ID's lookups (commit `cebe121`) | Luka |
| App, Shield screens (commit `af78b30`) | Shield switch, Allow/Undo and "Confirmed: N lookups refused" exist in the app and are covered by the 16 UI tests — **not yet confirmed on a phone** | `mobile/src/ui/tests/blocking.test.ts` |
| Android | `app/` + `engine/`: built and run on device before the event. `android-clean/`: built today, ran on koiafk's Xiaomi 15T; the later Network tab redesign has no confirmed phone run | `app/`, `engine/`, `android-clean/` |

**Not tested, and not claimed:** the app's Shield switch, Allow/Undo and refusal count on a phone (tests only); why
the 40 s run made no new lookup (connection reuse is likely, not proven); live per-app attribution; Mac setup; a
second iPhone; type check on Windows (a known case-only import error in the Pixel Home screen; the same code
type-checks on Ubuntu).

**Confirmed separately:** the app opened from the published Expo update without a laptop earlier today, before the
later changes. Everything after that build still needs the QR-code or update path once more.

## 9. Business case

The free tier is a demo, not a service: 100,000 Worker requests/day, 100,000 D1 rows written, 5M rows read, all
reset at 00:00 UTC ([Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/)). At 5–8k
requests per phone per day that is **~10–19 phones in daily use** (`docs/STATUS-KOIAFK.md`; README's simpler estimate
is 12–20) — from our own measurements, not a measured user base. The write limit alone would allow about 17–25 phones
(100k ÷ 4–6k writes a phone a day, see below), so **requests are the binding limit**. Over the cap, DNS keeps answering
from the Worker but D1 refuses the write, and the daily request cap stops DNS for every profile until midnight —
which is why the demo runs on a prepared phone.

| Cost (list prices, not bills we have paid) | Amount | What it buys |
|---|---|---|
| Cloudflare Workers Paid | $5/month | 10 million requests/month included, then $0.30 per million; removes the midnight cliff |
| D1 beyond free | 50M rows written/month included, then $1.00 per million (a delete counts as a write) | 24 h history at scale |
| Apple Developer Program | $99/year | a real app: TestFlight, Network Extension, no 7-day expiry |
| Small VPS | ~€4/month | the v2 filter that can cut a connection |
| Domain | ~€10/year | trust, and a hostname that is not `workers.dev` |

The arithmetic, so it can be checked. **One iPhone makes roughly 5–8k requests a day** — each DNS query the phone
sends is one Worker request; an assumption taken from the README and `server/README.md`, not a fleet measurement.
That is **150k–240k requests per phone per month**. Rows stored are fewer than requests: storage keeps one row per
(second, domain), so A, AAAA and HTTPS for the same name in the same second collapse into one — about **2–3k rows a
day, 60k–90k a month** per phone. **Rows written are double that**, because the hourly cron deletes every row after
24 h and D1 counts `DELETE` as a write: "Write operations include `INSERT`, `UPDATE`, and `DELETE`"
([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)). So one stored lookup costs **two rows
written**: **120k–180k rows written per phone per month**.

- Free plan, 100,000 requests a day: **~10–19 phones** in daily use — `docs/STATUS-KOIAFK.md`'s planning number, lower
  than the plain 100k ÷ 5–8k = 12–20 because the 10 s tracker cap makes a tracker name cost more than one request.
- Free plan writes: 100k ÷ 4–6k writes a phone a day = **17–25 phones**, so the request limit binds first.
- $5/month plan, 10M requests included per month: 10M ÷ 150k–240k = **≈ 42–66 phones**.
- 1,000 phones: 150M–240M requests a month, so 140M–230M over the included 10M at $0.30/M = **$42–69** in requests,
  plus the $5 base. Rows written are 120M–180M a month, i.e. **70M–130M over the included 50M at $1.00/M = $70–130**.
  Total ≈ **$117–204/month, about $0.12–0.20 per phone**, at list prices.
- At a $2/month plan that is ~$2,000 in against ~$117–204 out for 1,000 phones (estimate, arithmetic not a fleet).

Writes, not requests, are the larger half of that bill, because every row is paid for twice. The cheapest lever is
therefore retention or fewer stored rows, not request trimming: each day cut from the 24 h window removes a day of
delete-writes too.

These are arithmetic on our own request accounting, not a measured fleet.


Who pays, in order of evidence we have: privacy-minded individuals (the demo audience), families (the device list
already exists), app developers checking what their build contacts before release (the report import), and
digital-rights funders for the self-hostable core. What we will not do: sell or share lookup data, or ship ads.

## 10. Funded roadmap

1. **$99 Apple Developer account (this week).** Ship the app to TestFlight under our own bundle ID; add an
   in-app **packet tunnel VPN** (`NEPacketTunnelProvider` — allowed on unsupervised phones; a DNS proxy provider
   would require supervised devices, TN3134) so blocking needs no server round trip and works offline; request the
   iOS 26 URL Filter entitlement, which is the only path to blocking a URL rather than a name.
2. **$5/month Workers Paid + D1.** Shield is already deployed and refusing listed trackers from the first lookup;
   this pays for it to keep answering at scale. Removes the midnight cliff and the daily-outage failure mode; the
   included 10M requests cover **≈ 42–66 phones** at 5–8k requests a phone a day, after which a phone costs
   ~$0.12–0.20 (estimate, §9). Enough to run a pilot class, not a crowd.
3. **~€4/month VPS + the free WireGuard app.** Zero-tap blocking: the server is in the path, so a blocked domain
   can be dropped mid-connection, and the tunnel can be set to come back on demand. This is the only architecture
   that solves the open-socket problem without a paid extension.
4. **Per-app on iPhone, honestly.** Only with a paid account, and with a **packet tunnel VPN** (a DNS proxy
   provider would need supervised devices, TN3134): the tunnel's DNS answers plus the App Privacy Report give
   "these apps contacted this company" (report) and "this phone contacted this company now" (live), never
   a per-lookup app name. Say so in the product.
5. **Grants and universities.** Self-hosting is already documented; a course or newsroom can run its own Worker
   in an afternoon, which is also the cheapest way to prove the model beyond our own phones.

Risks that would change the plan: iOS 27 deprecates manually installed DNS profiles (our profile type), so the
signed app in step 1 is not optional long-term; free-tier abuse of a public endpoint; and the trust problem —
solved only by self-hosting and by keeping less data than anyone expects us to.

## 11. Why this can win

- It runs on a real iPhone, today, with no paid account — the constraint that stopped the obvious solution.
- Shield turns "block what you already saw" into "refuse the whole list from the first lookup", one switch, with
  Allow exceptions when something breaks — and it needs no extra D1 read, no migration and no new app version.
- It is honest in the places judges usually catch teams: what we see, who else sees it, what blocking cannot do.
  The 40 s result on the iPhone is in the report as "likely connection reuse, not proven", next to the block that
  did work.
- The same tracker list and matching run on Android, on the website and on the server, and a test fails if they
  drift apart.
- Everything is small enough to read and to self-host: one Worker, two tables (lookups, blocks), one static site, one profile.
- The limits are written down next to the claims, and our research says plainly which problems money would solve
  and which one no amount of money solves (per-app, live, on iOS).

## 12. Appendix: paths

```
server/            Worker: DoH, /logs, /blocks, /shield, profile, install page, website
server/public/     website, tracker list (187 domains), lib.js (shared matching)
mobile/            Expo Go app (SDK 58), capture, UI, tests
engine/ app/       Android app and engine (pre-event)
docs/IOS-RESEARCH.md      iPhone options, sources, limits
tools/server-smoke.mjs    live check, 21 assertions
```
