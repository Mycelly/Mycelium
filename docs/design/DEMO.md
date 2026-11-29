# Views: 60-second tour and second-iPhone checklist

The main demo script is [docs/DEMO.md](../DEMO.md). This page shows the three views and checks them on an iPhone.

## The three views (same data, same controls)
| | Simple (default) | Detailed | Pro |
|---|---|---|---|
| Tabs | Home, Activity, Settings | Home, Activity, Companies, Tools, Settings | Overview, Log, Domains, Tools, Settings |
| Home | One very large number, 24-hour chart, top 5 companies, one main action | Chart by category, stats, "Needs blocking", top companies | Grid of counts, chart, top tracker domains |
| Domains | Behind "Show details" on a company | Company page lists them | Every domain: search, filter, sort, first/last seen |
| Extras | App check and App Privacy Report under Activity | Filters in Activity and Companies | Block list, export CSV/text (share sheet), long-press to copy |

The chooser "How do you want to see it?" shows once on first open (also for existing users). Change it in
Settings > Appearance; it never resets data. Pixel is kept in the code but hidden.

## 60-second tour (demo data is fine; it is labelled)
| Time | Do | Say |
|---|---|---|
| 0:00 | Simple Home | "One number: tracker lookups today, and who they went to." |
| 0:15 | Settings > Appearance > **Detailed** | "Same data, more detail: chart by category, what still needs blocking." |
| 0:30 | **Companies** tab, filter a category | "Filter and sort every company." |
| 0:40 | Settings > Appearance > **Pro**, **Domains** tab | "For IT people: every domain, first and last seen, search, export." |
| 0:55 | Settings > Appearance > **Simple** | "Back to Simple. Nothing was reset." |

## Second iPhone: final test checklist
Setup
- [ ] Expo Go, `npx expo start --tunnel`, scan. First open shows "How do you want to see it?" with three cards; Continue.
- [ ] Settings > Demo mode on: "Demo data" label on Home, Activity, company pages; 11 of 15, 7 companies.
- [ ] Start monitoring: profile install, back to the app, "Waiting for lookups", then Activity opens. Home shows
      "This phone" and "Monitoring on".

Every view (switch in Settings > Appearance)
- [ ] Every tab opens; the floating tab bar never covers content; no tab missing or doubled after switching.
- [ ] Company page: Block > confirm > Blocked + Undo (Simple: under Show details). Allow / Undo with Block known
      trackers on. A light tap (haptic) on success.
- [ ] A failed change (Airplane Mode, then Block) shows the error and it stays after the list is read again.
- [ ] Demo mode: no Block, Allow or Turn on anywhere; nothing is blocked.
- [ ] App check and App Privacy Report open within two taps (Simple: Activity; Detailed/Pro: Tools).
- [ ] Pro: long-press a domain shows "Copied …"; Export > CSV opens the share sheet only after the tap.
- [ ] Light and dark mode (Control Centre) on every tab.

Accessibility and edge cases
- [ ] Larger Text at maximum: rows stack, numbers shrink to fit, buttons reachable.
- [ ] VoiceOver: the big number is read once with its final value; filter chips read as tabs; view cards as radio buttons.
- [ ] Reduce Motion on: numbers appear without counting, charts without growing, no slide-ins.
- [ ] Airplane mode: "Not reachable" / "Could not refresh", old data stays; Wi-Fi back recovers.
- [ ] Notice of who receives the lookups is visible on Home and Activity.
