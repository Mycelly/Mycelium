import { test } from 'node:test';
import assert from 'node:assert/strict';
import { match, normalizeDomain, parseTrackers, suffixes } from './trackers.mjs';

const trackers = parseTrackers(JSON.stringify({
  'tracker.example': { company: 'Example Ads', category: 'ads' },
  'deep.tracker.example': { company: 'Example Analytics', category: 'analytics' },
  'Upper.Example.': { company: 'Upper Co', category: 'social' },
}));

test('normalizeDomain lowercases, trims and drops trailing dot', () => {
  assert.equal(normalizeDomain('  A.B.Example.COM. '), 'a.b.example.com');
});

test('suffixes walk up the labels', () => {
  assert.deepEqual(suffixes('a.b.x.com.'), ['a.b.x.com', 'b.x.com', 'x.com', 'com']);
  assert.deepEqual(suffixes(''), []);
});

test('match: subdomain hits parent entry', () => {
  assert.deepEqual(match(trackers, 'cdn.tracker.example'), { suffix: 'tracker.example', company: 'Example Ads', category: 'ads' });
});

test('match: most specific suffix wins', () => {
  assert.equal(match(trackers, 'x.deep.tracker.example').company, 'Example Analytics');
});

test('match: keys are normalized too', () => {
  assert.equal(match(trackers, 'UPPER.example').company, 'Upper Co');
});

test('match: no hit returns null', () => {
  assert.equal(match(trackers, 'clean.example'), null);
  assert.equal(match(trackers, 'nottracker.example'), null);
});
