# Mycelium DNS server

Cloudflare Worker (free plan) + D1. DNS-over-HTTPS forwarder that keeps (id, second, domain) for 24 hours.

| Route | What |
|---|---|
| `GET/POST /dns-query/<id>` | RFC 8484. Forwards to `UPSTREAM` (cloudflare-dns.com). Stores the question name after answering; storage errors are ignored. |
| `GET /profile/<id>` | iOS `.mobileconfig` (`com.apple.dnsSettings.managed`, DoH URL with the id only). |
| `POST /new` | `{ secret, id }`. `id = base32(SHA-256(secret))[:24]`. Nothing is stored. |
| `GET /logs?since=-24h\|ISO&cursor=&limit=1000` | `Authorization: Bearer <secret>`. `{ id, data: [{timestamp, domain}], meta: { cursor } }`, newest first, max 1000 per page. |

`/` is the website (`public/`, Workers static assets: free, not counted in the request limit). Design A.
Create ID (secret in Safari `localStorage`, only ever sent in the `Authorization` header), install the profile,
live dashboard (10 s, paused in background), App Privacy Report import read in the browser. `public/lib.js`
must match `mobile/src/capture` (parity tests in `mobile/src/capture/tests/web.test.ts`).
`public/trackers.json` is a copy of the engine list (test fails if it drifts).

Hourly cron deletes rows older than 24 h. `observability` is off. No IPs are read.

Free plan limits: 100k Worker requests/day (one per DNS lookup), D1 100k rows written/day
(one per new (second, domain); the hourly delete also counts). Enough for a few phones, not many.

## Test

```
npm install
npm test          # node:sqlite stands in for D1, fake upstream
npm run check     # tsc
npx wrangler d1 execute mycelium-dns --local --file=schema.sql
npx wrangler dev  # http://localhost:8787
```

## Deploy (once)

```
npx wrangler login
npx wrangler d1 create mycelium-dns      # put the database_id into wrangler.jsonc
npx wrangler d1 execute mycelium-dns --remote --file=schema.sql
npx wrangler deploy                      # prints https://mycelium-dns.<subdomain>.workers.dev
```

Then set `MYCELIUM_SERVER` in `mobile/src/capture/server.ts` to that URL.
