// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// Fake fixture only (fixtures/privacy-report.ndjson). Never put a real report here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importPrivacyReport, summarize } from '../index';
import { byPermission, parsePrivacyAccess } from '../privacyReport';

const fixture = readFileSync(new URL('../fixtures/privacy-report.ndjson', import.meta.url), 'utf8');

test('parses networkActivity rows, one contact per hit, newest first, UTC timestamps', () => {
  const c = importPrivacyReport(fixture);
  assert.deepEqual(c.map((x) => [x.domain, x.app, x.timestamp]), [
    ['api.weather.example', 'com.example.weather', '2026-11-28T07:30:00.000Z'],
    ['connect.facebook.net', 'com.example.browser', '2026-11-28T07:15:00.000Z'],
    ['connect.facebook.net', 'com.example.browser', '2026-11-28T07:15:00.000Z'],
    ['app-measurement.com', 'com.example.weather', '2026-11-28T06:00:00.000Z'],
    ['app-measurement.com', 'com.example.weather', '2026-11-28T06:00:00.000Z'],
    ['app-measurement.com', 'com.example.weather', '2026-11-28T06:00:00.000Z'],
  ]);
  assert.deepEqual(c[1], { domain: 'connect.facebook.net', company: 'Meta', category: 'social', timestamp: '2026-11-28T07:15:00.000Z', status: 'default', app: 'com.example.browser' });
  assert.equal(c[0].company, null);
  assert.notEqual(c[3], c[4]); // separate objects
});

test('summary lists apps per company', () => {
  const s = summarize(importPrivacyReport(fixture), new Date(0));
  assert.equal(s.totalRequests, 6);
  assert.equal(s.trackerRequests, 5);
  assert.deepEqual(s.companies.map((x) => [x.company, x.hits, x.apps]), [['Google', 3, ['com.example.weather']], ['Meta', 2, ['com.example.browser']]]);
});

test('CRLF and BOM are fine; report with only access rows gives []', () => {
  assert.equal(importPrivacyReport('﻿' + fixture.replace(/\n/g, '\r\n')).length, 6);
  assert.deepEqual(importPrivacyReport(fixture.split('\n')[0]), []);
});

test('non-report text throws a plain message', () => {
  for (const t of ['', 'hello', '{"a":1}\n[1,2]']) assert.throws(() => importPrivacyReport(t), /does not look like an App Privacy Report/);
});

test('a damaged row with huge or non-finite hits is capped, never hangs', async () => {
  const { MAX_HITS_PER_ROW } = await import('../privacyReport');
  const row = (hits) => JSON.stringify({ type: 'networkActivity', domain: 'x.example', bundleID: 'com.example.app', hits, timeStamp: '2026-11-28T10:00:00Z' });
  assert.equal(importPrivacyReport(row(1e12)).length, MAX_HITS_PER_ROW);
  assert.equal(importPrivacyReport(row(Infinity)).length, 1);
  assert.equal(importPrivacyReport(row(-5)).length, 1);
});

test('parses access rows: one per use, end-only kept, broken rows skipped, newest first, UTC', () => {
  assert.deepEqual(parsePrivacyAccess(fixture), [
    { app: 'com.example.browser', permission: 'microphone', timestamp: '2026-11-28T07:20:00.000Z' },
    { app: 'com.example.browser', permission: 'camera', timestamp: '2026-11-28T07:10:00.000Z' },
    { app: 'com.example.weather', permission: 'location', timestamp: '2026-11-28T05:00:00.000Z' },
  ]);
  assert.deepEqual(parsePrivacyAccess(fixture.split('\n')[1]), [], 'network-only report has no access rows');
  for (const t of ['', 'hello']) assert.throws(() => parsePrivacyAccess(t), /does not look like an App Privacy Report/);
});

test('byPermission: per permission apps, uses and last time', () => {
  const at = (h) => `2026-11-28T0${h}:00:00.000Z`;
  assert.deepEqual(byPermission([
    { app: 'b', permission: 'camera', timestamp: at(1) },
    { app: 'a', permission: 'camera', timestamp: at(3) },
    { app: 'b', permission: 'camera', timestamp: at(2) },
    { app: 'a', permission: 'location', timestamp: at(4) },
  ]), [
    { permission: 'camera', uses: 3, last: at(3), apps: [{ app: 'b', uses: 2 }, { app: 'a', uses: 1 }] },
    { permission: 'location', uses: 1, last: at(4), apps: [{ app: 'a', uses: 1 }] },
  ]);
  assert.deepEqual(byPermission([]), []);
});
