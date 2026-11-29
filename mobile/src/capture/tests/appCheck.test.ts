// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// App check: window + look-back logic, a run against the real Worker code (in-memory D1), saved history. Fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { files } from './stubs/expo-file-system.mjs';
import { mockConfig } from '../../mocks';
import { BASELINE_MS, runAppCheck, summarizeAppCheck } from '../appCheck';
import { deleteAppCheck, loadAppChecks, MAX_CHECKS, saveAppCheck } from '../appCheckStore';
import { createMyceliumSecret } from '../server';

const at = (ms) => new Date(ms).toISOString();
const c = (ms, domain, company = null, status = 'default', category = company ? 'analytics' : null) => ({ timestamp: at(ms), domain, company, category, status });

test('summary: only the window counts; look-back domains are "before"; fresh companies first', () => {
  const start = Date.parse('2026-11-29T10:00:00Z');
  const end = start + 60_000;
  const contacts = [
    c(start - BASELINE_MS - 1000, 'graph.facebook.com', 'Meta'), // older than the look-back: ignored
    c(start - 30_000, 'app-measurement.com', 'Google'), // look-back
    c(start + 1000, 'app-measurement.com', 'Google'),
    c(start + 2000, 'app-measurement.com', 'Google', 'blocked'),
    c(start + 3000, 'api.mixpanel.com', 'Mixpanel'),
    c(start + 4000, 'example.com'),
    c(end, 'API.Mixpanel.com', 'Mixpanel', 'blocked'), // end is inclusive, case folded
    c(end + 1000, 'sdk.iad-01.braze.com', 'Braze'), // after Stop: ignored
  ];
  const r = summarizeAppCheck('  TikTok ', at(start), at(end), contacts);
  assert.equal(r.app, 'TikTok');
  assert.equal(r.lookups, 5);
  assert.equal(r.trackerLookups, 4);
  assert.equal(r.refused, 2);
  assert.equal(r.freshCompanies, 1);
  assert.deepEqual(r.companies.map((x) => [x.company, x.hits, x.refused, x.fresh]), [['Mixpanel', 2, 1, true], ['Google', 2, 1, false]]);
  assert.deepEqual(r.companies[0].domains, [{ domain: 'api.mixpanel.com', hits: 2, refused: 1, before: false }]);
  assert.equal(r.companies[1].domains[0].before, true);
  assert.equal(summarizeAppCheck('', at(start), at(end), []).app, 'App');
  assert.equal(summarizeAppCheck('', at(start), at(end), []).companies.length, 0);
});

test('run: reads the window and the look-back from the real Worker code', async () => {
  const { default: worker } = await import(new URL('../../../../server/src/index.ts', import.meta.url).href);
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
  const saved = globalThis.fetch;
  globalThis.fetch = async (url, init) => worker.fetch(new Request(url, init), env, { waitUntil() {} });
  try {
    const { id, secret } = await createMyceliumSecret();
    const config = { profileId: id, apiKey: secret };
    const now = Math.floor(Date.now() / 1000);
    const row = sql.prepare('INSERT INTO lookups (id, ts, domain, blocked) VALUES (?, ?, ?, ?)');
    row.run(id, now - 60, 'app-measurement.com', 0); // look-back
    row.run(id, now - 20, 'app-measurement.com', 0);
    row.run(id, now - 10, 'graph.facebook.com', 1);
    row.run(id, now - 5, 'example.com', 0);
    const r = await runAppCheck(config, 'Instagram', at((now - 30) * 1000), at(now * 1000));
    assert.equal(r.lookups, 3);
    assert.equal(r.trackerLookups, 2);
    assert.equal(r.refused, 1);
    assert.deepEqual(r.companies.map((x) => [x.company, x.fresh]), [['Meta', true], ['Google', false]]);
    await assert.rejects(runAppCheck(config, 'x', at(now * 1000), at(now * 1000)), /after you started/);
  } finally {
    globalThis.fetch = saved;
  }
});

test('run: demo data is refused, never faked', async () => {
  await assert.rejects(runAppCheck(mockConfig, 'TikTok', at(0), at(1000)), /needs monitoring/);
});

test('history: newest first, same id replaced, at most 20, delete, broken file = empty', async () => {
  files.clear();
  assert.deepEqual(await loadAppChecks(), []);
  const r = (n) => summarizeAppCheck(`App ${n}`, at(n * 1000), at(n * 1000 + 500), []);
  for (let n = 1; n <= MAX_CHECKS + 2; n++) await saveAppCheck(r(n));
  let list = await loadAppChecks();
  assert.equal(list.length, MAX_CHECKS);
  assert.equal(list[0].app, `App ${MAX_CHECKS + 2}`);
  await saveAppCheck({ ...r(MAX_CHECKS + 2), app: 'Renamed' });
  list = await loadAppChecks();
  assert.equal(list.length, MAX_CHECKS);
  assert.equal(list[0].app, 'Renamed');
  list = await deleteAppCheck(list[0].id);
  assert.equal(list.length, MAX_CHECKS - 1);
  for (const k of files.keys()) files.set(k, '{not json');
  assert.deepEqual(await loadAppChecks(), []);
});
