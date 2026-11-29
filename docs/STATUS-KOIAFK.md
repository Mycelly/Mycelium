# Status — koiafk (Sun Nov 29)

## Now
- `main` = tag `known-good-3` (f593e37). Live server version `2b81b88b-8462-4644-a11b-793bde41b85b`; to go back to
  it after a later deploy: `cd server; npx wrangler rollback 2b81b88b-8462-4644-a11b-793bde41b85b`.
- Seen working on Luka's iPhone (iOS 26.6.1, Expo Go, Nov 29): setup from zero, Block known trackers, Allow / Undo,
  manual Block, website recovery key, wrong-profile fix.
- Not tested: "Nothing found for this key" dialog on a phone (unit tests only), Safari after a full close, Pixel,
  NextDNS, Android, other iPhones.

## History: what worked, what didn't, why
| Step | Worked | Didn't, and why | Changed |
|---|---|---|---|
| NextDNS capture (Route A) | Lookups on a real iPhone | No app names: DNS does not say which app asked | Kept as fallback; per app only from the App Privacy Report |
| Own DNS server (Worker + D1, Nov 28) | Setup saw 58 lookups in 10 min on the iPhone | — | Default source on iPhone |
| Website | Profile installed from it, trackers shown | — | One-tap Start, recovery key |
| Personal Hotspot | — | A laptop's lookups appeared: hotspot devices use the phone's DNS | Said in app, website, profile text |
| Blocking v1 (TTL 60 s, list cache 30 s) | Blocked on the server | Phone kept old answers and open connections; often needed Airplane Mode | Tracker TTL 10 s, list cache 5 s, tracker names wait for a fresh list |
| Install | Profile installs | A downloaded but not installed profile left Setup "Waiting" | Install page with 6 steps, hint after 30 s |
| Block known trackers (Shield) | Refused Chartbeat on its first lookup | Turned on after a visit: open connections continue | On by default on the website |
| Profile check (probe name) | Detects whether lookups reach this ID | Nov 29: "Not in use" although "Mycelium DNS · ksj3" was selected | See USB diagnosis |
| Recovery key | Website key works in the app | Any well-formed key was accepted (server derives an ID from anything) | App checks the key first: "Nothing found for this key" |

## USB diagnosis (Nov 29)
koiafk ran a USB diagnosis of Luka's iPhone with Claude (AI coding assistant): phone log and packet capture
(pymobiledevice3), the Worker's live log, laptop lookups through the phone's USB tether.
- The installed "Mycelium DNS · ksj3" profile had been downloaded from the team's test server. A profile's name and
  identifier depend only on the ID, so it looked identical to production while lookups went to the test server
  (shown by the server name in the encrypted DNS connection; production got 0). Fix: Setup says "Tap Install
  profile"; the new profile has the same identifier and replaced it (still 1 profile, 8 of 8 test lookups reached
  production).
- Timing measured on the phone: its DNS cache keeps answers 15 s (server sends at most 10 s), and a change applies
  when the kept answer ends: Allow 3.2 s, Undo 11.4 s, so 0-15 s plus at most 5 s on other server instances.
- Open connections survive a block: Safari reused a Chartbeat connection 4.5 min after Undo; it closed after
  2 min 41 s idle. Safari also opened new connections to the old address about 30 s after a block; cause not proven
  (likely Safari's own address memory).

## Needs Luka
- Proposed text (`ui/blocking.tsx`): BLOCK_NOTE / SHIELD_NOTE say that connected apps, Safari too, can keep going for
  several minutes.
- `npx tsc --noEmit` on Windows: `ui/pixel/Home.tsx` imports `./Scene` and `./scene` (3 errors on a case-insensitive
  disk). Renaming `Scene.tsx` (e.g. `SceneView.tsx`) fixes it.
- `ui/nextdnsForm.ts` Remove text says the Mycelium ID is deleted; `clearConfig()` keeps it (Reset ID deletes it).

## Ideas, not done
- Server (needs deploy): put the host in the profile name when it is not production, so a test profile can be told apart.

## How to test
- Server: `cd server; npm install; npm test; npm run check`. After a deploy:
  `node tools/server-smoke.mjs https://mycelium-dns.mycelium-server.workers.dev`.
- Capture: `cd mobile; node --import ./src/capture/tests/register.mjs --test "src/capture/tests/*.test.ts"`.
- App: `cd mobile; npx expo start --tunnel`, open in Expo Go.
- From zero (iPhone): no Mycelium profile. Settings > Manage devices > Start monitoring > Download profile > Allow >
  Settings > Profile Downloaded > Install > back: Live opens by itself; Manage devices shows "On".
- Block known trackers: switch on in Manage devices; Safari `static.chartbeat.com` -> "address is invalid"; Home >
  Chartbeat: Blocked, "Confirmed: 1 lookup refused". Allow -> page loads (403 from Chartbeat) within ~15 s; Undo.
- Wrong profile: a second ID's profile selected -> "Not in use" -> Install profile -> iOS uses the new one -> "On".
- Recovery key: key with a character missing -> format error; full website key -> replace dialog -> Use key.
- Windows PowerShell 5.1 and the server: use curl.exe or set TLS 1.2 first.
