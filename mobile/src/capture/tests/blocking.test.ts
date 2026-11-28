// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// Blocking API: NextDNS denylist against a fake NextDNS, demo refusal. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockDomain, canBlock, fetchBlocked, unblockDomain } from '../index';
import { mockConfig } from '../../mocks';
import { blockNextDnsDomain, fetchNextDnsBlocked, unblockNextDnsDomain } from '../nextdns';

const KEY = 'secret-key-123456';
const config = { profileId: 'abc123', apiKey: KEY };

/** Fake NextDNS denylist. `dupError`: POST of an existing id answers 200 with an errors array. */
function fakeNextDns({ key = KEY, dupError = true } = {}) {
  const list = new Map();
  const calls = [];
  const send = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    calls.push(`${method} ${u.pathname}`);
    if (init.headers['X-Api-Key'] !== key) return send(403, { errors: [{ code: 'forbidden' }] });
    const m = /^\/profiles\/abc123\/denylist(?:\/(.+))?$/.exec(u.pathname);
    if (!m) return send(404, { errors: [{ code: 'notFound' }] });
    const child = m[1] && decodeURIComponent(m[1]);
    if (method === 'GET' && !child) return send(200, { data: [...list].map(([id, active]) => ({ id, active })) });
    if (method === 'POST' && !child) {
      const { id, active } = JSON.parse(init.body);
      if (list.has(id) && dupError) return send(200, { errors: [{ code: 'duplicate' }] });
      list.set(id, active);
      return send(200, { data: { id, active } });
    }
    if (method === 'PATCH' && child && list.has(child)) {
      list.set(child, JSON.parse(init.body).active);
      return send(204);
    }
    if (method === 'DELETE' && child) return list.delete(child) ? send(204) : send(404, { errors: [{ code: 'notFound' }] });
    return send(400, { errors: [{ code: 'invalid' }] });
  };
  return { list, calls, fetchImpl };
}

test('canBlock: live sources only', () => {
  assert.equal(canBlock('mycelium'), true);
  assert.equal(canBlock('nextdns'), true);
  assert.equal(canBlock('demo'), false);
  assert.equal(canBlock(null), false);
});

test('demo config never blocks and bad domains are refused before any call', async () => {
  await assert.rejects(fetchBlocked(mockConfig), /Demo data/);
  await assert.rejects(blockDomain(mockConfig, 'doubleclick.net'), /Demo data/);
  await assert.rejects(unblockDomain(mockConfig, 'doubleclick.net'), /Demo data/);
  await assert.rejects(blockDomain(config, 'com'), /not a domain/);
  await assert.rejects(blockDomain(config, 'a b.com'), /not a domain/);
});

test('NextDNS: block, list active only, re-block existing and inactive, unblock', async () => {
  const f = fakeNextDns();
  await blockNextDnsDomain(config, 'doubleclick.net', f.fetchImpl);
  assert.deepEqual(await fetchNextDnsBlocked(config, f.fetchImpl), ['doubleclick.net']);
  assert.ok(f.calls.includes('POST /profiles/abc123/denylist'));

  await blockNextDnsDomain(config, 'doubleclick.net', f.fetchImpl); // duplicate: fine
  f.list.set('facebook.net', false);
  assert.deepEqual(await fetchNextDnsBlocked(config, f.fetchImpl), ['doubleclick.net']);
  await blockNextDnsDomain(config, 'facebook.net', f.fetchImpl); // inactive -> activated
  assert.equal(f.list.get('facebook.net'), true);

  await unblockNextDnsDomain(config, 'doubleclick.net', f.fetchImpl);
  assert.ok(f.calls.includes('DELETE /profiles/abc123/denylist/doubleclick.net'));
  await unblockNextDnsDomain(config, 'doubleclick.net', f.fetchImpl); // already gone: fine
  assert.deepEqual(await fetchNextDnsBlocked(config, f.fetchImpl), ['facebook.net']);
});

test('NextDNS errors are plain and never contain the key', async () => {
  const f = fakeNextDns({ key: 'other' });
  const noKey = (re) => (e) => re.test(e.message) && !e.message.includes(KEY);
  await assert.rejects(fetchNextDnsBlocked(config, f.fetchImpl), noKey(/rejected the API key/));
  await assert.rejects(blockNextDnsDomain(config, 'a.test', f.fetchImpl), noKey(/rejected the API key/));
  await assert.rejects(unblockNextDnsDomain(config, 'a.test', f.fetchImpl), noKey(/rejected the API key/));
  const down = async () => {
    throw new Error(`boom ${KEY}`);
  };
  await assert.rejects(fetchNextDnsBlocked(config, down), noKey(/Could not reach NextDNS/));
});
