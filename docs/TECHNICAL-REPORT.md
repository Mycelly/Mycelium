# Mycelium: technical report

Hack Days Georgia 2026 · Sat 28 Nov 2026, 23:05 · commit `6435465` · live Worker `1b0d1536` · repo `Mycelly/Mycelium`

**One line:** Mycelium shows which tracker companies an iPhone talks to, and blocks them by DNS — with Shield, every
tracker on our list is refused from its first lookup — with no app installed, no account and no paid Apple
developer account: a configuration profile points the phone's encrypted DNS at our own server on Cloudflare's free
plan, and the same data drives a website and an Expo Go app.

Every number below comes from this repository, tonight's test runs, or a linked document. We quote no
market-size figures and claim no user counts.

## 1. The problem

A phone asks a name server where `graph.facebook.com` is before any app can talk to Meta. That lookup is the
one place where tracking is visible without decrypting anything, and it exists on every app, including the ones
that never show a permission prompt. iOS has no user-facing way to see it:

- Apple added **App Privacy Report** (iOS 15.2+) precisely because apps contact third-party domains; it shows
  which apps contacted which domains, but only as a delayed, on-demand export
  ([Apple](https://support.apple.com/en-us/102188)).
- Seeing it **live and per phone** needs a DNS proxy or VPN, which on iOS is a **Network Extension**. Apple's
  capability table ticks "Network extensions" and "Personal VPN" only for paid memberships, so a free Apple ID
  cannot sign one ([Apple](https://developer.apple.com/help/account/reference/supported-capabilities-ios)).
- Android has no such wall: a local VPN can be built and sideloaded, which is how our Android app has worked
  since before the event.

Measured on one iPhone (Luka's, Sat 28 Nov, 24 h, first day of the service):

| Measurement | Value | Where it comes from |
|---|---|---|
| Lookups stored | 162 | `/logs`, app Overview "8 of 162" |
| Lookups to known trackers | 8 (≈5 %) | same |
| Tracker companies seen | 3 in the app, 4 on the website (different 24 h windows) | app + website |
| Apps contacting trackers | 11 of 29 apps | one imported App Privacy Report |
| Tracker domains we match | 187 domains, 103 companies (ads 88, analytics 85, fingerprinting 11, social 3) | `server/public/trackers.json`, counted tonight, test-locked to `engine/` |

Those are one phone, one day. They are the only usage numbers we claim.

## 2. What works today

| # | Feature | Evidence |
|---|---|---|
| 1 | **DNS capture on iPhone** via an unsigned configuration profile: every lookup, encrypted (DoH) to our Worker | **Tested on device** (Luka's iPhone: profile installed in Safari, 162 lookups in 24 h) |
| 2 | **Tracker matching** with the Android app's list and suffix walk (`a.b.x.com` → `b.x.com` → `x.com` → `com`, first hit wins) | **Automated tests only** (34 capture/parity tests; identical logic in `engine/`, `mobile/src/capture`, `server/public/lib.js`) |
| 3 | **Website** (`server/public/`): create an ID, install the profile in one tap, live dashboard, company cards, per-domain Block/Undo, Block all trackers, Unblock all, Forget, Shield | **Tested on device** (install + dashboard on Luka's iPhone; the website's Block blocked `api.mixpanel.com` on Luka's iPhone, Sat 28 Nov) |
| 4 | **Shield ("Block known trackers")**: one switch per ID that refuses every domain on our tracker list from its **first** lookup, with Allow exceptions | **Deployed** (17:27 UTC, live version `1b0d1536`), **automated tests only** (11 of the 69 server tests, incl. "from the first lookup" and "no extra D1 read per lookup"); a Shield-specific iPhone test is **not confirmed** |
| 5 | **Blocking at the DNS layer**: blocked names get `0.0.0.0` / `::`, tracker answers TTL-capped to 10 s | **Automated tests only** on the server (69 tests) + **live smoke test 21/21 tonight**; effective on device for **new** lookups |
| 6 | **Expo Go app** (SDK 58): Home, Live, Apps, Settings, two designs (Soft/Pixel), guided setup, block buttons, multiple devices | **Tested on device** (Luka's iPhone; live data, App Privacy Report import); some screens not yet retested after tonight's changes |
| 7 | **App Privacy Report import**, read on the phone and in the browser, never uploaded | **Tested on device** in the app; browser import **automated tests + headless Edge only** |
| 8 | **Android per-app capture** (local VPN, UID attribution) | **Tested on Android device** by the authors before the event; not retested today |
| 9 | **Live per-app attribution on iPhone** | **Not possible** with a free Apple ID (§7). Do not claim it |

## 3. Architecture

```mermaid
flowchart LR
  subgraph phone["iPhone: unmanaged, free Apple ID"]
    apps["Apps and Safari"]
    prof["DNS profile<br/>com.apple.dnsSettings.managed"]
    expo["Mycelium app<br/>Expo Go, SDK 58"]
    report["App Privacy Report<br/>.ndjson (stays on phone)"]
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
  report -.->|"apps only, never uploaded"| expo
```

- `POST /new` returns `{secret, id}` with `id = base32(SHA-256(secret))[:24]`. The profile carries only the id, so
  a leaked profile cannot read anything.
- Storage is one row per `(id, second, domain)`: A/AAAA/HTTPS for the same name in the same second is one row.
  Time to the second, domain, blocked flag. No IP, no query type, no answer, no app.
- Shield and its Allow exceptions live as reserved rows in the same table (`~shield`, `~allow:<domain>`). `~` can
  never appear in a domain, so the older `/blocks` calls (and the published app) cannot add, see, count or remove
  them, and they cost no extra D1 read: they arrive with the one block-list read.
- Hourly cron deletes rows older than 24 h.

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
   **before** the profile download): every tracker name is refused from its **first** lookup, so nothing has to be
   toggled afterwards. **Allow** / **Undo** per domain sits on the card and in the Apps view; **Forget** clears
   Shield and its exceptions first.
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
   in **1.2 s**, unblock in **0.1 s**, 40 concurrent lookups with **0 wrong, slowest 277 ms**. From the code, a
   *new* connection is refused within 5 s (list cache) + 10 s (TTL), so ~15 s worst case.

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

**What we store:** time to the second, domain, blocked flag, under a random 24-character ID, deleted after 24 h.
**Also stored, only if you use blocking:** your block list, the Shield switch and its Allow exceptions, kept until
you remove them (Forget or Unblock).
**What we do not store:** IP address, query type, DNS answers, app names, device names.
**What the user is told before installing:** our server and Cloudflare see every domain looked up; the block list
is kept until removed; how to remove the profile. That text is on the start screen, the install page, the profile
description, in the app's setup screen and in the README.

Design choices that carry the promise:

- **The profile cannot read data.** It holds `base32(SHA-256(secret))[:24]`; reading needs the secret, which stays
  in `expo-secure-store` or Safari storage. Tests assert that the profile carries only the ID, that the secret is
  never placed in a URL, and that `/logs` without the secret is 401 (server tests + live smoke test).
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
| We, the operators | can watch live requests while a phone is connected (Cloudflare request logs are off, nothing is retained); must say so, and we do |
| Cloudflare | sees IP + domain per request, as any host does |
| Stranger abusing the public endpoint | no per-IP rate limit; per-second de-duplication and the 24 h purge limit the damage, and the free-plan request cap is the hard stop |
| A user's own device data | hotspot devices' lookups are mixed in unless they get their own profile; the app says so |

Known gaps we do not paper over: any app with its own encrypted DNS or a hardcoded IP is invisible; a CNAME from
an unblocked name to a blocked one is not caught; **Shield refuses the 187 domains on our list, not "all
tracking"** — a tracker we do not list is not refused, and connections already open can continue until they close.

## 8. Test evidence

Run on Sat 28 Nov 2026, Windows 11, Node 22 (Cloudflare runtime via `wrangler dev` for the DNS paths).

| Suite | Result | How |
|---|---|---|
| Server + website tests (`server/test`, 69 tests) | **69/69 pass** (run 22:52) | `cd server; npm test` — node:sqlite stands in for D1, fake and real upstream |
| Shield (11 of those 69) | **pass**, incl. "refuses tracker names and subdomains from the first lookup", Allow lets a domain through while your own block list still wins, own host never refused, Forget clears the setting but not the list, **no extra D1 read per lookup**, old `/blocks` calls blind to the reserved rows, allow limit 500. Deployed 17:27 UTC; no Shield-specific iPhone test confirmed | same run |
| App capture + website parity (`mobile/src/capture/tests`, 34 tests) | **34/34 pass** (run 22:53) | `node --import ./src/capture/tests/register.mjs --test "src/capture/tests/*.test.ts"` |
| Live smoke test, live Worker version `1b0d1536` (after the 18:27 wait fix) | **21/21 pass** (run 23:00, 19:00 UTC) | `node tools/server-smoke.mjs https://mycelium-dns.mycelium-server.workers.dev` |
| DNS behaviour | A, AAAA, HTTPS, NXDOMAIN; oversized bodies refused; tracker TTLs capped (observed exactly 10 s this run, max-age matching); block and subdomain with mixed case and trailing dot → `0.0.0.0`; own host 409; **block applied in 1.2 s, unblock in 0.1 s**; **40 concurrent lookups, 0 wrong, slowest 277 ms** | same smoke test |
| Website (headless Edge at iPhone size, local `wrangler dev`) | create, install steps, live refresh, block one, Block all, Forget, report import, no console or CSP errors, no horizontal scroll at 390 px | recorded in `docs/STATUS-KOIAFK.md` |
| iPhone, real device | profile installed from Safari; 162 lookups in 24 h; app and website showed the same tracker counts; **the website's Block blocked `api.mixpanel.com`**; in one diagnostic run no new lookup of that name for **40 s** after the block | authors, with Luka |
| Android | pre-existing app built and run on device before the event; engine unit tests green at that time | `app/`, `engine/` |

**Not tested, and not claimed:** Shield specifically on a device (a Shield-on iPhone run is not confirmed — what is
confirmed is the website's manual block); why the 40 s run made no new lookup (connection reuse is likely, not
proven); live per-app attribution; Shield or manual blocking in iOS Safari beyond the one `api.mixpanel.com` block;
Mac setup; a second iPhone; the Expo update opening from a QR code without a laptop; type check on Windows (a known
case-only import error in the Pixel Home screen; the same code type-checks on Ubuntu).

## 9. Business case

The free tier is a demo, not a service: 100,000 Worker requests/day, 100,000 D1 rows written, 5M rows read, all
reset at 00:00 UTC ([Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/)). One phone
costs about 2–3 requests and 2 writes per stored lookup, so **about 12–20 phones in daily use** — an estimate from
our own measurements, not a measured user base. Over the cap, DNS stops for every profile until midnight, which is
why the demo runs on a prepared phone.

| Cost (list prices, not bills we have paid) | Amount | What it buys |
|---|---|---|
| Cloudflare Workers Paid | $5/month | 10 million requests/month included, then $0.30 per million; removes the midnight cliff |
| D1 beyond free | 50M rows written/month included, then $1.00 per million | 24 h history at scale |
| Apple Developer Program | $99/year | a real app: TestFlight, Network Extension, no 7-day expiry |
| Small VPS | ~€4/month | the v2 filter that can cut a connection |
| Domain | ~€10/year | trust, and a hostname that is not `workers.dev` |

The arithmetic, so it can be checked: one phone makes about 5,000 lookups a day and costs 2–3 Worker requests per
lookup, which is **300k–450k requests and ~150k D1 rows written per phone per month**. So the $5 plan's included
10M requests cover roughly **20–30 phones**, and beyond that a phone costs about **$0.10–0.15 in requests plus
$0.15 in writes**, i.e. ~$0.25–0.30/month at list prices. At a $2/month plan, 1,000 phones would be roughly
$2,000 in and $250–300 out (estimate). These are arithmetic on our own request accounting, not a measured fleet.


Who pays, in order of evidence we have: privacy-minded individuals (the demo audience), families (the device list
already exists), app developers checking what their build contacts before release (the report import), and
digital-rights funders for the self-hostable core. What we will not do: sell or share lookup data, or ship ads.

## 10. Funded roadmap

1. **$99 Apple Developer account (this week).** Ship the app to TestFlight under our own bundle ID; add an
   in-app DNS proxy (`NEDNSProxyProvider`) so blocking needs no server round trip and works offline; request the
   iOS 26 URL Filter entitlement, which is the only path to blocking a URL rather than a name.
2. **$5/month Workers Paid + D1.** Shield is already deployed and refusing listed trackers from the first lookup;
   this pays for it to keep answering at scale. Removes the midnight cliff and the daily-outage failure mode; the
   included 10M requests cover ~20–30 phones, after which a phone costs ~$0.10–0.15 (estimate, §9). Enough to run a
   pilot class, not a crowd.
3. **~€4/month VPS + the free WireGuard app.** Zero-tap blocking: the server is in the path, so a blocked domain
   can be dropped mid-connection, and the tunnel can be set to come back on demand. This is the only architecture
   that solves the open-socket problem without a paid extension.
4. **Per-app on iPhone, honestly.** Only with a paid account: a DNS proxy plus the App Privacy Report gives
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
- Everything is small enough to read and to self-host: one Worker, one table, one static site, one profile.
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
