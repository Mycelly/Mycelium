# iOS research: cutting connections, and seeing apps

Saturday Nov 28 2026, 21:10. Scope: every legitimate way around the two iPhone problems, with official sources.
Nothing here is claimed to work until it is tested on Luka's iPhone (§7).

## 0. Bottom line

1. **Blocking an already-visited domain.** Nothing Apple allows can close an app's open connections from the
   website. The only 1-tap fix that exists tonight is an Apple Shortcut that flips Airplane Mode off/on, opened
   from a `shortcuts://` link on our page. 2 actions, ~1 minute to build, no account, no app. **Verdict: prototype
   it** (`experiments/ios/`). Everything better (WireGuard tunnel restart, URL filter) needs a server or a paid
   Apple account and cannot be tested by 23:00.
2. **Live per-app view.** There is no legitimate way on an unmanaged iPhone with a free Apple ID. Every
   system-wide filter is a Network Extension (paid membership only, official capability table) and even iOS 26's
   new URL Filter needs a paid team, an entitlement Apple must approve, and a PIR server. **Verdict: not
   achievable tonight; do not claim it.** Closest honest answers: App Privacy Report import (already built), or
   the untested "open-app timeline" correlation in §5.3.

Why problem 1 exists at all, in one line: DNS decides where a *new* connection goes; it cannot cut a socket that
is already open, and an app that already has an IP keeps using it. Our server already caps tracker answers at
10 s TTL and re-reads the block list every 5 s, so DNS itself is as fast as DNS can be. The rest is the open socket.

## 1. Options table

Setup time is for one phone, end to end, estimated.

| # | Option | Solves | Requirements | Setup | Source | Verdict |
|---|---|---|---|---|---|---|
| 1 | Shortcut: Set Airplane Mode on → Wait 2 s → off, opened by `shortcuts://run-shortcut?name=…` link | 1 | iPhone, Shortcuts app (built in), one tap per block | ~1 min + 1 tap per use | [Shortcuts URL scheme](https://support.apple.com/guide/shortcuts/run-a-shortcut-from-a-url-apd624386f42/ios) · [Set Airplane Mode action](https://www.shortcutactions.com/actions/set-airplane-mode) | **Best available. Prototype now** |
| 2 | Same shortcut but Set Wi-Fi off/on, or Set Cellular Data off/on | 1 | as above; only covers the radio in use | ~1 min | [Set Cellular Data action](https://docs.scpl.dev/actions/setcellulardata) | Variant, keeps the other radio up |
| 3 | DNS profile keys (`OnDemandRules`, `InterfaceTypeMatch`, `SSIDMatch`, per-domain exceptions) | neither | none | profile rebuilt + reinstall per change | [DNSSettings](https://developer.apple.com/documentation/devicemanagement/dnssettings) · [OnDemandRulesElement](https://developer.apple.com/documentation/devicemanagement/dnssettings/ondemandruleselement) | **No.** Static file, cannot be changed remotely, cannot cut connections. Also deprecated at iOS 27 (use `com.apple.configuration.network.dns-settings`) |
| 4 | TTL 0 / no-cache answers from our Worker | 1 (partly) | server change | ~30 min + deploy | RFC 1035 §3.2.1; our current cap is 10 s ([server/README.md](../server/README.md)) | Already effectively done; helps new lookups only, not open sockets |
| 5 | Safari content blocker (SFContentBlockerManager) | neither | Mac + Xcode, an app + blocker extension, sideload or App Store, user enables it in Settings; ~150k rules (Apple TSI figure, not in the API docs) | 2-4 h + 7-day re-sign if sideloaded | [Creating a content blocker](https://developer.apple.com/documentation/safariservices/creating-a-content-blocker) | **No.** Safari and web views only; apps unaffected; cannot report per app |
| 6 | iOS 26 URL Filter (`NEURLFilterManager` / `NEURLFilterControlProvider`) | 1 (system-wide, URL level) | Paid team + `…networkextension.url-filter-provider` entitlement approved by Apple + PIR server + Bloom filter + an installed app; iOS 26 | days-weeks | [NEURLFilterManager](https://developer.apple.com/documentation/networkextension/neurlfiltermanager) · [WWDC25 session 234](https://developer.apple.com/videos/play/wwdc2025/234/) | **No.** Best long-term answer to blocking; not per-app telemetry; needs money and an entitlement |
| 7 | Free-account sideloading (AltStore/SideStore/Sideloadly) of our own VPN/filter app | 1, maybe 2 | Windows or Mac, Apple ID, 7-day certificate, 3 apps max; needs the Network Extension entitlement | 1-2 h, then re-sign weekly | [Supported capabilities (iOS)](https://developer.apple.com/help/account/reference/supported-capabilities-ios) | **No.** "Network extensions" and "Personal VPN" are ticked only for paid ADP/ADEP; free team column is empty |
| 8 | WireGuard (free App Store app) tunnel to our own filtering server | 1 (+ DNS capture we already have) | A public UDP endpoint (VPS or cloud free tier), our filter logic, a tunnel config | 1-2 h + account | [WireGuard iOS](https://apps.apple.com/us/app/wireguard/id1441195209) · [wireguard-apple](https://github.com/WireGuard/wireguard-apple) | **Best v2, not tonight.** Toggling the tunnel really does cut open connections, and the app has Shortcuts actions + on-demand |
| 9 | AdGuard / NextDNS app (free App Store local VPN / DNS) | 1 (their list, not ours) | their app, their rules; AdGuard free cannot take a live list from us without Pro custom filters | 10-20 min | [nextdns.io](https://nextdns.io) · [adguard.com](https://adguard.com) | **No for our block list.** One VPN at a time; also conflicts with our DNS profile |
| 10 | Foreground-app timeline from Shortcuts "Open App" automations, joined with DNS times | 2 (a guess, labelled) | 1 automation per app + a POST endpoint; "Ask Before Running" off | 5 min per app | [Personal automations](https://support.apple.com/guide/shortcuts/apd602971e63/ios) | **Maybe, untested.** Only honest per-app signal available without money; correlation, not proof |
| 11 | App Privacy Report import | 2 (delayed, official) | user turns it on, shares the file | already built | [About App Privacy Report](https://support.apple.com/en-us/102188) | **Keep.** The only per-app data Apple gives us for free; not live |
| 12 | iCloud Private Relay, HTTP Toolkit, mitmproxy, custom CA | — | — | — | — | **Rejected by the team** (decryption / bypass). Not researched further, as agreed |

## 2. The Shortcut (chosen prototype)

### 2.1 What Apple documents
- A web page can open a shortcut with a normal link:
  `shortcuts://run-shortcut?name=Mycelium%20Reconnect` — official, "URL schemes can be used anywhere a URL can be
  used—your own app, in a web browser" ([Apple](https://support.apple.com/guide/shortcuts/run-a-shortcut-from-a-url-apd624386f42/ios)).
- Shortcuts has "Set Airplane Mode", "Set Wi-Fi" and "Set Cellular Data" actions
  ([action index](https://www.shortcutactions.com/actions/set-airplane-mode), [ScPL](https://docs.scpl.dev/actions/setairplanemode)).
  These actions go through a system permission (`WFSiriAccessResource`), so the **first** run may show an allow
  prompt. Unknown whether it is one prompt per phone or per shortcut — test item 1.

### 2.2 Why this is honest and enough
Turning Airplane Mode off and on tears down every TCP/TLS/QUIC socket and the DNS cache with it, so the next
lookup of a blocked domain gets our `0.0.0.0` answer. It is exactly the "turn mobile data off and on" tip the app
and website already give, done with one tap instead of four. It does not fake a block and it does not hide that the
user's network blips for a few seconds.

### 2.3 Costs and limits
- Not silent: the Shortcuts app opens, then returns to Safari; a banner confirms the run.
- Airplane Mode also drops Wi-Fi, Personal Hotspot, calls and Bluetooth audio for ~2 s + reconnect.
- If the demo happens over someone's hotspot, use the Wi-Fi variant (#2) so the phone stays on cellular.
- Still not instant for apps that resolve through their own DoH or hold a cached IP; those stay out of reach.

## 3. DNS profile keys (checked, not useful here)

The payload we ship is `com.apple.dnsSettings.managed` with `DNSSettings` + `OnDemandRules`. Apple documents the
rule keys: `Action` (`Connect` / `Disconnect` / `EvaluateConnection`), `InterfaceTypeMatch` (`WiFi` / `Cellular` /
`Ethernet`), `SSIDMatch`, `DNSDomainMatch`, `DNSServerAddressMatch`, `URLStringProbe`.
- Rules are a static part of the profile: nothing on our server can change them after install, so they cannot
  express "block just now". A change means re-downloading and re-installing the profile.
- `OnDemandRules` does exist and could, for example, apply our DNS only on Cellular and leave Wi-Fi alone. That is
  a product decision, not a fix for problem 1.
- Official note we should keep in mind for the pitch: installed manually the setting applies to cellular networks
  too; installed by MDM only to managed Wi-Fi.
- Deprecated at iOS 27 in favour of declarative `com.apple.configuration.network.dns-settings`. Our profile keeps
  working on iOS 26 but is on a clock.

## 4. Filtering APIs: what would actually solve problem 1

| API | Reach | Why it is out tonight |
|---|---|---|
| `NEPacketTunnelProvider` (VPN) | all traffic | Network Extension entitlement: paid team |
| `NEDNSProxyProvider` | DNS | same entitlement |
| `NEFilterDataProvider` | all flows, can drop them | same entitlement; also cannot export content |
| `NEURLFilterManager` (iOS 26) | WebKit + URLSession requests, system-wide, no VPN badge | paid team + entitlement Apple must approve ([forum reports](https://developer.apple.com/forums/thread/821619) of it being granted case by case) + a PIR server (`NSPIRConfiguration`) + Bloom filter; only *blocked* URLs are reported, no app attribution |

The last row is genuinely interesting for a paid v2: it blocks by URL instead of by DNS, so a CNAME or a shared
CDN does not defeat it. It still tells you nothing about which app made the request.

## 5. Problem 2: per-app, honestly

### 5.1 Officially impossible without money
Network Extension = paid membership ([capability table](https://developer.apple.com/help/account/reference/supported-capabilities-ios):
"Network extensions" and "Personal VPN" ticked for ADP and ADEP, empty for the free Apple Developer account). A
free Apple ID can therefore never run a filter or a VPN, so no free route can attribute a lookup to an app.
Sideloading does not help: the entitlement is missing from the provisioning profile, so the app installs and the
extension refuses to start (widely reported; also the shape of the AltStore/Orbot reports).

### 5.2 What iOS does give us for free
- **App Privacy Report** (Settings > Privacy & Security > App Privacy Report): per-app domains, delayed and
  partial. Already imported by the app (Route B). The only real per-app data.
- Nothing else. DNS has no uid; our Worker sees an IP, not a bundle id.

### 5.3 Untested idea worth one hour later, not now
Shortcuts personal automations with the **Open App** trigger can be set to run without asking (turn off "Ask
Before Running"; Apple lists Open App among the triggers that can run automatically on the iOS 13 guide page,
and the current guide keeps the same switch). One automation per app of interest, body = "Get Contents of URL"
POST to our server with the app name and the time. Our timeline then labels each lookup "probably <app>, opened
12 s earlier" — a guess, and the UI must say so. Cost: 5 min per app, a new server endpoint, and it leaks a list of
app names to our server. **If we build it, it needs its own labelled row and a sentence in the notice of what our
server receives.** Do not put this in the demo before it is tested.

## 6. WireGuard with a filtering server (the v2 answer to problem 1)

- The app is free and open source, on the App Store, exposes Shortcuts actions and on-demand rules
  ([App Store](https://apps.apple.com/us/app/wireguard/id1441195209), [source](https://github.com/WireGuard/wireguard-apple)).
- **Can it cut open connections?** Yes. Bringing a tunnel down removes the interface, which kills every flow that
  rides it, and bringing it up again takes about a second — much nicer than an Airplane Mode blip, and it can be
  triggered by the same `shortcuts://` link.
- **What it costs.** A public UDP endpoint. Cloudflare Workers cannot host WireGuard. Realistic free-ish options:
  Oracle Cloud Always Free or Google Cloud e2-micro free tier (both want a card for verification), or ~€4/month
  at Hetzner. Meeting "no money" means a card-verified free tier, which is a decision for the human, not me.
- **What the server can see.** Whatever we route into it. With `AllowedIPs = 0.0.0.0/0` it sees every destination
  IP and port, timestamps, TLS SNI, and the DNS queries we answer — a far bigger claim than "we see domains", and
  one we would have to write into the notice. With only the DNS server IP in `AllowedIPs` it sees DNS queries only,
  and then we are back to a DNS filter with no way to cut sockets.
- **No per-app.** iOS has no per-app routing for a third-party tunnel.
- Verdict: **do not start tonight.** It needs an account, a server, a config, and an honest rewrite of the privacy
  text — and it would still be DNS-based blocking, only with a faster flush.

## 7. Test plan (Luka, iPhone, ~6 minutes)

Owner: Luka. Nothing here is verified until these pass. Say "passed" / "failed at step N" back.

1. Settings > General > About: note the iOS version. (Our whole profile story depends on iOS 26.)
2. **Build the shortcut** (Luka, 1 min):
   1. Shortcuts > **+** > Add Action > search **Airplane Mode** > **Set Airplane Mode**. The row reads
      `Turn Airplane Mode On` — tap the word **Turn** only if you need to switch it to On.
   2. **+** > search **Wait** > **Wait**, set **2 seconds**.
   3. **+** > **Set Airplane Mode** again, set **Turn Airplane Mode Off**.
   4. Name it exactly `Mycelium Reconnect` (long-press the title > Rename).
3. **Run it from a link** (Luka): in Safari, type
   `shortcuts://run-shortcut?name=Mycelium%20Reconnect`
   in the address bar and go. Expect: a prompt asking to allow (note its exact wording), then Airplane Mode on for
   2 s, off, and you land back in Safari. Note whether it ran or stopped at a prompt.
4. **Prove it fixes the block** (Luka, koiafk watches the website):
   1. In Safari open `https://www.google-analytics.com` — it connects (a 404 page is fine, that means DNS worked).
   2. On our website block `google-analytics.com`.
   3. Reload the same tab **without** the shortcut: expect it still loads (this is problem 1, reproduced).
   4. Run the shortcut from step 3, reload: expect Safari's "cannot open the page" error. That is the fix.
   5. Unblock it, run the shortcut again, reload: expect it loads again.
5. **Wi-Fi variant** (only if the demo runs over Wi-Fi): same thing with **Set Wi-Fi** off/wait/on instead of
   Airplane Mode, named `Mycelium Reconnect Wi-Fi`. Note whether Wi-Fi comes back by itself.

Report back: iOS version, prompt wording, whether step 3 ran unattended after the first time, and pass/fail for
4.3, 4.4, 4.5.

## 8. If it passes: what changes in the product

- `server/public/`: one link on the results page and next to every Block confirmation —
  `Reconnect now` → `shortcuts://run-shortcut?name=Mycelium%20Reconnect`, plus "needs the Mycelium Reconnect
  shortcut (30 s to build)" and the steps. No deploy without the human's OK and the rollback
  (`npx wrangler rollback <previous version id>`).
- Same link in the Expo app's blocking confirmation (Linking.openURL).
- Wording: keep it plain — "Networks reset for a second. That closes the connections apps were holding."
- The README tip ("turn mobile data or Airplane Mode off and on") gets a "or tap Reconnect" line.

## 9. Costs, if we ever had money

| Thing | Price | Buys |
|---|---|---|
| Apple Developer Program | $99/year | Network Extension (VPN/DNS proxy/content filter) on up to 100 devices, 1-year signing |
| Entitlement request for URL Filter | free, needs the paid plan + review | system-wide URL blocking without a VPN badge |
| PIR server | a small VPS, ~€4/month | required by URL Filter |
| WireGuard server | ~€4/month, or a free tier with a card | filter + instant flush, no per-app |

## 10. Follow-up hunt: any block with no toggle and no Shortcut? (Sat 21:45)

Verdict first: **no free option qualifies.** Every route is below, in the order I checked them.

1. **Applying a block is already zero-touch.** Both live sources take a new entry server-side with no user action:
   our Worker (measured 0.1 s between `POST /blocks` and the blocked answer, tonight's smoke test) and NextDNS via
   its API. What is left over is the phone's saved answer (we cap it at 10 s) and the socket that is already open.
2. **Answer-level knobs change nothing.** TTL 0 instead of 10 s, NXDOMAIN instead of `0.0.0.0`, no `cache-control`:
   these only decide how fast the *next* lookup is blocked. An app that holds a connection never looks up again.
   This is exactly the measured symptom on Luka's iPhone (blocking works, sometimes only after a toggle), so no
   answer format can fix it.
3. **Profile-side automation cannot be steered.** `OnDemandRules` (`InterfaceTypeMatch`, `SSIDMatch`,
   `DNSDomainMatch`, `HTTPURLStringProbe`) only decides whether the DNS setting is active on a network; the profile
   is a static file, has no remote edit channel, and reinstalling it needs Settings taps. Not a path.
4. **Screen Time's built-in web filter** (Settings > Screen Time > Content & Privacy Restrictions > App Store,
   Media, Web & Games > Web Content > Limit Adult Websites > Never Allow) is free, needs no Shortcut and blocks in
   Safari and WebKit web views. But the list is typed by hand, cannot be updated by our server, reports nothing, and
   touches web content only — [Apple guide](https://support.apple.com/guide/iphone/set-communication-limits-block-apps-content-iph3ff83f3b1/ios).
   **No** for our block list.
5. **Free App Store apps** (NextDNS, AdGuard, 1.1.1.1) change their own DNS rules; they are still DNS-only, so they
   inherit the same limit. Cutting an existing connection requires being in the data path, which on iOS means a
   Network Extension — [paid membership only](https://developer.apple.com/help/account/reference/supported-capabilities-ios)
   — or a tunnel to a server we control.
6. **Free-account sideloading**: covered in §5.1, same table, extension will not start.
7. **WireGuard (free App Store app) + our own UDP server**: the only architecture where a zero-tap block really can
   kill an existing connection, because our server sits in the path and can drop the flow. Costs a public UDP
   endpoint (Cloudflare Workers cannot host it), so it is not free-of-payment and cannot be built and tested by
   23:00. **Best v2.**

One footnote, because it is the only thing that removes the tap: a personal automation with the **Open App** trigger
running those same 3 actions needs no tap at all. It is still made from the Shortcut app (so it breaks the letter of
"no Shortcut"), it fires every time the app opens, and it is one automation per app. Do not ship it; mention it only
if asked.

So: **nothing qualifies**. The minimum on an unmanaged iPhone is one user action, and the cheapest honest one is the
Shortcut in §2. Nothing new is prototyped tonight.

## 11. Sources

Apple: [Shortcuts URL scheme](https://support.apple.com/guide/shortcuts/run-a-shortcut-from-a-url-apd624386f42/ios) ·
[personal automations](https://support.apple.com/guide/shortcuts/apd602971e63/ios) ·
[DNSSettings payload](https://developer.apple.com/documentation/devicemanagement/dnssettings) ·
[OnDemandRulesElement](https://developer.apple.com/documentation/devicemanagement/dnssettings/ondemandruleselement) ·
[supported capabilities (iOS)](https://developer.apple.com/help/account/reference/supported-capabilities-ios) ·
[content blocker](https://developer.apple.com/documentation/safariservices/creating-a-content-blocker) ·
[NEURLFilterManager](https://developer.apple.com/documentation/networkextension/neurlfiltermanager) ·
[App Privacy Report](https://support.apple.com/en-us/102188).
Third party: [Set Airplane Mode action](https://www.shortcutactions.com/actions/set-airplane-mode) ·
[ScPL Set Cellular Data](https://docs.scpl.dev/actions/setcellulardata) ·
[WireGuard iOS](https://apps.apple.com/us/app/wireguard/id1441195209) ·
[wireguard-apple](https://github.com/WireGuard/wireguard-apple) · [NextDNS](https://nextdns.io).
