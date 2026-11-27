# Status — Luka

## Done
- Task 1: `tools/dns-probe` (Node, no deps). Polls NextDNS logs, matches trackers.json like Trackers.kt,
  compares default vs `raw=1`, optional `--watch` and `--save` (only into git-ignored `out/`). Never prints the key.
- Route A confirmed on a real iPhone: NextDNS profile from apple.nextdns.io, all lookups arrive as
  DNS-over-HTTPS with the device name set. Trackers from our list show up.
- Task 2: real `fetchContacts` and `summarize` in mobile/src/capture (contract unchanged).
  - `fetchContacts(config, since = '-24h')`: NextDNS default mode, newest first, up to 10 pages x 1000.
    Classifies with `capture/trackers.json` (copy of the engine list; a test fails if they drift).
    Errors are plain-language `Error`s and never contain the key (show `e.message` to the user).
  - `summarize(contacts)`: groups tracker contacts by company; category = most frequent; sorted by hits, then name.
    `summarize(mockContacts)` equals `mockSummary` exactly.
  - Checked live through the app code against the real profile, counts match the probe.
- Task 4: real `importPrivacyReport(text)` (capture/privacyReport.ts).
  - Uses `networkActivity` rows (domain, bundleID, hits, timeStamp); skips `access` rows and bad lines.
  - One Contact per hit, `app` = bundle ID (e.g. `com.example.app`, not a display name), timestamps in UTC, newest first.
  - Throws "This file does not look like an App Privacy Report (.ndjson)." for other files (show `e.message`).
  - Verified on a real report kept outside the repo (counts only): 332 rows -> 612 contacts, 25 apps, 6 ms.
  - Fake fixture: mobile/src/capture/fixtures/privacy-report.ndjson.

## NextDNS API findings
- Log entry fields: timestamp, domain, root, encrypted, protocol, clientIp, client, device{id,name,model},
  status, reasons[], tracker. No query type in default mode.
- `raw=1` roughly doubles entries (A + AAAA + HTTPS + PTR for the same names) but adds almost no new domains.
  Use the default mode in the app.
- NextDNS `tracker` is a company/service label (also CDNs, Apple, etc.), NOT a tracker flag. Use our trackers.json.
- `limit` 10..1000, paginate with `meta.pagination.cursor`; `from` accepts ISO or `-1h`.

## In progress
- Next: task 3 (full app on iPhone in Expo Go) once koiafk has the settings/key screen.

## Blocked / needs koiafk
- Demo mode: `fetchContacts(mockConfig)` still returns `mockContacts` (same object check), so the home screen
  keeps working. Any other config hits NextDNS for real, so screens need a catch + error message.
- Import screen: pick the .ndjson with expo-document-picker, read it with expo-file-system `File`, pass the text to
  `importPrivacyReport`. Only this data may show apps.
- Settings screen should save `{ profileId, apiKey }` in expo-secure-store and say NextDNS receives the lookups.

## How to test
- Root `.env`: `NEXTDNS_PROFILE_ID=...`, `NEXTDNS_API_KEY=...` (never commit).
- `node --test tools/dns-probe/` — matcher tests, fake domains only.
- `cd mobile; node --import ./src/capture/tests/register.mjs --test src/capture/tests/` — capture tests
  (Node 22.18+ for TS; no install needed; fake fetch and fake fixture, no network).
- Privacy report: iPhone Settings > Privacy & Security > App Privacy Report > Save App Activity; keep it outside the repo.
- `node tools/dns-probe/probe.mjs --since -1h` — summary; `--watch` live; `--save` dumps to ignored `tools/dns-probe/out/`.
