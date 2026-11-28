// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// App client against the real Worker code (server/src) with in-memory SQLite. Fake data only, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { captureSource } from '../index';
import { mockConfig } from '../../mocks';
import { blockMyceliumDomain, createMyceliumSecret, fetchMyceliumBlocked, fetchMyceliumContacts, INSTALL_STEPS, isMyceliumConfig, MYCELIUM_SERVER, myceliumInstallUrl, unblockMyceliumDomain } from '../server';

// Loaded by URL so the app's tsc does not type-check server/ (it has its own tsconfig).
const { default: worker } = await import(new URL('../../../../server/src/index.ts', import.meta.url).href);
const { INSTALL_STEPS: pageSteps } = await import(new URL('../../../../server/src/profile.ts', import.meta.url).href);

test("Setup's install steps are the install page's steps", () => {
  assert.deepEqual(pageSteps.map((s) => s.replace(/<[^>]+>/g, '')), INSTALL_STEPS);
  assert.equal(myceliumInstallUrl('abcdefghijklmnopqrstuvwx'), `${MYCELIUM_SERVER}/install/abcdefghijklmnopqrstuvwx`);
});

function setup() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../../../../server/schema.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(q) {
      let vals = [];
      const s = { bind: (...v) => ((vals = v), s), run: async () => sql.prepare(q).run(...vals), all: async () => ({ results: sql.prepare(q).all(...vals) }) };
      return s;
    },
  };
  const env = { DB, UPSTREAM: 'https://upstream.test/dns-query' };
  const fetchImpl = (url, init) => worker.fetch(new Request(url, init), env, { waitUntil() {} });
  return { sql, opts: { fetchImpl, base: 'https://srv.test' } };
}

test('Mycelium and NextDNS configs are told apart', () => {
  assert.equal(isMyceliumConfig({ profileId: 'abcdefghijklmnopqrstuvwx', apiKey: 'k' }), true);
  assert.equal(isMyceliumConfig({ profileId: 'abc123', apiKey: 'k' }), false);
  assert.equal(captureSource(mockConfig), 'demo');
  assert.equal(captureSource({ profileId: 'abc123', apiKey: 'k' }), 'nextdns');
});

test('client reads 10,000 lookups newest first and classifies trackers', async () => {
  const { sql, opts } = setup();
  const { id, secret } = await createMyceliumSecret(opts);
  const now = Math.floor(Date.now() / 1000);
  const ins = sql.prepare('INSERT INTO lookups (id, ts, domain) VALUES (?, ?, ?)');
  sql.exec('BEGIN');
  for (let i = 0; i < 10_000; i++) ins.run(id, now - Math.floor(i / 4), i % 4 === 0 ? `s${i}.doubleclick.net` : `d${i}.example.test`);
  sql.exec('COMMIT');

  const got = await fetchMyceliumContacts({ profileId: id, apiKey: secret }, '-24h', opts);
  assert.equal(got.length, 10_000);
  assert.ok(got[0].timestamp >= got[got.length - 1].timestamp);
  assert.equal(got.filter((c) => c.company === 'Google').length, 2_500);
  assert.ok(got.every((c) => !('app' in c)));

  const recent = await fetchMyceliumContacts({ profileId: id, apiKey: secret }, new Date((now - 9) * 1000).toISOString(), opts);
  assert.equal(recent.length, 40);
});

test('block list through the real Worker: block, list, blocked status in lookups, unblock', async () => {
  const { opts } = setup();
  const { id, secret } = await createMyceliumSecret(opts);
  const config = { profileId: id, apiKey: secret };
  await blockMyceliumDomain(config, 'doubleclick.net', opts);
  assert.deepEqual(await fetchMyceliumBlocked(config, opts), ['doubleclick.net']);

  const dns = (name) => {
    const parts = name.split('.').flatMap((l) => [l.length, ...[...l].map((c) => c.charCodeAt(0))]);
    const q = Buffer.from([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, ...parts, 0, 0, 1, 0, 1]).toString('base64url');
    return opts.fetchImpl(`https://srv.test/dns-query/${id}?dns=${q}`);
  };
  globalThis.fetch = async () => new Response(new Uint8Array([1, 2, 3]));
  await dns('ad.doubleclick.net');
  await dns('example.test');
  const got = await fetchMyceliumContacts(config, '-1h', opts);
  const status = Object.fromEntries(got.map((c) => [c.domain, c.status]));
  assert.deepEqual(status, { 'ad.doubleclick.net': 'blocked', 'example.test': 'default' });

  await unblockMyceliumDomain(config, 'doubleclick.net', opts);
  assert.deepEqual(await fetchMyceliumBlocked(config, opts), []);
  await assert.rejects(blockMyceliumDomain(config, 'srv.test', opts), /runs the Mycelium server/);
  const other = 'x'.repeat(43);
  await assert.rejects(blockMyceliumDomain({ profileId: id, apiKey: other }, 'a.test', opts), (e) => /does not match/.test(e.message) && !e.message.includes(other));
  await assert.rejects(fetchMyceliumBlocked({ profileId: id, apiKey: 'short' }, opts), /rejected the saved secret/);
});

test('wrong secret or mismatched id gives a plain error without the secret', async () => {
  const { opts } = setup();
  const a = await createMyceliumSecret(opts);
  const b = await createMyceliumSecret(opts);
  await assert.rejects(fetchMyceliumContacts({ profileId: a.id, apiKey: b.secret }, '-1h', opts), (e) => /does not match/.test(e.message) && !e.message.includes(b.secret));
  await assert.rejects(fetchMyceliumContacts({ profileId: a.id, apiKey: 'short' }, '-1h', opts), /rejected the saved secret/);
  await assert.rejects(fetchMyceliumContacts({ profileId: a.id, apiKey: a.secret }, '-1h', { ...opts, base: '' }), /not set up/);
});
