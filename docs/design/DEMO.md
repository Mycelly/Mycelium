# Demo (90 s) and second-iPhone test

## Before the demo
- iPhone: Mycelium monitoring installed and on (Setup > Start monitoring), Wi-Fi on, Do Not Disturb on,
  Personal Hotspot off (devices on it show up in Live and App check).
- App: Settings > Design > **Soft**, Settings > **Demo mode on**. Open Instagram or Safari once so live has fresh lookups.
- Pick the company to block in advance: one with a single tracker domain, so its parasite fades in Pixel.
- Optional: an App Privacy Report `.ndjson` saved in Files (for the Pixel app islands).
- Close every other app. Brightness up. Text size default.

## Script (Soft, then Pixel; demo, then live)
| Time | Do | Say |
|---|---|---|
| 0:00 | Home (Soft), demo label visible | "Mycelium shows which trackers your phone talks to. This is labelled demo data." |
| 0:08 | Point at 11 of 15, tap **Google** | "11 of 15 lookups went to trackers, from 7 companies. Google: these domains, this often." |
| 0:18 | Back, Settings: point at the design cards | "Same data, two designs: Soft, our main one, and Pixel." |
| 0:24 | Settings > **Demo mode off**, Home | "Now real data from this phone, live. Monitoring is on, the server receives the lookups, and the app says so." |
| 0:34 | **Live** tab | "Live checks every 5 seconds. Each row is one lookup; red ones are trackers." |
| 0:44 | Home > a company with "1 not blocked" (one domain) > **Block** > confirm | "One tap blocks a tracker domain for the whole phone. Green means blocked, with Undo. It takes up to a minute." |
| 0:56 | Settings > Design > **Pixel** card | "And Pixel, built on our Android art." |
| 1:00 | Home: This phone island, parasites, red **!** | "Each parasite is a tracking company. Red means it still needs blocking; the one we just blocked has faded away." |
| 1:10 | Pinch to zoom, tap a parasite, card opens | "Tap one for the same facts and the same Block button." |
| 1:18 | Apps tab > Choose report file (or skip) | "With Apple's App Privacy Report we also see which app called which tracker; those become islands." |
| 1:26 | Back to Home | "No VPN, no paid Apple account: it runs in Expo Go on any iPhone." |

Fallbacks: live down -> stay in demo (Settings > Demo mode on), say "demo data". Block fails -> read the error out,
do not fake it. No report file -> skip 1:18.

## Second iPhone: final test checklist
Setup
- [ ] Install Expo Go. Open the published update (expo.dev > project > Updates > QR) or scan `npx expo start` on the same Wi-Fi.
- [ ] App opens with Soft, nothing saved yet. Home says "Not set up" with Start monitoring.
- [ ] Settings > Demo mode on: demo label on Home, Live, Apps; 11 of 15, 7 companies.
- [ ] Start monitoring: profile downloads, install in Settings > General > VPN & Device Management, back to the app,
      "Waiting for lookups", then Live opens. Home shows "This phone" and "Monitoring on".

Every design (Soft, Pixel; switch with the preview cards in Settings)
- [ ] Home, Live, Apps, Settings open; tab bar never covers content; no leftover bar or header after switching.
- [ ] Live starts by itself, pauses when you leave, catches up when you return.
- [ ] Company: Block > confirm > Blocked + Undo; after about a minute the domain shows as blocked in Live. Undo works.
- [ ] Demo mode: no Block buttons anywhere; nothing is blocked.
- [ ] Apps: Try sample report (demo) or a real report: apps listed; Pixel shows app islands on Home.
- [ ] Light and dark mode (Control Centre) on every tab.

Pixel only
- [ ] Creatures bob, parasites circle, pixels sharp at 1x. Pinch, drag, double-tap; snaps to 1x/2x/3x.
- [ ] Red ! on parasites that need blocking; block one in its card, it fades away.

Accessibility and edge cases
- [ ] Larger Text at maximum: rows stack, nothing cut off, buttons still reachable.
- [ ] VoiceOver: Home rows read as one item; Block reads "Block <domain>"; design cards say "selected".
- [ ] Reduce Motion on: no slide-ins, Pixel scene still, zoom without animation.
- [ ] Airplane mode: "Not reachable" / refresh failed message, old data stays; Wi-Fi back recovers.
- [ ] Notice of who receives the lookups is visible on Home and Live.
