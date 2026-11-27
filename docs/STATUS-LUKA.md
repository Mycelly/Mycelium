# Status — Luka

## Done
- Task 1: `tools/dns-probe` (Node, no deps). Polls NextDNS logs, matches trackers.json like Trackers.kt,
  compares default vs `raw=1`, optional `--watch` and `--save` (only into git-ignored `out/`). Never prints the key.
- Route A confirmed on a real iPhone: NextDNS profile from apple.nextdns.io, all lookups arrive as
  DNS-over-HTTPS with the device name set. Trackers from our list show up.

## Findings for the app (task 2)
- Log entry fields: timestamp, domain, root, encrypted, protocol, clientIp, client, device{id,name,model},
  status, reasons[], tracker. No query type in default mode.
- `raw=1` roughly doubles entries (A + AAAA + HTTPS + PTR for the same names) but adds almost no new domains.
  Use the default mode in the app.
- NextDNS `tracker` is a company/service label (also CDNs, Apple, etc.), NOT a tracker flag. Use our trackers.json.
- `limit` 10..1000, paginate with `meta.pagination.cursor`; `from` accepts ISO or `-1h`.

## In progress
- Task 2: fetchContacts / summarize in mobile/src/capture.

## Blocked / needs koiafk
- Nothing.

## How to test
- Root `.env`: `NEXTDNS_PROFILE_ID=...`, `NEXTDNS_API_KEY=...` (never commit).
- `node --test tools/dns-probe/` — matcher tests, fake domains only.
- `node tools/dns-probe/probe.mjs --since -1h` — summary; `--watch` live; `--save` dumps to ignored `tools/dns-probe/out/`.
