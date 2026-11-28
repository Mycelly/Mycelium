# Mycelium: technical report

Hack Days Georgia 2026 · Sat 28 Nov 2026, 22:20 · repo `Mycelly/Mycelium`

**One line:** Mycelium shows which tracker companies an iPhone talks to, and can block them, with no app
installed, no account, and no paid Apple developer account: a configuration profile points the phone's encrypted
DNS at our own server on Cloudflare's free plan, and the same data drives a website and an Expo Go app.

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
| 3 | **Website** (`server/public/`): create an ID, install the profile in one tap, live dashboard, company cards, per-domain Block/Undo, Block all trackers, Unblock all, Forget | **Tested on device** for install + dashboard; blocking **tested on device** by the authors, website-side blocking in headless Edge only |
| 4 | **Blocking at the DNS layer**: blocked names get `0.0.0.0` / `::`, TTL 10 s; new lookups blocked in ~0.1 s server-side | **Automated tests only** on the server (58 tests) + **live smoke test 21/21 tonight**; effective on device **only after the phone reconnects** |
| 5 | **Expo Go app** (SDK 58): Home, Live, Apps, Settings, two designs (Soft/Pixel), guided setup, block buttons, multiple devices | **Tested on device** (Luka's iPhone; live data, App Privacy Report import); some screens not yet retested after tonight's changes |
| 6 | **App Privacy Report import**, read on the phone and in the browser, never uploaded | **Tested on device** in the app; browser import **automated tests + headless Edge only** |
| 7 | **Android per-app capture** (local VPN, UID attribution) | **Tested on Android device** by the authors before the event; not retested today |
| 8 | **One-tap Reconnect** (Shortcut that drops connections after a block) | **Planned** — prototype + test plan in `docs/IOS-RESEARCH.md` §7, `experiments/ios/`. Not tested yet |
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
    worker["Worker: DoH forwarder<br/>block list, TTL cap"]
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
  expo -->|"Bearer secret: /logs, /blocks"| worker
  site -->|"reads, blocks"| worker
  expo -.->|"import"| report
  report -.->|"apps only, never uploaded"| expo
```

- `POST /new` returns `{secret, id}` with `id = base32(SHA-256(secret))[:24]`. The profile carries only the id, so
  a leaked profile cannot read anything.
- Storage is one row per `(id, second, domain)`: A/AAAA/HTTPS for the same name in the same second is one row.
  Time to the second, domain, blocked flag. No IP, no query type, no answer, no app.
- Hourly cron deletes rows older than 24 h.

## 4. How blocking works

1. User taps **Block** on a domain (website or app) → `POST /blocks {domain}` with the secret → row in D1,
   max 500 per ID, a domain covers its subdomains.
2. Each Worker isolate keeps a copy of that ID's list for **5 s**; a change made through that isolate is live
   immediately. Other isolates pick it up on their next read. A failed read keeps the last good copy.
3. For a tracker name the Worker reads the upstream answer whole and caps **every** record TTL at **10 s**
   (OPT untouched, names skipped so compression stays valid), and sets `cache-control: max-age` to the lowest TTL.
   So the phone cannot keep an answer for four minutes, which is what upstream TTLs would allow: measured today
   `google-analytics.com` 251 s, `app-measurement.com` 231 s, `googletagmanager.com` 238 s.
4. Blocked: A → `0.0.0.0`, AAAA → `::`, every other type → NOERROR with no records, TTL 10 s. Our own host can
   never be blocked.
5. Latency to a *new* connection: 5 s list cache + 10 s TTL ≈ **15 s worst case**. Measured tonight: block applied
   in **0.1 s**, unblock in **2.3 s** (smoke test, live server).

**The honest limit.** DNS decides where the *next* connection goes. An app that already has a socket open keeps
using the address it has, so the block bites only when it reconnects, which on an iPhone sometimes needs mobile
data or Airplane Mode off and on. We do not hide this: the website, the app and the profile text all say it.
Tonight's research (`docs/IOS-RESEARCH.md`) concludes there is no free, no-toggle fix on an unmanaged iPhone,
because tearing down an existing connection requires being in the data path (paid Network Extension) or a tunnel
to a server we run.

## 5. iPhone vs Android

| | Android (pre-existing app) | iPhone (this build) |
|---|---|---|
| Mechanism | local VPN, DNS-only, per-app via UID | configuration profile + DoH to our server |
| Needs paid account | no (sideload), Play Store yes | no |
| Sees | DNS lookups, tripwire SYNs, per-app byte totals | DNS lookups only |
| **Per app** | **yes** (connection owner uid; foreground fallback) | **no** — DNS carries no app identity; only the imported App Privacy Report has apps |
| Blocking | DNS answers in the tunnel, per app or everywhere | DNS answers from our server, per ID (one phone) |
| Bypasses | Private DNS hostname, app-level DoH, hardcoded IPs | app-level DoH, hardcoded IPs, CNAME to a blocked name, iCloud Private Relay (untested) |
| Other limits | one VPN at a time | one DNS profile at a time; hotspot devices' lookups get mixed in; manual DNS profile deprecated at **iOS 27** |
| Open connections after a block | tunnel answers next lookup; same socket problem | same socket problem; needs a reconnect |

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
| One-tap Shortcut / personal automation | works, but it is a user action or a Shortcut: documented, not claimed as automatic | `docs/IOS-RESEARCH.md` §2, §10 |

## 7. Privacy and security

**What we store:** time to the second, domain, blocked flag, under a random 24-character ID, deleted after 24 h.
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
an unblocked name to a blocked one is not caught; the tracker list is 187 domains, so unknown trackers look normal.

## 8. Test evidence

Run on Sat 28 Nov 2026, Windows 11, Node 22 (Cloudflare runtime via `wrangler dev` for the DNS paths).

| Suite | Result | How |
|---|---|---|
| Server (`server/test`, 58 tests) | **58/58 pass** (run 22:0x tonight) | `cd server; npm test` — node:sqlite stands in for D1, fake and real upstream |
| App capture + website parity (`mobile/src/capture/tests`, 34 tests) | **34/34 pass** (run tonight) | `node --import ./src/capture/tests/register.mjs --test "src/capture/tests/*.test.ts"` |
| Live smoke test against the deployed Worker | **21/21 pass** (run tonight) | `node tools/server-smoke.mjs https://mycelium-dns.mycelium-server.workers.dev` |
| DNS behaviour | A, AAAA, HTTPS, NXDOMAIN; oversized bodies refused; tracker TTLs capped (1–10 s observed); block and subdomain with mixed case and trailing dot → `0.0.0.0`; own host 409; **40 concurrent lookups, 0 wrong, slowest 265 ms**; unblock restores the real answer | same smoke test |
| Website (headless Edge at iPhone size, local `wrangler dev`) | create, install steps, live refresh "4 of 6 lookups went to trackers", block one, Block all, Forget, report import, no console or CSP errors, no horizontal scroll at 390 px | recorded in `docs/STATUS-KOIAFK.md` |
| iPhone, real device | profile installed from Safari; 162 lookups in 24 h; app and website showed the same tracker counts; blocking applied to new lookups, sometimes only after toggling mobile data | authors, with Luka |
| Android | pre-existing app built and run on device before the event; engine unit tests green at that time | `app/`, `engine/` |

**Not tested, and not claimed:** the Reconnect Shortcut on a device; live per-app attribution; blocking in iOS
Safari for the website's own Block button (headless only); Mac setup; a second iPhone; the Expo update opening
from a QR code without a laptop; type check on Windows (a known case-only import error in the Pixel Home screen;
the same code type-checks on Ubuntu).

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
2. **$5/month Workers Paid + D1.** Removes the midnight cliff and the daily-outage failure mode; the included 10M
   requests cover ~20–30 phones, after which a phone costs ~$0.10–0.15 (estimate, §9). Enough to run a pilot class,
   not a crowd.
3. **~€4/month VPS + the free WireGuard app.** Zero-toggle blocking: the server is in the path, so a blocked
   domain can be dropped mid-connection; the app's Shortcuts actions give a one-tap "reconnect". This is the only
   architecture that solves the open-socket problem without a paid extension.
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
- It is honest in the places judges usually catch teams: what we see, who else sees it, what blocking cannot do.
- The same tracker list and matching run on Android, on the website and on the server, and a test fails if they
  drift apart.
- Everything is small enough to read and to self-host: one Worker, one table, one static site, one profile.
- The limits are written down next to the claims, and tonight's research says plainly which two problems money
  would solve and which one no amount of money solves (per-app, live, on iOS).

## 12. Appendix: paths

```
server/            Worker: DoH, /logs, /blocks, profile, install page, website
server/public/     website, tracker list (187 domains), lib.js (shared matching)
mobile/            Expo Go app (SDK 58), capture, UI, tests
engine/ app/       Android app and engine (pre-event)
docs/IOS-RESEARCH.md      iPhone options, sources, test plan
experiments/ios/          Reconnect prototype (not tested)
tools/server-smoke.mjs    live check, 21 assertions
```
