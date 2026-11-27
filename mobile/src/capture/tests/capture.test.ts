// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// Run from mobile/: node --import ./src/capture/tests/register.mjs --test src/capture/tests/
// Fake data only. Never put real logs or keys here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchContacts, summarize } from '../index';
import { fetchNextDnsContacts, toContact } from '../nextdns';
import { matchTracker, parseTrackers, suffixes, trackers } from '../trackers';
import { mockConfig, mockContacts, mockSummary } from '../../mocks';
import type { CaptureConfig, Contact } from '../../types';

const config: CaptureConfig = { profileId: 'abc123', apiKey: 'test-secret-key-123' };

test('trackers.json is in sync with the engine copy', () => {
  const engine = readFileSync(new URL('../../../../engine/src/main/assets/trackers.json', import.meta.url), 'utf8');
  const local = readFileSync(new URL('../trackers.json', import.meta.url), 'utf8');
  // Compare parsed JSON so CRLF checkouts (Windows autocrlf) still pass.
  assert.deepEqual(JSON.parse(local), JSON.parse(engine), 'run: cp engine/src/main/assets/trackers.json mobile/src/capture/trackers.json');
});

test('suffixes and matching follow Trackers.kt', () => {
  assert.deepEqual(suffixes(' A.B.x.COM. '), ['a.b.x.com', 'b.x.com', 'x.com', 'com']);
  const list = parseTrackers({ 'tracker.example': { company: 'Ads Co', category: 'ads' }, 'deep.tracker.example': { company: 'Deep Co', category: 'analytics' } });
  assert.equal(matchTracker('cdn.tracker.example', list)?.company, 'Ads Co');
  assert.equal(matchTracker('x.deep.tracker.example', list)?.company, 'Deep Co');
  assert.equal(matchTracker('nottracker.example', list), null);
  assert.ok(trackers.size > 100);
});

test('toContact classifies with the real list and keeps status', () => {
  assert.deepEqual(toContact({ timestamp: '2026-01-01T00:00:00Z', domain: 'GoogleAds.G.DoubleClick.net.', status: 'blocked' }),
    { domain: 'googleads.g.doubleclick.net', company: 'Google', category: 'ads', timestamp: '2026-01-01T00:00:00Z', status: 'blocked' });
  const plain = toContact({ timestamp: '2026-01-01T00:00:00Z', domain: 'clean.example', status: 'weird' });
  assert.equal(plain.company, null);
  assert.equal(plain.status, 'default');
  assert.equal('app' in plain, false);
});

test('toContact agrees with the demo contacts', () => {
  for (const c of mockContacts) {
    const r = toContact({ timestamp: c.timestamp, domain: c.domain, status: c.status });
    assert.deepEqual([r.company, r.category], [c.company, c.category], c.domain);
  }
});

test('summarize(mockContacts) gives mockSummary', () => {
  const s = summarize(mockContacts, new Date(mockSummary.updatedAt));
  assert.deepEqual(s, mockSummary);
});

test('summarize: empty input, apps, majority category', () => {
  assert.deepEqual(summarize([], new Date(0)), { totalRequests: 0, trackerRequests: 0, companies: [], updatedAt: new Date(0).toISOString() });
  const c = (domain: string, category: string, ts: string, app?: string): Contact => ({ domain, company: 'X', category, timestamp: ts, status: 'default', ...(app ? { app } : {}) });
  const s = summarize([c('a.example', 'ads', '2026-01-01T00:00:01Z', 'app.one'), c('b.example', 'analytics', '2026-01-01T00:00:03Z'), c('b.example', 'analytics', '2026-01-01T00:00:02Z', 'app.two')]);
  assert.deepEqual(s.companies[0], { company: 'X', category: 'analytics', hits: 3, domains: ['b.example', 'a.example'], apps: ['app.two', 'app.one'], lastSeen: '2026-01-01T00:00:03Z' });
});

type Call = { url: string; key: string | null };
function fakeFetch(pages: object[], status = 200) {
  const calls: Call[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, key: new Headers(init?.headers).get('X-Api-Key') });
    return new Response(JSON.stringify(pages[calls.length - 1] ?? {}), { status });
  }) as typeof fetch;
  return { impl, calls };
}

test('fetchNextDnsContacts: params, header, pagination', async () => {
  const { impl, calls } = fakeFetch([
    { data: [{ timestamp: '2026-01-01T00:00:02Z', domain: 'app-measurement.com', status: 'default' }], meta: { pagination: { cursor: 'next1' } } },
    { data: [{ timestamp: '2026-01-01T00:00:01Z', domain: 'clean.example', status: 'default' }, { bogus: true }], meta: { pagination: { cursor: null } } },
  ]);
  const out = await fetchNextDnsContacts(config, '-1h', impl);
  assert.deepEqual(out.map((c) => [c.domain, c.company]), [['app-measurement.com', 'Google'], ['clean.example', null]]);
  assert.equal(calls.length, 2);
  const u = new URL(calls[0].url);
  assert.equal(u.origin + u.pathname, 'https://api.nextdns.io/profiles/abc123/logs');
  assert.deepEqual([u.searchParams.get('from'), u.searchParams.get('limit'), u.searchParams.get('raw')], ['-1h', '1000', null]);
  assert.equal(new URL(calls[1].url).searchParams.get('cursor'), 'next1');
  assert.equal(calls[0].key, config.apiKey);
});

test('fetchNextDnsContacts: errors never contain the key', async () => {
  for (const [status, body] of [[401, {}], [404, {}], [400, { errors: [{ code: 'invalid', detail: config.apiKey, source: { parameter: 'from' } }] }]] as const) {
    const { impl } = fakeFetch([body], status);
    await assert.rejects(fetchNextDnsContacts(config, undefined, impl), (e: Error) => !e.message.includes(config.apiKey));
  }
  const down = (async () => { throw new Error(`boom ${config.apiKey}`); }) as typeof fetch;
  await assert.rejects(fetchNextDnsContacts(config, undefined, down), (e: Error) => !e.message.includes(config.apiKey));
  await assert.rejects(fetchNextDnsContacts({ profileId: ' ', apiKey: 'k' }), /profile ID and API key/);
});

test('fetchContacts(mockConfig) returns demo data without network', async () => {
  assert.equal(await fetchContacts(mockConfig), mockContacts);
});
