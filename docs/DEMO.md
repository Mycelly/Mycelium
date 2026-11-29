# Mycelium: 3-minute demo

## Before judging (30 min ahead)
- iPhone: app open in Expo Go from the published update, profile installed and chosen (Settings > General >
  VPN & Device Management > DNS > "Mycelium DNS · xxxx"). Home shows real numbers. Do not install live on stage.
- An App Privacy Report saved in Files (Settings > Privacy & Security > App Privacy Report > Save App Activity).
- Laptop: website open, URL on a slide or as a QR code: https://mycelium-dns.mycelium-server.workers.dev
- Cloudflare dashboard > Workers & Pages > mycelium-dns > Metrics: requests used today (limit 100,000, resets 04:00
  Tbilisi). If it is above ~70,000, keep judges off the website and say why.
- Record a 60 s screen recording of Home, Live and Apps working (backup).
- Both phones charged; cellular data on (the profile works on cellular too).
- iPhone Personal Hotspot off (devices on it show up in Live and App check), laptop not tethered to the iPhone.

## Script (3:00)
**0:00 Problem (20 s).** "Your phone contacts dozens of tracking companies every hour, from apps you trust. You
can't see it. On Android we built a VPN app for this before the event; on iPhone that needs a paid developer
account. Mycelium does it on any iPhone, free, in two minutes."

**0:20 Home (30 s).** Show Home: "N tracker lookups of M today, K companies", the 24-hour chart, the company list.
Tap Google: its domains. "Everything here is real, from this phone, from the last 24 hours."

**0:50 Live (40 s).** Live tab. Switch to Instagram or a news site for 5 seconds, come back: the lookups appear at
once, trackers marked with the company. "This is the moment an app talks to Meta or Google."

**1:30 Per app (30 s).** Apps tab > choose the saved App Privacy Report (Luka's test on Sat: 11 of 29 apps
contacted trackers; read today's number off the screen). "Live
data can't say which app asked; the iPhone's own report can, and we read it on the phone, nothing is uploaded."

**2:00 Try it yourself (20 s).** Show the website QR: "No app needed: Safari, one profile, done. Remove it in
Settings when you're finished."

**2:20 How and honesty (25 s).** "The profile points the iPhone's encrypted DNS at our own server on Cloudflare's
free plan. It keeps time and domain for 24 hours under a random ID; only the secret on your phone can read it. Our
server and Cloudflare do see every domain, and we say that before you install."

**2:45 Close (15 s).** Blocking: only if Luka wired it and it passed the iPhone test, block one tracker domain and
show it as blocked; otherwise say "blocking is built and tested on the server; the button is being connected."
"Next: longer history and weekly reports, as an optional paid plan."

## Backup plan
| What fails | What you see | Do this |
|---|---|---|
| Venue Wi-Fi | Spinners, "Could not reach…" | Turn Wi-Fi off, use cellular. Nothing else changes. |
| No internet at all | Same | App: Settings > Demo mode (labelled "Demo data"), Apps tab with the saved report (works offline), then the recording. |
| Our server down or daily limit used up (Error 1027) | App "Not reachable"; **Safari and apps on the phone stop loading** | Settings > General > VPN & Device Management > Mycelium DNS > Remove Profile: the phone works again at once. Show demo mode + recording, explain the free-plan limit honestly. |
| A new deploy broke DNS | Same as above | koiafk: `cd server; npx wrangler rollback <previous version id>` (ids in docs/STATUS-KOIAFK.md). |
| Expo Go cannot load the update | Error in Expo Go | Laptop: `cd mobile; npx expo start`, scan the QR (same Wi-Fi). Or show only the website. |
| Live shows nothing new | Empty Live | Check Settings > General > VPN & Device Management > DNS: the app's "Mycelium DNS · xxxx" must be chosen (not the website's or NextDNS). |

## Likely questions, honest answers
- **Can you see my messages or pages?** No. Only domain names (like `graph.facebook.com`), never contents.
- **Who sees my lookups?** Our server and Cloudflare see every domain. The server stores time, domain and whether it
  was blocked for 24 hours (deleted by an hourly clean-up), under a random ID, without your IP address. Cloudflare
  sees your IP when the phone connects, like any website host. We as operators could watch live requests while
  connected; nothing else is kept.
- **Which app made a lookup?** Not for live data: DNS doesn't carry that. The App Privacy Report import does.
- **How do you decide what is a tracker?** A list of 186 tracker domains from 103 companies, from our Android app,
  matched by domain and parent domains. It is small: unknown trackers count as normal lookups.
- **Does blocking work?** Server: yes, unit-tested and tested on a local Cloudflare runtime (A, AAAA, HTTPS answers,
  subdomains, letter case, failures fall back to normal answers). Not yet tested on the iPhone. Limits: apps may keep
  an address they already looked up until it expires; trackers hidden behind another name (CNAME) are not caught.
- **How many users can it handle?** On the free plan about 12-20 phones in daily use (estimate: 100,000 requests a
  day; an iPhone makes roughly 5-8k lookups a day; one real measurement so far). When the requests run out, DNS stops
  for everyone until 00:00 UTC, so it's a demo, not a service yet. Paid Workers is $5/month for 10M requests.
- **What does a user cost at scale?** Estimate at Cloudflare list prices beyond the included amounts: about $0.20 per
  active phone per month (database writes ~$0.15, requests ~$0.06). Not measured on real users.
- **What if your server goes down?** Phones with the profile can't look up names until it's back or the profile is
  removed (removal is instant). Upstream resolver problems give a quick DNS failure (max 5 s) instead of hanging; a
  database problem does not affect DNS at all.
- **Why not a VPN app on iPhone?** A Network Extension can't be signed with a free Apple ID. The DNS profile is the
  free, system-wide option. Our notes say Apple marks manual install of this profile type as deprecated in iOS 27
  (it still installs today); the long-term route is a signed app.
- **Why trust you?** You shouldn't have to: the code is open, storage is minimal and short, and `server/` deploys to
  anyone's own free Cloudflare account in a few commands.
- **NextDNS / AdGuard already exist.** They are DNS filters with big lists. Mycelium explains who you talk to in
  plain language, per company and per app, and is free and self-hostable. NextDNS is in the app as a fallback.
- **Android?** The Android app (built before the event) is a per-app local VPN. The new app uses NextDNS on Android,
  because Android's Private DNS needs DNS-over-TLS, which Cloudflare Workers can't serve.

## Business model (ideas, not validated)
- Free: website and app, 24 hours of history. Optional paid plan (~$2/month): longer history, weekly report, more
  devices, curated block lists. Cost per phone is about $0.20/month (estimate above).
- Families: one dashboard for the family's devices, each with its own profile (the device list already exists).
- Developers: "what does my app contact?" checks for app makers before release, using the App Privacy Report import.
- Privacy and digital-rights grants for the open-source core.
- Never: selling or sharing lookup data. That would break the product's promise.
