// @ts-nocheck -- node:test types need @types/node, which the app does not install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockContacts, mockSummary } from '../../mocks';
import { greeting, shouldReload, trackerHours } from '../data';

test('trackerHours: 24 buckets, last = most recent hour, only trackers, nothing outside the window', () => {
  const end = Date.parse(mockSummary.updatedAt);
  const h = trackerHours(mockContacts, end);
  assert.equal(h.length, 24);
  assert.equal(h.reduce((a, b) => a + b, 0), mockSummary.trackerRequests); // all demo lookups are within 24 h
  const lastHour = mockContacts.filter((c) => c.company && end - Date.parse(c.timestamp) < 3_600_000).length;
  assert.equal(h[23], lastHour);
  assert.ok(h.filter((n) => n > 0).length >= 8); // demo data is spread over the day
  assert.equal(trackerHours(mockContacts, end - 25 * 3_600_000).reduce((a, b) => a + b, 0), 0); // all in the future
});

test('greeting by hour', () => {
  assert.equal(greeting(new Date(2026, 0, 1, 8)), 'Good morning');
  assert.equal(greeting(new Date(2026, 0, 1, 14)), 'Good afternoon');
  assert.equal(greeting(new Date(2026, 0, 1, 22)), 'Good evening');
  assert.equal(greeting(new Date(2026, 0, 1, 3)), 'Good evening');
});

test('quiet reload: live data only, at most once per 30 s', () => {
  assert.equal(shouldReload(null, 1_000, false), true);
  assert.equal(shouldReload(0, 29_999, false), false);
  assert.equal(shouldReload(0, 30_000, false), true);
  assert.equal(shouldReload(null, 1_000, true), false); // demo unchanged
  assert.equal(shouldReload(0, 60_000, true), false);
});
