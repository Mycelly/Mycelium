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

test('a row counts only the lookups it is given: refused never comes from a wider range', () => {
  const t = (m, status) => ({ timestamp: new Date(Date.parse('2026-11-28T10:00:00Z') + m * 60_000).toISOString(), domain: 'x.tracker.example', company: 'X', category: 'ads', status });
  const day = [t(0, 'blocked'), t(1, 'blocked'), t(2, 'blocked'), t(70, 'blocked'), t(71, 'allowed')];
  const hour = day.slice(3);
  const yours = new Set(['tracker.example']);
  const r = domainTable(hour, blockingView(day, yours, none).domains, yours)[0];
  assert.equal(r.hits, 2);
  assert.equal(r.refused, 1);
  assert.equal(r.status, 'yours');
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

test('hour slots: 24 clock hours ending with the current one, split by category, refused counted', async () => {
  const { hourSlots } = await import('../model');
  const end = new Date(2026, 10, 28, 14, 20).getTime();
  const at = (d, h, m, extra = {}) => ({ domain: 'x.example', company: null, category: null, status: 'default', timestamp: new Date(2026, 10, d, h, m).toISOString(), ...extra });
  const s = hourSlots([
    at(28, 14, 5),
    at(28, 14, 10, { company: 'G', category: 'ads', status: 'blocked' }),
    at(28, 9, 59, { company: 'G', category: 'analytics' }),
    at(28, 13, 59),
    at(27, 14, 59), // before the first slot (yesterday 15:00)
  ], end);
  assert.equal(s.length, 24);
  assert.equal(s[23].hour, 14);
  assert.equal(s[0].hour, 15);
  assert.equal(s[23].total, 2);
  assert.equal(s[23].refused, 1);
  assert.deepEqual(s[23].byCategory, { ads: 1 });
  assert.equal(s[18].byCategory.analytics, 1);
  assert.equal(s[22].other, 1);
  assert.equal(s.reduce((a, x) => a + x.total, 0), 4);
});

test('gridValue: round value at or under the tallest bar', async () => {
  const { gridValue } = await import('../model');
  assert.equal(gridValue(0), 0);
  assert.equal(gridValue(3), 3);
  assert.equal(gridValue(7), 5);
  assert.equal(gridValue(19), 10);
  assert.equal(gridValue(23), 20);
  assert.equal(gridValue(640), 500);
});

test('chart counts agree with the summary: tracker lookups, refused + got through, other', async () => {
  const { hourSlots, insights } = await import('../model');
  const { summarize } = await import('../../capture/summarize');
  const end = Date.parse('2026-11-28T12:00:00.000Z');
  const slots = hourSlots(mockContacts, end);
  const sum = (f) => slots.reduce((a, s) => a + f(s), 0);
  const ins = insights(mockContacts, slots);
  const summary = summarize(mockContacts);
  assert.equal(sum((s) => s.trackers), summary.trackerRequests);
  assert.equal(sum((s) => s.trackers), ins.trackers);
  assert.equal(sum((s) => s.refused), ins.refused);
  assert.equal(sum((s) => s.other) + sum((s) => s.trackers), summary.totalRequests);
  // A refused lookup that is not a tracker never counts as a refused tracker lookup.
  const one = hourSlots([{ domain: 'x.example', company: null, category: null, status: 'blocked', timestamp: new Date(end - 60_000).toISOString() }], end);
  assert.equal(one.reduce((a, s) => a + s.refused, 0), 0);
  assert.equal(one.reduce((a, s) => a + s.other, 0), 1);
});

test('stackPx: parts add up exactly, no sliver thinner than 2 px', async () => {
  const { stackPx } = await import('../model');
  const a = stackPx([100, 1, 50], 40);
  assert.equal(a.reduce((x, y) => x + y, 0), 40);
  assert.ok(a.every((p) => p === 0 || p >= 2));
  assert.equal(a[1], 0);
  assert.deepEqual(stackPx([0, 0], 10), [0, 0]);
  assert.equal(stackPx([1, 1], 7).reduce((x, y) => x + y, 0), 7);
});

test('insights from real data only', async () => {
  const { hourSlots, insights, hourRanges } = await import('../model');
  const end = Date.parse('2026-11-28T12:00:00.000Z');
  const slots = hourSlots(mockContacts, end);
  const i = insights(mockContacts, slots);
  assert.equal(i.trackers, 11);
  assert.equal(i.refused, 2);
  assert.equal(i.through, 9);
  assert.equal(i.refusedPct, 18);
  assert.deepEqual(i.topCompany, { company: 'Google', hits: 4, pct: 36 });
  assert.equal(i.topDomain.hits, 1);
  assert.equal(i.busiest.total, slots[i.busiest.slot].total);
  assert.equal(i.empty.length, slots.filter((s) => s.total === 0).length);
  assert.deepEqual(hourRanges(slots, [0, 1, 2, 5]).length, 2);
  const none = insights([], hourSlots([], end));
  assert.equal(none.topCompany, null);
  assert.equal(none.topDomain, null);
  assert.equal(none.busiest, null);
  assert.equal(none.refusedPct, 0);
  assert.equal(none.empty.length, 24);
});

test('protection summary: one line, no claims where blocking is not available', async () => {
  const { protectionParts } = await import('../model');
  const base = { available: true, loaded: true, reason: '', shield: { on: true }, needs: 3, list: 1 };
  assert.deepEqual(protectionParts(base), ['Block known trackers on', '3 tracker domains not blocked', '1 on your block list']);
  assert.deepEqual(protectionParts({ ...base, shield: null, needs: 0, list: 0 }), ['every tracker domain seen is blocked', 'your block list is empty']);
  assert.deepEqual(protectionParts({ ...base, available: false, reason: 'Demo data: blocking is off.' }), ['Demo data: blocking is off.']);
  assert.equal(protectionParts({ ...base, loaded: false }).length, 1);
});

test('num groups thousands with a comma on every phone language', async () => {
  const { num } = await import('../model');
  assert.equal(num(2558), '2,558');
  assert.equal(num(12), '12');
});
