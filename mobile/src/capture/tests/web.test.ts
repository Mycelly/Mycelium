// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// The website (server/public/lib.js) must give the same results as the app's capture code. Fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize as appSummarize } from '../summarize';
import { parsePrivacyReport } from '../privacyReport';
import { matchTracker, trackers as appTrackers } from '../trackers';

const web = await import(new URL('../../../../server/public/lib.js', import.meta.url).href);
const { deriveId: serverDeriveId } = await import(new URL('../../../../server/src/logs.ts', import.meta.url).href);
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const webTrackers = web.parseTrackers(JSON.parse(read('../../../../server/public/trackers.json')));

test('website trackers.json is in sync with the engine copy', () => {
  assert.deepEqual(JSON.parse(read('../../../../server/public/trackers.json')), JSON.parse(read('../../../../engine/src/main/assets/trackers.json')),
    'run: cp engine/src/main/assets/trackers.json server/public/trackers.json');
});

test('website matching equals the app for every list entry and subdomains', () => {
  const domains = [...appTrackers.keys()].flatMap((d) => [d, `x.${d}`, `A.B.${d.toUpperCase()}.`]).concat(['clean.example', 'com', '']);
  for (const d of domains) {
    const a = matchTracker(d);
    const app = a && ['ads', 'analytics', 'fingerprinting', 'social'].includes(a.category) ? a.company : null;
    assert.equal(web.matchTracker(d, webTrackers)?.company ?? null, app, d);
  }
});

test('website App Privacy Report summary equals the app', () => {
  const text = read('../fixtures/privacy-report.ndjson');
  const a = appSummarize(parsePrivacyReport(text));
  const w = web.summarize(web.parsePrivacyReport(text, webTrackers));
  assert.equal(w.total, a.totalRequests);
  assert.equal(w.trackerHits, a.trackerRequests);
  const norm = (cs) => cs.map((c) => ({ company: c.company, category: c.category, hits: c.hits, domains: [...c.domains].sort(), apps: [...c.apps].sort(), lastSeen: c.lastSeen }));
  assert.deepEqual(norm(w.companies), norm(a.companies));
  assert.throws(() => web.parsePrivacyReport('hello\nworld', webTrackers), /does not look like an App Privacy Report/);
});

test('website derives the same id as the server', async () => {
  for (const s of ['a'.repeat(43), 'Z9_-'.repeat(10) + 'abc', 'q'.repeat(43)]) assert.equal(await web.deriveId(s), await serverDeriveId(s));
});

test('mergeLogs drops duplicates and classifies', () => {
  const seen = new Map();
  const rows = [{ timestamp: '2026-11-28T10:00:00.000Z', domain: 'stats.g.doubleclick.net' }, { timestamp: '2026-11-28T10:00:00.000Z', domain: 'clean.example' }];
  assert.equal(web.mergeLogs(seen, rows, webTrackers), 2);
  assert.equal(web.mergeLogs(seen, rows, webTrackers), 0);
  assert.equal(seen.get('2026-11-28T10:00:00.000Z|stats.g.doubleclick.net').company, 'Google');
  assert.equal(seen.get('2026-11-28T10:00:00.000Z|stats.g.doubleclick.net').blocked, undefined);
  // The same row read again after it was blocked in that second (server upsert) turns blocked, without counting twice.
  assert.equal(web.mergeLogs(seen, [{ ...rows[0], status: 'blocked' }], webTrackers), 0);
  assert.equal(seen.get('2026-11-28T10:00:00.000Z|stats.g.doubleclick.net').blocked, true);
  web.mergeLogs(seen, [{ timestamp: '2026-11-28T10:00:01.000Z', domain: 'ad.doubleclick.net', status: 'blocked' }], webTrackers);
  assert.equal(seen.get('2026-11-28T10:00:01.000Z|ad.doubleclick.net').blocked, true);
});

test('website blocking status equals the app on the Mycelium server (only your own list counts)', async () => {
  const { toContact } = await import('../nextdns');
  const { blockingView } = await import('../../ui/blockingView');
  const rows = [
    { timestamp: '2026-11-28T10:00:00.000Z', domain: 'stats.g.doubleclick.net', status: 'blocked' },
    { timestamp: '2026-11-28T10:00:01.000Z', domain: 'stats.g.doubleclick.net' },
    { timestamp: '2026-11-28T10:00:02.000Z', domain: 'ad.doubleclick.net' },
    { timestamp: '2026-11-28T10:00:03.000Z', domain: 'graph.facebook.com' },
    { timestamp: '2026-11-28T10:00:04.000Z', domain: 'clean.example' },
  ];
  const seen = new Map();
  web.mergeLogs(seen, rows, webTrackers);
  for (const yours of [new Set(), new Set(['doubleclick.net']), new Set(['ad.doubleclick.net', 'graph.facebook.com'])]) {
    const app = blockingView(rows.map(toContact), yours, new Set(), false).domains
      .map((d) => [d.domain, d.company, d.hits, d.status === 'yours']).sort();
    const w = web.trackerDomains([...seen.values()], yours)
      .map((d) => [d.domain, d.company, d.hits, d.blockedBy !== null]).sort();
    assert.deepEqual(w, app, [...yours].join());
  }
});

test('website and app agree on Shield: refused, allowed, your list, and the proof count', async () => {
  const { toContact } = await import('../nextdns');
  const { blockingView } = await import('../../ui/blockingView');
  const rows = [
    { timestamp: '2026-11-28T10:00:00.000Z', domain: 'stats.g.doubleclick.net' },
    { timestamp: '2026-11-28T10:00:01.000Z', domain: 'stats.g.doubleclick.net', status: 'blocked' },
    { timestamp: '2026-11-28T10:00:02.000Z', domain: 'ad.doubleclick.net', status: 'blocked' },
    { timestamp: '2026-11-28T10:00:03.000Z', domain: 'graph.facebook.com' },
  ];
  const seen = new Map();
  web.mergeLogs(seen, rows, webTrackers);
  for (const [yours, allow] of [[[], []], [['facebook.com'], ['doubleclick.net']], [[], ['ad.doubleclick.net']]]) {
    const app = blockingView(rows.map(toContact), new Set(yours), new Set(), false, { on: true, allow: new Set(allow) }).domains
      .map((d) => [d.domain, d.status === 'yours' ? 'list' : d.status === 'allowed' ? 'allowed' : d.status === 'shield' ? 'shield' : 'needs', d.refused]).sort();
    const w = web.trackerDomains([...seen.values()], new Set(yours), '', { on: true, allow: new Set(allow) })
      .map((d) => [d.domain, d.blockedBy ? 'list' : d.allowedBy ? 'allowed' : d.shielded ? 'shield' : 'needs', d.refused]).sort();
    assert.deepEqual(w, app, `${yours} / ${allow}`);
  }
});
