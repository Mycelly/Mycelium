// Smoke test for the Mycelium server after a deploy (or against `wrangler dev`). Node 22+, no deps.
//   node tools/server-smoke.mjs https://mycelium-dns.mycelium-server.workers.dev
// Uses two throwaway IDs and public domains only (~70 requests). Their lookups expire after 24 h; block lists are
// emptied at the end. Prints no secrets.
const BASE = (process.argv[2] ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const ok = (c, m) => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m}`);
  if (!c) process.exitCode = 1;
};

function query(name, type = 1, qid = 0) {
  const parts = name.split('.').flatMap((l) => [l.length, ...[...l].map((c) => c.charCodeAt(0))]);
  return new Uint8Array([qid >> 8, qid & 255, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, ...parts, 0, type >> 8, type & 255, 0, 1]);
}
const head = (m) => ({ id: (m[0] << 8) | m[1], rcode: m[3] & 15, an: (m[6] << 8) | m[7] });
/** First A (dotted) or AAAA (hex) in the answer section, or null. */
function firstAddress(m) {
  let i = 12;
  while (m[i] !== 0) i += m[i] + 1;
  i += 5;
  for (let n = 0; n < head(m).an; n++) {
    if ((m[i] & 0xc0) === 0xc0) i += 2;
    else {
      while (m[i] !== 0) i += m[i] + 1;
      i++;
    }
    const type = (m[i] << 8) | m[i + 1];
    const len = (m[i + 8] << 8) | m[i + 9];
    const data = m.subarray(i + 10, i + 10 + len);
    if (type === 1) return [...data].join('.');
    if (type === 28) return Buffer.from(data).toString('hex');
    i += 10 + len;
  }
  return null;
}
/** TTLs of every record except OPT, or null if the message can't be walked. */
function ttls(m) {
  const u16 = (i) => (m[i] << 8) | m[i + 1];
  const skip = (i) => {
    for (;;) {
      if (i >= m.length) return -1;
      if (m[i] === 0) return i + 1;
      if ((m[i] & 0xc0) === 0xc0) return i + 2;
      i += m[i] + 1;
    }
  };
  let i = 12;
  for (let n = u16(4); n > 0; n--) {
    i = skip(i);
    if (i < 0) return null;
    i += 4;
  }
  const out = [];
  for (let n = u16(6) + u16(8) + u16(10); n > 0; n--) {
    i = skip(i);
    if (i < 0 || i + 10 > m.length) return null;
    if (u16(i) !== 41) out.push(m[i + 4] * 2 ** 24 + (m[i + 5] << 16) + (m[i + 6] << 8) + m[i + 7]);
    i += 10 + u16(i + 8);
  }
  return out;
}
const maxAge = (cc) => Number(/max-age=(\d+)/.exec(cc ?? '')?.[1] ?? NaN);
async function dns(id, name, type = 1, how = 'GET', qid = 0x1234) {
  const q = query(name, type, qid);
  const t0 = performance.now();
  const r =
    how === 'GET'
      ? await fetch(`${BASE}/dns-query/${id}?dns=${Buffer.from(q).toString('base64url')}`, { headers: { accept: 'application/dns-message' } })
      : await fetch(`${BASE}/dns-query/${id}`, { method: 'POST', headers: { 'content-type': 'application/dns-message' }, body: q });
  const m = new Uint8Array(await r.arrayBuffer());
  const ok200 = r.status === 200;
  return { status: r.status, ms: performance.now() - t0, ...head(m), a: ok200 ? firstAddress(m) : null, ttls: ok200 ? ttls(m) : null, cc: r.headers.get('cache-control'), raw: m };
}
const auth = (s) => ({ authorization: `Bearer ${s}` });
/** Block changes reach other server isolates within 5 s (10 s after a failed read); retries for up to 40 s. */
async function eventually(run, good) {
  const t0 = Date.now();
  for (;;) {
    const r = await run();
    if (good(r) || Date.now() - t0 > 40_000) return { ...r, after: (Date.now() - t0) / 1000 };
    await new Promise((ok) => setTimeout(ok, 1000));
  }
}
const newId = async () => (await fetch(`${BASE}/new`, { method: 'POST' })).json();
const block = (s, domain) => fetch(`${BASE}/blocks`, { method: 'POST', headers: auth(s), body: JSON.stringify({ domain }) });

const me = await newId();
ok(/^[a-z2-7]{24}$/.test(me.id), 'POST /new');

const ex = await dns(me.id, 'example.com');
ok(ex.status === 200 && ex.rcode === 0 && ex.an >= 1, `GET example.com A: ${ex.an} answers, ${ex.ms.toFixed(0)} ms`);
const g6 = await dns(me.id, 'google.com', 28, 'POST');
ok(g6.status === 200 && g6.an >= 1, `POST google.com AAAA: ${g6.an} answers`);
const https = await dns(me.id, 'cloudflare.com', 65, 'POST');
ok(https.status === 200 && https.rcode === 0, `POST cloudflare.com HTTPS: rcode ${https.rcode}`);
const nx = await dns(me.id, 'does-not-exist-mycelium-check.invalid');
ok(nx.status === 200 && nx.rcode === 3, `NXDOMAIN passed on: rcode ${nx.rcode}`);
const big = await fetch(`${BASE}/dns-query/${me.id}`, { method: 'POST', body: new Uint8Array(70_000) });
ok(big.status === 400, `oversized POST refused: ${big.status}`);

// Tracker names (not blocked): real answers, every TTL and max-age at most 10 s.
const short = [await dns(me.id, 'www.google-analytics.com'), await dns(me.id, 'www.googletagmanager.com', 28, 'POST'), await dns(me.id, 'graph.facebook.com', 65, 'POST')];
ok(
  short.every((r) => r.status === 200 && r.rcode === 0 && r.ttls && r.ttls.every((t) => t <= 10) && maxAge(r.cc) <= 10) && short[0].an >= 1,
  `tracker answers (A GET, AAAA POST, HTTPS POST): TTLs ${short.map((r) => `[${r.ttls}]`).join(' ')}, ${short.map((r) => r.cc).join(' / ')}`,
);

ok((await block(me.secret, 'DoubleClick.net.')).status === 200, 'block doubleclick.net (mixed case, trailing dot)');
const mixed = await eventually(() => dns(me.id, 'Ads.DoubleClick.NET', 1, 'GET', 0x0a0b), (r) => r.a === '0.0.0.0');
ok(mixed.a === '0.0.0.0' && mixed.id === 0x0a0b && Buffer.from(mixed.raw).includes(Buffer.from('DoubleClick')), `subdomain blocked, case kept: ${mixed.a}`);
ok(mixed.after < 30 && mixed.ttls?.[0] === 10 && maxAge(mixed.cc) === 10, `block applied after ${mixed.after.toFixed(1)} s (target < 30), blocked TTL ${mixed.ttls?.[0]}, ${mixed.cc}`);
const own = await block(me.secret, new URL(BASE).hostname);
ok(own.status === 409, `own server cannot be blocked: ${own.status}`);

// Many lookups at once for an ID whose block list nobody has read yet.
const other = await newId();
await block(other.secret, 'doubleclick.net');
const names = Array.from({ length: 40 }, (_, i) => (i % 2 ? `ad${i}.doubleclick.net` : `site${i}.example.com`));
const isWrong = (r, i) => {
  if (r.status !== 200 || r.id !== i) return true;
  if (!names[i].endsWith('doubleclick.net')) return false;
  const type = [1, 28, 65][i % 3];
  return type === 1 ? r.a !== '0.0.0.0' : type === 28 ? r.a !== '0'.repeat(32) : r.an !== 0;
};
const results = await Promise.all(names.map((n, i) => dns(other.id, n, [1, 28, 65][i % 3], i % 4 ? 'GET' : 'POST', i)));
const wrong = results.filter(isWrong).length;
ok(wrong === 0, `40 lookups at once (GET/POST, A/AAAA/HTTPS): ${wrong} wrong, slowest ${Math.max(...results.map((r) => r.ms)).toFixed(0)} ms`);

ok((await fetch(`${BASE}/blocks/doubleclick.net`, { method: 'DELETE', headers: auth(me.secret) })).status === 200, 'unblock');
const after = await eventually(() => dns(me.id, 'ads.doubleclick.net'), (r) => r.a !== '0.0.0.0');
ok(after.status === 200 && after.a !== '0.0.0.0', `after unblock: real answer (rcode ${after.rcode})`);
ok(after.after < 30 && after.ttls?.every((t) => t <= 10), `unblock applied after ${after.after.toFixed(1)} s (target < 30), TTLs [${after.ttls}]`);

await new Promise((r) => setTimeout(r, 1500));
const logs = await (await fetch(`${BASE}/logs?since=-10m`, { headers: auth(me.secret) })).json();
const rows = logs.data ?? [];
const has = (domain, status) => rows.some((d) => d.domain === domain && d.status === status);
ok(logs.id === me.id && has('ads.doubleclick.net', 'blocked') && has('example.com', 'default'), `/logs: ${rows.length} rows, blocked status kept`);
ok((await fetch(`${BASE}/logs`)).status === 401, '/logs without secret: 401');
const p = await fetch(`${BASE}/profile/${me.id}`);
const xml = await p.text();
ok(p.headers.get('content-type') === 'application/x-apple-aspen-config' && xml.includes(`/dns-query/${me.id}<`) && !xml.includes(me.secret), 'profile: right URL, no secret');
const inst = await fetch(`${BASE}/install/${me.id}`);
const page = await inst.text();
ok(
  inst.status === 200 &&
    inst.headers.get('content-type') === 'text/html; charset=utf-8' &&
    inst.headers.get('cache-control') === 'no-store' &&
    page.includes(`href="/profile/${me.id}"`) &&
    page.includes('Not Signed') &&
    !page.includes(me.secret) &&
    !/<script|<link|src=|url\(|https?:/i.test(page),
  'install page: profile button, steps, no-store, no secret, no external assets',
);
ok((await fetch(`${BASE}/install/not-an-id`)).status === 404, 'install page with a bad id: 404');
const site = await fetch(`${BASE}/`);
ok(site.status === 200 && (await site.text()).includes('<title>Mycelium</title>'), 'website /');

await fetch(`${BASE}/blocks/doubleclick.net`, { method: 'DELETE', headers: auth(other.secret) });
console.log(process.exitCode ? 'Some checks FAILED.' : 'All checks passed.');
