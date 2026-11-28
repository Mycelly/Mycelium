// Real SQLite (node:sqlite) behind a D1-shaped wrapper, fake upstream. No network.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { b64urlDecode, questionName } from '../src/dns.ts';
import worker, { type Env, timing } from '../src/index.ts';
import { type D1, deriveId, parseSince, readPage, store } from '../src/logs.ts';

function fakeD1(): D1 & { sql: DatabaseSync } {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  return {
    sql,
    prepare(q: string) {
      let vals: unknown[] = [];
      const s = {
        bind(...v: unknown[]) {
          vals = v;
          return s;
        },
        async run() {
          return sql.prepare(q).run(...(vals as never[]));
        },
        async all<T>() {
          return { results: sql.prepare(q).all(...(vals as never[])) as T[] };
        },
      };
      return s;
    },
  };
}

const brokenD1: D1 = {
  prepare() {
    throw new Error('D1 down');
  },
};

function query(name: string, type = 1, opt = false): Uint8Array {
  const parts = name.split('.').flatMap((l) => [l.length, ...[...l].map((c) => c.charCodeAt(0))]);
  const edns = opt ? [0, 0, 41, 0x10, 0, 0, 0, 0, 0, 0, 0] : [];
  return new Uint8Array([0x12, 0x34, 1, 0, 0, 1, 0, 0, 0, 0, 0, opt ? 1 : 0, ...parts, 0, type >> 8, type & 255, 0, 1, ...edns]);
}
const b64url = (b: Uint8Array) => Buffer.from(b).toString('base64url');

type Upstream = (url: string, init: RequestInit) => Promise<Response>;
const okUpstream: Upstream = async () =>
  new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'application/dns-message', 'cache-control': 'max-age=60' } });

function harness(db: D1, upstream: Upstream = okUpstream) {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p) };
  const env: Env = { DB: db, UPSTREAM: 'https://upstream.test/dns-query' };
  const upstreamCalls: string[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    upstreamCalls.push(url);
    return upstream(url, init);
  }) as typeof fetch;
  const call = async (path: string, init?: RequestInit) => {
    const res = await worker.fetch(new Request(`https://dns.test${path}`, init), env, ctx);
    await Promise.allSettled(pending);
    return res;
  };
  return { call, upstreamCalls };
}

test('questionName reads the first question, lowercase', () => {
  assert.equal(questionName(query('WWW.Example.COM')), 'www.example.com');
  assert.equal(questionName(new Uint8Array([1, 2, 3])), null);
  assert.equal(b64urlDecode('***'), null);
});

test('parseSince: ISO, relative, never older than 24 h', () => {
  const now = 1_800_000_000;
  assert.equal(parseSince('-10m', now), now - 600);
  assert.equal(parseSince('-48h', now), now - 86400);
  assert.equal(parseSince(null, now), now - 86400);
  assert.equal(parseSince(new Date((now - 30) * 1000).toISOString(), now), now - 30);
  assert.equal(parseSince('yesterday', now), null);
});

test('GET and POST are answered and stored as time + domain only', async () => {
  const db = fakeD1();
  const { secret, id } = (await (await harness(db).call('/new', { method: 'POST' })).json()) as { secret: string; id: string };
  assert.equal(id, await deriveId(secret));
  const h = harness(db);
  const get = await h.call(`/dns-query/${id}?dns=${b64url(query('ads.tracker.test'))}`);
  assert.equal(get.status, 200);
  assert.equal(get.headers.get('content-type'), 'application/dns-message');
  assert.deepEqual([...new Uint8Array(await get.arrayBuffer())], [1, 2, 3]);
  const post = await h.call(`/dns-query/${id}`, { method: 'POST', headers: { 'content-type': 'application/dns-message' }, body: query('cdn.example.test') });
  assert.equal(post.status, 200);
  // Same name again in the same second (A + AAAA + HTTPS): still one row.
  await h.call(`/dns-query/${id}?dns=${b64url(query('ads.tracker.test'))}`);

  const rows = db.sql.prepare('SELECT * FROM lookups').all() as Record<string, unknown>[];
  assert.equal(rows.length, 2);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['blocked', 'domain', 'id', 'ts']);

  const logs = await h.call('/logs?since=-1h', { headers: { authorization: `Bearer ${secret}` } });
  const body = (await logs.json()) as { id: string; data: { domain: string }[] };
  assert.equal(body.id, id);
  assert.deepEqual(body.data.map((d) => d.domain).sort(), ['ads.tracker.test', 'cdn.example.test']);
});

test('DNS still answers when storing or decoding fails', async () => {
  const h = harness(brokenD1);
  const id = await deriveId('x'.repeat(43));
  const ok = await h.call(`/dns-query/${id}?dns=${b64url(query('example.test'))}`);
  assert.equal(ok.status, 200);
  const garbage = await h.call(`/dns-query/${id}?dns=AAAA`);
  assert.equal(garbage.status, 200);
  const post = await h.call(`/dns-query/${id}`, { method: 'POST', body: new Uint8Array([9, 9, 9]) });
  assert.equal(post.status, 200);
  assert.equal(h.upstreamCalls.length, 3);
});

test('upstream down, failing or hanging: one retry, then a DNS SERVFAIL the phone understands', async () => {
  const id = await deriveId('u'.repeat(43));
  const db = fakeD1();
  const servfail = async (res: Response, label: string) => {
    assert.equal(res.status, 200, label);
    assert.equal(res.headers.get('content-type'), 'application/dns-message', label);
    const m = new Uint8Array(await res.arrayBuffer());
    assert.deepEqual([m[0], m[1]], [0x12, 0x34], label); // same query id
    assert.equal(m[2] & 0x80, 0x80, label); // QR
    assert.equal(m[3] & 15, 2, label); // SERVFAIL
    assert.equal((m[6] << 8) | m[7], 0, label);
  };
  const fails = harness(db, async () => {
    throw new TypeError('network');
  });
  await servfail(await fails.call(`/dns-query/${id}?dns=${b64url(query('a.test'))}`), 'throws');
  assert.equal(fails.upstreamCalls.length, 2);
  const post = await fails.call(`/dns-query/${id}`, { method: 'POST', body: query('b.test', 28, true) });
  await servfail(post, 'POST');
  // Not a DNS query we can read: nothing to put a SERVFAIL around.
  assert.equal((await fails.call(`/dns-query/${id}?dns=AAAA`)).status, 502);

  const five = harness(db, async () => new Response('busy', { status: 503 }));
  await servfail(await five.call(`/dns-query/${id}?dns=${b64url(query('a.test'))}`), '503');
  assert.equal(five.upstreamCalls.length, 2);

  let n = 0;
  const flaky = harness(db, async (url, init) => (n++ === 0 ? Promise.reject(new TypeError('reset')) : okUpstream(url, init)));
  assert.deepEqual([...new Uint8Array(await (await flaky.call(`/dns-query/${id}?dns=${b64url(query('a.test'))}`)).arrayBuffer())], [1, 2, 3]);

  // A 4xx from upstream (bad query) is passed on as before.
  const bad = harness(db, async () => new Response('bad', { status: 400 }));
  assert.equal((await bad.call(`/dns-query/${id}?dns=${b64url(query('a.test'))}`)).status, 400);

  const before = timing.upstreamMs;
  timing.upstreamMs = 100;
  try {
    const hang = harness(db, (_url, init) => new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))));
    const t0 = performance.now();
    await servfail(await hang.call(`/dns-query/${id}?dns=${b64url(query('a.test'))}`), 'hangs');
    assert.ok(performance.now() - t0 < 1000);
    assert.equal(hang.upstreamCalls.length, 1); // no retry after the time is up
  } finally {
    timing.upstreamMs = before;
  }
  // Lookups are still stored while upstream is down.
  assert.ok((db.sql.prepare('SELECT count(*) AS n FROM lookups').get() as { n: number }).n >= 2);
});

test('odd queries: padded GET, oversized or empty POST, bad method, wrong paths', async () => {
  const db = fakeD1();
  const h = harness(db);
  const id = await deriveId('p'.repeat(43));
  const padded = Buffer.from(query('pad.test')).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  assert.ok(padded.endsWith('='));
  assert.equal((await h.call(`/dns-query/${id}?dns=${padded}`)).status, 200);
  assert.ok(db.sql.prepare('SELECT 1 FROM lookups WHERE domain = ?').get('pad.test'));
  assert.ok(!h.upstreamCalls[0].includes('%3D'), 'padding is not forwarded');

  const big = new Uint8Array(70_000);
  assert.equal((await h.call(`/dns-query/${id}`, { method: 'POST', body: big })).status, 400);
  const stream = new ReadableStream({
    start(c) {
      for (let i = 0; i < 20; i++) c.enqueue(new Uint8Array(10_000));
      c.close();
    },
  });
  const chunked = await h.call(`/dns-query/${id}`, { method: 'POST', body: stream, duplex: 'half' } as RequestInit);
  assert.equal(chunked.status, 400);
  assert.equal((await h.call(`/dns-query/${id}`, { method: 'POST', body: new Uint8Array(0) })).status, 400);
  assert.equal((await h.call(`/dns-query/${id}`, { method: 'PUT', body: query('a.test') })).status, 405);
  assert.equal((await h.call(`/dns-query/${id}`)).status, 400);
  for (const p of [`/dns-query/${id}/`, `/dns-query/${id.toUpperCase()}`, '/dns-query/', `/dns-query/${id}x`]) assert.equal((await h.call(p)).status, 404, p);
  assert.equal(h.upstreamCalls.length, 1);

  const { secret } = await newId(h);
  const huge = JSON.stringify({ domain: 'a.test', pad: 'x'.repeat(10_000) });
  assert.equal((await h.call('/blocks', { method: 'POST', headers: auth(secret), body: huge })).status, 400);
  assert.equal((await h.call('/blocks', { method: 'POST', headers: auth(secret), body: '{not json' })).status, 400);
});

test('hourly purge deletes lookups older than 24 h only, and never the block list', async () => {
  const db = fakeD1();
  const now = Math.floor(Date.now() / 1000);
  const id = await deriveId('c'.repeat(43));
  for (const [age, d] of [[86_400 + 5, 'old.test'], [86_400 - 60, 'young.test'], [10, 'new.test']] as const) await store(db, id, now - age, d);
  db.sql.prepare('INSERT INTO blocks (id, domain) VALUES (?, ?)').run(id, 'kept.test');
  await worker.scheduled({}, { DB: db, UPSTREAM: '' });
  assert.deepEqual(db.sql.prepare('SELECT domain FROM lookups ORDER BY ts').all().map((r) => r.domain), ['young.test', 'new.test']);
  assert.deepEqual(db.sql.prepare('SELECT domain FROM blocks').all().map((r) => r.domain), ['kept.test']);
});

test('logs parameters: bad since or cursor is 400, limit is clamped, cursor pages on', async () => {
  const db = fakeD1();
  const h = harness(db);
  const { secret, id } = await newId(h);
  const now = Math.floor(Date.now() / 1000);
  for (let i = 0; i < 7; i++) await store(db, id, now - i, `d${i}.test`);
  const get = (q: string) => h.call(`/logs${q}`, { headers: auth(secret) });
  assert.equal((await get('?since=yesterday')).status, 400);
  for (const c of ['abc', '~x', '12x~a.test']) assert.equal((await get(`?cursor=${c}`)).status, 400, c);
  const first = (await (await get('?limit=5')).json()) as { data: { domain: string }[]; meta: { cursor: string } };
  assert.equal(first.data.length, 5);
  const rest = (await (await get(`?limit=5&cursor=${encodeURIComponent(first.meta.cursor)}`)).json()) as { data: unknown[]; meta: { cursor: null } };
  assert.equal(rest.data.length, 2);
  assert.equal(rest.meta.cursor, null);
  assert.equal(((await (await get('?limit=-3')).json()) as { data: unknown[] }).data.length, 1);
  assert.equal(((await (await get('?limit=0')).json()) as { data: unknown[] }).data.length, 7); // 0 = default
  assert.equal(((await (await get('?limit=junk')).json()) as { data: unknown[] }).data.length, 7);
  assert.equal(((await (await get(`?since=${new Date((now + 60) * 1000).toISOString()}`)).json()) as { data: unknown[] }).data.length, 0);
});

test('logs need the secret; the profile contains only the id', async () => {
  const h = harness(fakeD1());
  assert.equal((await h.call('/logs')).status, 401);
  const { secret, id } = (await (await h.call('/new', { method: 'POST' })).json()) as { secret: string; id: string };
  assert.equal((await h.call('/logs', { headers: { authorization: `Bearer ${id}` } })).status, 401);
  const p = await h.call(`/profile/${id}`);
  assert.equal(p.headers.get('content-type'), 'application/x-apple-aspen-config');
  const xml = await p.text();
  assert.ok(xml.includes(`https://dns.test/dns-query/${id}</string>`));
  assert.ok(xml.includes('com.apple.dnsSettings.managed'));
  assert.ok(!xml.includes(secret));
  assert.equal((await h.call('/profile/not-an-id')).status, 404);
});

const bytes = async (r: Response) => new Uint8Array(await r.arrayBuffer());
const rcode = (m: Uint8Array) => m[3] & 15;
const ancount = (m: Uint8Array) => (m[6] << 8) | m[7];
const auth = (secret: string) => ({ authorization: `Bearer ${secret}` });

async function newId(h: ReturnType<typeof harness>) {
  return (await (await h.call('/new', { method: 'POST' })).json()) as { secret: string; id: string };
}
const block = (h: ReturnType<typeof harness>, secret: string, domain: string) =>
  h.call('/blocks', { method: 'POST', headers: auth(secret), body: JSON.stringify({ domain }) });

test('blocked domain and subdomains: A 0.0.0.0, AAAA ::, HTTPS no records; others forwarded', async () => {
  const db = fakeD1();
  const h = harness(db);
  const { secret, id } = await newId(h);
  assert.equal((await block(h, secret, 'Tracker.Test.')).status, 200);
  const dns = (name: string, type = 1, opt = false) => h.call(`/dns-query/${id}?dns=${b64url(query(name, type, opt))}`);

  const a = await bytes(await dns('ads.tracker.test'));
  assert.deepEqual([a[0], a[1]], [0x12, 0x34]);
  assert.equal(a[2] & 0x80, 0x80); // QR
  assert.equal(rcode(a), 0);
  assert.equal(ancount(a), 1);
  assert.deepEqual([...a.slice(-4)], [0, 0, 0, 0]);
  const ttlAt = a.length - 4 - 2 - 4;
  assert.equal(new DataView(a.buffer).getUint32(ttlAt), 60);

  const aaaa = await bytes(await dns('tracker.test', 28, true));
  assert.equal(ancount(aaaa), 1);
  assert.equal((aaaa[10] << 8) | aaaa[11], 1); // OPT echoed
  assert.deepEqual([...aaaa.slice(-11 - 16, -11)], new Array(16).fill(0));

  const https = await bytes(await dns('x.ads.tracker.test', 65));
  assert.equal(rcode(https), 0);
  assert.equal(ancount(https), 0);

  assert.equal(h.upstreamCalls.length, 3); // started in parallel, answer not used
  for (const name of ['nottracker.test', 'test', 'tracker.test.evil']) {
    assert.deepEqual([...(await bytes(await dns(name)))], [1, 2, 3], name);
  }
  // Another id is not affected.
  const other = await deriveId('z'.repeat(43));
  assert.deepEqual([...(await bytes(await h.call(`/dns-query/${other}?dns=${b64url(query('ads.tracker.test'))}`)))], [1, 2, 3]);

  const logs = (await (await h.call('/logs?since=-1h', { headers: auth(secret) })).json()) as { data: { domain: string; status: string }[] };
  const status = Object.fromEntries(logs.data.map((d) => [d.domain, d.status]));
  assert.equal(status['ads.tracker.test'], 'blocked');
  assert.equal(status['x.ads.tracker.test'], 'blocked');
  assert.equal(status['nottracker.test'], 'default');
});

test('a lookup blocked later in the same second marks the row blocked', async () => {
  const db = fakeD1();
  const id = await deriveId('w'.repeat(43));
  await store(db, id, 100, 'a.test');
  await store(db, id, 100, 'a.test', true);
  await store(db, id, 100, 'a.test');
  await store(db, id, 101, 'b.test', true);
  assert.deepEqual(db.sql.prepare('SELECT ts, domain, blocked FROM lookups ORDER BY ts').all().map((r) => ({ ...r })), [
    { ts: 100, domain: 'a.test', blocked: 1 },
    { ts: 101, domain: 'b.test', blocked: 1 },
  ]);
});

test('block list needs the secret; add, list, remove; unblock applies at once', async () => {
  const db = fakeD1();
  const h = harness(db);
  const { secret, id } = await newId(h);
  assert.equal((await h.call('/blocks')).status, 401);
  assert.equal((await h.call('/blocks', { method: 'POST', headers: auth(id), body: '{"domain":"a.test"}' })).status, 401);
  assert.equal((await h.call('/blocks/a.test', { method: 'DELETE' })).status, 401);

  await block(h, secret, 'b.test');
  await block(h, secret, 'a.test');
  await block(h, secret, 'a.test');
  const list = (await (await h.call('/blocks', { headers: auth(secret) })).json()) as { id: string; data: string[] };
  assert.deepEqual(list, { id, data: ['a.test', 'b.test'] });

  const dns = () => h.call(`/dns-query/${id}?dns=${b64url(query('www.a.test'))}`);
  assert.equal(ancount(await bytes(await dns())), 1);
  assert.equal((await h.call('/blocks/a.test', { method: 'DELETE', headers: auth(secret) })).status, 200);
  assert.deepEqual([...(await bytes(await dns()))], [1, 2, 3]);
  assert.deepEqual(((await (await h.call('/blocks', { headers: auth(secret) })).json()) as { data: string[] }).data, ['b.test']);

  for (const bad of ['', 'com', 'a..test', 'a test.com', 'x'.repeat(64) + '.test', 42]) {
    const r = await h.call('/blocks', { method: 'POST', headers: auth(secret), body: JSON.stringify({ domain: bad }) });
    assert.equal(r.status, 400, String(bad));
  }
  assert.equal((await h.call('/blocks/%E0%A4%A', { method: 'DELETE', headers: auth(secret) })).status, 400);
});

test('block list limit: 500 domains, then 409 list full; re-adding one already listed is fine', async () => {
  const db = fakeD1();
  const h = harness(db);
  const { secret, id } = await newId(h);
  const ins = db.sql.prepare('INSERT INTO blocks (id, domain) VALUES (?, ?)');
  for (let i = 0; i < 499; i++) ins.run(id, `d${i}.test`);
  assert.equal((await block(h, secret, 'last.test')).status, 200);
  const full = await block(h, secret, 'one-more.test');
  assert.equal(full.status, 409);
  assert.deepEqual(await full.json(), { error: 'list full', limit: 500 });
  // Unblocking makes room again; other ids are not limited by this one.
  assert.equal((await h.call('/blocks/d0.test', { method: 'DELETE', headers: auth(secret) })).status, 200);
  assert.equal((await block(h, secret, 'one-more.test')).status, 200);
  const other = await newId(h);
  assert.equal((await block(h, other.secret, 'a.test')).status, 200);
});

test('the server never blocks its own domain', async () => {
  const db = fakeD1();
  const h = harness(db);
  const { secret, id } = await newId(h);
  for (const d of ['dns.test', 'DNS.test.']) assert.equal((await block(h, secret, d)).status, 409, d);
  assert.equal((await harness(db).call('/blocks', { method: 'POST', headers: auth(secret), body: '{"domain":"workers.dev"}' })).status, 200);
  const own = await worker.fetch(
    new Request('https://mycelium-dns.example.workers.dev/blocks', { method: 'POST', headers: auth(secret), body: '{"domain":"workers.dev"}' }),
    { DB: db, UPSTREAM: 'https://upstream.test/dns-query' },
    { waitUntil() {} },
  );
  assert.equal(own.status, 409); // a parent of the server's host
  // Even if such a row got in somehow, lookups of the server's own name are forwarded.
  db.sql.prepare('INSERT INTO blocks (id, domain) VALUES (?, ?)').run(id, 'dns.test');
  const res = await h.call(`/dns-query/${id}?dns=${b64url(query('dns.test'))}`);
  assert.deepEqual([...(await bytes(res))], [1, 2, 3]);
  // A subdomain of something else is still blockable.
  assert.equal((await block(h, secret, 'other.test')).status, 200);
});

test('database down or slow: DNS answered normally, little added delay, block list errors are 503', async () => {
  const h = harness(brokenD1);
  const { secret, id } = await newId(h);
  const ok = await h.call(`/dns-query/${id}?dns=${b64url(query('ads.tracker.test'))}`);
  assert.deepEqual([...(await bytes(ok))], [1, 2, 3]);
  assert.equal((await h.call('/blocks', { headers: auth(secret) })).status, 503);
  assert.equal((await block(h, secret, 'a.test')).status, 503);

  const hang: D1 = {
    prepare: () => {
      const s = { bind: () => s, run: () => new Promise(() => undefined), all: () => new Promise(() => undefined) };
      return s as never;
    },
  };
  const slowId = await deriveId('s'.repeat(43));
  const env: Env = { DB: hang, UPSTREAM: 'https://upstream.test/dns-query' };
  const t0 = performance.now();
  const res = await worker.fetch(new Request(`https://dns.test/dns-query/${slowId}?dns=${b64url(query('a.test'))}`), env, { waitUntil() {} });
  const first = performance.now() - t0;
  assert.deepEqual([...(await bytes(res))], [1, 2, 3]);
  assert.ok(first < 600, `first ${first} ms`);
  // While that read still hangs, the next lookups do not wait again.
  const t1 = performance.now();
  await worker.fetch(new Request(`https://dns.test/dns-query/${slowId}?dns=${b64url(query('b.test'))}`), env, { waitUntil() {} });
  assert.ok(performance.now() - t1 < 100);
});

test('block list read once per cache window, not per lookup', async () => {
  const db = fakeD1();
  let reads = 0;
  const counting: D1 = {
    prepare(q: string) {
      if (q.startsWith('SELECT domain FROM blocks')) reads++;
      return db.prepare(q);
    },
  };
  const h = harness(counting);
  const { secret, id } = await newId(h);
  await block(h, secret, 'tracker.test');
  for (let i = 0; i < 20; i++) await h.call(`/dns-query/${id}?dns=${b64url(query(`n${i}.example.test`))}`);
  assert.equal(reads, 1);
});

test('a block list read that never finishes is retried later, not trusted forever', async (t) => {
  const db = fakeD1();
  let reads = 0;
  const firstHangs: D1 = {
    prepare(q: string) {
      if (q.startsWith('SELECT domain FROM blocks') && reads++ === 0) {
        const s = { bind: () => s, run: () => new Promise(() => undefined), all: () => new Promise(() => undefined) };
        return s as never;
      }
      return db.prepare(q);
    },
  };
  const h = harness(firstHangs);
  const { secret, id } = await newId(harness(db));
  await block(harness(db), secret, 'stuck.test');
  const ask = async () => ancount(await bytes(await h.call(`/dns-query/${id}?dns=${b64url(query('x.stuck.test'))}`)));
  // The hanging read: answered normally after at most WAIT_MS. Pending promises are not awaited here.
  const env: Env = { DB: firstHangs, UPSTREAM: 'https://upstream.test/dns-query' };
  const first = await worker.fetch(new Request(`https://dns.test/dns-query/${id}?dns=${b64url(query('x.stuck.test'))}`), env, { waitUntil() {} });
  assert.deepEqual([...(await bytes(first))], [1, 2, 3]);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.mock.timers.tick(11_000);
  assert.equal(await ask(), 1); // a new read was started and it blocks
  assert.equal(reads, 2);
});

test('a change made while a read is in flight is not overwritten by that older read', async () => {
  const db = fakeD1();
  let release: () => void = () => undefined;
  let slow = true;
  const gated: D1 = {
    prepare(q: string) {
      const inner = db.prepare(q);
      if (!q.startsWith('SELECT domain FROM blocks') || !slow) return inner;
      slow = false;
      // Reads the list now (empty), hands it over only when released.
      const s = { bind: (...v: unknown[]) => (inner.bind(...v), s), run: () => inner.run(), all: async <T,>() => {
        const r = await inner.all<T>();
        await new Promise<void>((ok) => (release = ok));
        return r;
      } };
      return s as never;
    },
  };
  const env: Env = { DB: gated, UPSTREAM: 'https://upstream.test/dns-query' };
  const h = harness(gated);
  const { secret, id } = await newId(h);
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p) };
  // Lookup starts a read of the (still empty) list, which stays in flight.
  await worker.fetch(new Request(`https://dns.test/dns-query/${id}?dns=${b64url(query('a.late.test'))}`), env, ctx);
  assert.equal((await block(h, secret, 'late.test')).status, 200);
  release();
  await Promise.allSettled(pending);
  assert.equal(ancount(await bytes(await h.call(`/dns-query/${id}?dns=${b64url(query('a.late.test'))}`))), 1);
});

test('migration: a database from before blocking keeps its rows and works', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE lookups (id TEXT NOT NULL, ts INTEGER NOT NULL, domain TEXT NOT NULL, PRIMARY KEY (id, ts, domain)) WITHOUT ROWID;');
  const now = Math.floor(Date.now() / 1000);
  const id = await deriveId('m'.repeat(43));
  sql.prepare('INSERT INTO lookups (id, ts, domain) VALUES (?, ?, ?)').run(id, now - 5, 'old.example.test');
  sql.exec(readFileSync(new URL('../migrations/0001_blocking.sql', import.meta.url), 'utf8'));
  // The old Worker's insert still works after the migration (rollback is safe).
  sql.prepare('INSERT OR IGNORE INTO lookups (id, ts, domain) VALUES (?, ?, ?)').run(id, now - 4, 'older-worker.test');
  const page = await readPage({ prepare: (q) => wrap(sql, q) }, id, now - 60, null, 10);
  assert.deepEqual(page.data.map((d) => [d.domain, d.status]), [['older-worker.test', 'default'], ['old.example.test', 'default']]);
});

function wrap(sql: DatabaseSync, q: string) {
  let vals: unknown[] = [];
  const s = {
    bind(...v: unknown[]) {
      vals = v;
      return s;
    },
    run: async () => sql.prepare(q).run(...(vals as never[])),
    all: async <T>() => ({ results: sql.prepare(q).all(...(vals as never[])) as T[] }),
  };
  return s;
}

test('10,000 rows: paginated newest first, complete, fast pages', async () => {
  const db = fakeD1();
  const now = Math.floor(Date.now() / 1000);
  const id = await deriveId('y'.repeat(43));
  const ins = db.sql.prepare('INSERT INTO lookups (id, ts, domain) VALUES (?, ?, ?)');
  db.sql.exec('BEGIN');
  // 5 domains per second (ties) over 2,000 seconds, plus another id and expired rows that must not appear.
  for (let i = 0; i < 10_000; i++) ins.run(id, now - Math.floor(i / 5), `d${i % 5}.s${Math.floor(i / 5)}.test`);
  for (let i = 0; i < 500; i++) ins.run('other' + 'a'.repeat(19), now - i, `x${i}.test`);
  for (let i = 0; i < 500; i++) ins.run(id, now - 90_000 - i, `old${i}.test`);
  db.sql.exec('COMMIT');

  const seen: { timestamp: string; domain: string }[] = [];
  let cursor: string | null = null;
  let pages = 0;
  let slowest = 0;
  do {
    const t0 = performance.now();
    const page = await readPage(db, id, now - 86400, cursor, 1000);
    JSON.stringify(page);
    slowest = Math.max(slowest, performance.now() - t0);
    seen.push(...page.data);
    cursor = page.meta.cursor;
    pages++;
  } while (cursor);

  assert.equal(seen.length, 10_000);
  assert.equal(pages, 10);
  assert.equal(new Set(seen.map((r) => r.timestamp + r.domain)).size, 10_000);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i - 1].timestamp >= seen[i].timestamp);
  assert.ok(!seen.some((r) => r.domain.startsWith('old') || r.domain.startsWith('x')));
  console.log(`slowest page: ${slowest.toFixed(1)} ms (node:sqlite, includes JSON)`);
});
