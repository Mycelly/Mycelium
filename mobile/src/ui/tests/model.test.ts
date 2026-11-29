// @ts-nocheck -- node:test types need @types/node, which the app does not install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockContacts } from '../../mocks';
import { blockingView } from '../blockingView';
import { categoryHours, cleanDomain, domainTable, filterCounts, filterLive, filterRows, sortRows, statusLabel, toCsv, toText, trackerShare } from '../model';

const none = new Set();
const table = (yours = none) => domainTable(mockContacts, blockingView(mockContacts, yours, none).domains, yours);

test('domain table: every domain once, counts, first/last seen, tracker status from blockingView', () => {
  const rows = table();
  assert.equal(rows.length, new Set(mockContacts.map((c) => c.domain)).size);
  const by = Object.fromEntries(rows.map((r) => [r.domain, r]));
  assert.equal(by['googleads.g.doubleclick.net'].status, 'blocked');
  assert.equal(by['graph.facebook.com'].status, 'needs');
  assert.equal(by['api.weather.com'].status, 'other');
  assert.equal(by['api.weather.com'].company, null);
  assert.ok(by['graph.facebook.com'].firstSeen <= by['graph.facebook.com'].lastSeen);
});

test('a non-tracker domain on your list shows as yours (Pro block list)', () => {
  const rows = table(new Set(['weather.com']));
  const r = rows.find((x) => x.domain === 'api.weather.com');
  assert.equal(r.status, 'yours');
  assert.equal(r.blockedBy, 'weather.com');
});

test('filters, counts, search and sort', () => {
  const rows = table();
  const counts = filterCounts(rows);
  assert.equal(counts.all, rows.length);
  assert.equal(counts.trackers, 11);
  assert.equal(counts.needs, 9);
  assert.equal(counts.blocked, 2);
  assert.deepEqual(filterRows(rows, 'all', 'META').map((r) => r.domain).sort(), ['connect.facebook.net', 'graph.facebook.com']);
  assert.equal(filterRows(rows, 'blocked').length, 2);
  assert.equal(sortRows(rows, 'name')[0].domain, 'analytics.tiktok.com');
  assert.equal(sortRows(rows, 'last')[0].domain, 'graph.facebook.com');
  assert.equal(sortRows(rows, 'first')[0].domain, 'api.mixpanel.com');
});

test('status words never claim blocking where it cannot block', () => {
  assert.equal(statusLabel('needs', false), 'Tracker');
  assert.equal(statusLabel('needs', true), 'Not blocked');
  assert.equal(statusLabel('other', true), '');
});

test('CSV escapes commas and quotes; text export has one line per row', () => {
  const r = { domain: 'a.example', company: 'Acme, "Inc"', category: 'ads', hits: 2, firstSeen: '2026-01-01T00:00:00Z', lastSeen: '2026-01-01T01:00:00Z', status: 'needs', blockedBy: null, allowedBy: null, refused: 0 };
  const csv = toCsv([r], true).split('\n');
  assert.equal(csv[0], 'domain,company,category,lookups,first_seen,last_seen,status');
  assert.equal(csv[1], 'a.example,"Acme, ""Inc""",ads,2,2026-01-01T00:00:00Z,2026-01-01T01:00:00Z,Not blocked');
  assert.equal(toText([r, r], false, 'T').split('\n').length, 4);
});

test('category hours and share', () => {
  const end = Date.parse('2026-11-28T12:00:00.000Z');
  const h = categoryHours(mockContacts, end);
  const sum = h.reduce((a, s) => a + s.other + Object.values(s.byCategory).reduce((x, y) => x + y, 0), 0);
  assert.equal(sum, mockContacts.length);
  assert.equal(trackerShare(11, 15), 73);
  assert.equal(trackerShare(0, 0), 0);
});

test('live filter and domain cleaning', () => {
  assert.equal(filterLive(mockContacts, 'blocked').length, 2);
  assert.equal(filterLive(mockContacts, 'trackers', 'google').length, 4);
  assert.equal(cleanDomain(' https://Static.Hotjar.com/x?y '), 'static.hotjar.com');
  assert.equal(cleanDomain('example.com.'), 'example.com');
  assert.equal(cleanDomain('not a domain'), null);
  assert.equal(cleanDomain('-bad.com'), null);
  assert.equal(cleanDomain('localhost'), null);
});
