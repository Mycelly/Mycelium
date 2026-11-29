// node --test tools/brain/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, appLabel, loadAppNames, loadBadlists, loadState, loadTrackers, matchSuffix, normPermission, saveState, toMs } from './rules.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(dir, 'fixtures', n), 'utf8'));
const trackers = loadTrackers();
const badlists = loadBadlists();
const hourOf = (ms) => new Date(ms).getUTCHours();
const clockOf = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
const run = (snap, extra = {}) => analyze(snap, { trackers, badlists, hourOf, clockOf, ...extra });
const byId = (r, id) => r.findings.find((f) => f.id === id);

function checkShape(r) {
  assert.equal(typeof r.summary, 'string');
  assert.doesNotMatch(r.summary, /\bclean\b/i);
  for (const f of r.findings) {
    assert.ok(['high', 'medium', 'low'].includes(f.severity), f.id);
    for (const k of ['id', 'title', 'detail']) assert.equal(typeof f[k], 'string');
    assert.ok(Array.isArray(f.evidence) && f.evidence.length > 0, `${f.id} evidence`);
    assert.ok(Array.isArray(f.fix) && f.fix.length > 0, `${f.id} fix`);
    assert.ok(f.action === null || (f.action.type === 'block' && f.action.domains.length > 0), f.id);
    assert.doesNotMatch(`${f.title} ${f.detail}`, /\bclean\b/i);
  }
  const ids = r.findings.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  const order = { high: 0, medium: 1, low: 2 };
  for (let i = 1; i < r.findings.length; i++) {
    assert.ok(order[r.findings[i - 1].severity] <= order[r.findings[i].severity], 'sorted by severity');
  }
}

test('helpers', () => {
  assert.equal(matchSuffix('A.Sdk.AppsFlyer.com.', trackers).value.company, 'AppsFlyer');
  assert.equal(matchSuffix('notatracker.example', trackers), null);
  assert.equal(toMs(1795924800), 1795924800000);
  assert.equal(toMs(1795924800000), 1795924800000);
  assert.equal(toMs('2026-11-29T04:00:00Z'), 1795924800000);
  assert.equal(toMs('nope'), null);
  assert.equal(normPermission('Photo Library'), 'photos');
  assert.ok(badlists.example['spy-upload.invalid']);
});

test('day fixture: top companies, no night, no odd permission', () => {
  const r = run(fixture('snapshot-day.json'));
  checkShape(r);
  const top = byId(r, 'top-companies');
  assert.equal(top.title, 'Google got the most tracker lookups');
  assert.match(top.evidence[0], /^Google: 2 lookups/);
  assert.deepEqual(top.action.domains.sort(), ['app-measurement.com', 'graph.facebook.com']);
  assert.equal(byId(r, 'night-activity'), undefined);
  assert.ok(!r.findings.some((f) => f.id.startsWith('odd-permission') || f.id.startsWith('badlist')));
  assert.ok(byId(r, 'app-companies-com-example-weather'));
  assert.equal(byId(r, 'new-domains'), undefined, 'first run has no previous state');
  assert.match(r.summary, /5 lookups, 3 tracker lookups to 2 companies/);
  assert.match(r.summary, /No bad-list matches/);
});

test('night fixture: every rule fires', () => {
  const r = run(fixture('snapshot-night.json'));
  checkShape(r);
  const night = byId(r, 'night-activity');
  assert.match(night.title, /^4 lookups between 00:00 and 06:00/);
  assert.deepEqual(night.action.domains.sort(), ['app-measurement.com', 'graph.facebook.com', 'sdk.appsflyer.com']);

  const mic = byId(r, 'night-permission-com-example-flashlight-microphone');
  assert.equal(mic.severity, 'high');
  assert.equal(mic.action, null);
  assert.match(mic.fix[0], /Privacy & Security > Microphone/);

  assert.ok(byId(r, 'odd-permission-com-example-flashlight-location'));
  assert.ok(byId(r, 'odd-permission-com-example-flashlight-microphone'));
  assert.equal(byId(r, 'odd-permission-com-example-weather-location'), undefined, 'weather fits location');

  const bad = byId(r, 'badlist-example');
  assert.equal(bad.severity, 'high');
  assert.match(bad.evidence[0], /upload\.spy-upload\.invalid \(matches spy-upload\.invalid, from Flashlight \(com\.example\.flashlight\)\)/);
  assert.deepEqual(bad.action.domains, ['upload.spy-upload.invalid']);
  assert.equal(r.findings[0].severity, 'high');

  const app = byId(r, 'app-companies-com-example-flashlight');
  assert.match(app.title, /3 tracker companies/);
  assert.equal(byId(r, 'app-companies-com-example-notes'), undefined);
  assert.doesNotMatch(r.summary, /No bad-list matches/);
});

test('already blocked domains are never in a block action', () => {
  const r = run(fixture('snapshot-night.json'));
  for (const f of r.findings) assert.ok(!(f.action?.domains ?? []).some((d) => d.endsWith('doubleclick.net')), f.id);
  const snap = fixture('snapshot-day.json');
  snap.blocked = ['app-measurement.com', 'facebook.com'];
  assert.equal(byId(run(snap), 'top-companies').action, null);
});

test('lookups without company are classified with trackers.json', () => {
  const r = run({ lookups: [{ domain: 'x.sdk.appsflyer.com', timestamp: '2026-11-29T12:00:00Z' }] });
  assert.match(byId(r, 'top-companies').evidence[0], /^AppsFlyer: 1 lookup/);
});

test('new domains vs last run, same device only', () => {
  const day = fixture('snapshot-day.json');
  const first = run(day);
  const r = run(fixture('snapshot-night.json'), { prev: first.state });
  const f = byId(r, 'new-domains');
  assert.equal(f.severity, 'medium');
  assert.match(f.title, /^2 new tracker domains/);
  assert.deepEqual(f.action.domains, ['sdk.appsflyer.com'], 'doubleclick.net is already blocked');
  assert.ok(f.evidence.includes('upload.spy-upload.invalid'));

  assert.equal(byId(run(day, { prev: first.state }), 'new-domains'), undefined, 'same domains again');
  assert.equal(byId(run(fixture('snapshot-night.json'), { prev: { ...first.state, device: 'Other' } }), 'new-domains'), undefined);
});

test('empty snapshot: no findings, honest summary', () => {
  const r = run({ lookups: [] }, { badlists: {} });
  assert.deepEqual(r.findings, []);
  assert.equal(r.summary, '0 lookups, 0 tracker lookups to 0 companies. No known signs found.');
});

test('state keeps only domain names and round-trips', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'brain-')), 'out/state.json');
  const { state } = run(fixture('snapshot-night.json'), { now: 0 });
  assert.deepEqual(Object.keys(state).sort(), ['device', 'domains', 'savedAt']);
  assert.ok(state.domains.every((d) => typeof d === 'string'));
  saveState(state, file);
  assert.deepEqual(loadState(file), state);
  assert.equal(loadState(file + '.missing'), null);
});

test('evidence is capped', () => {
  const lookups = Array.from({ length: 30 }, (_, i) => ({ domain: `d${i}.example`, timestamp: '2026-11-29T01:00:00Z' }));
  const f = byId(run({ lookups }), 'night-activity');
  assert.equal(f.evidence.length, 11);
  assert.equal(f.evidence.at(-1), 'and 20 more');
  assert.equal(f.action, null, 'nothing known to block');
});

test('every finding has mustKeep: its Settings paths + safety notes of block steps', () => {
  const r = analyze(JSON.parse(fs.readFileSync(new URL('./fixtures/snapshot-night.json', import.meta.url), 'utf8')),
    { trackers: loadTrackers(), badlists: loadBadlists(), prev: null, hourOf: (ms) => new Date(ms).getUTCHours() });
  assert.ok(r.findings.length);
  for (const f of r.findings) {
    assert.ok(Array.isArray(f.mustKeep), f.id);
    const all = f.fix.join(' ');
    for (const k of f.mustKeep) assert.ok(all.toLowerCase().includes(k.toLowerCase()), `${f.id}: ${k}`);
    if (f.action) assert.ok(f.mustKeep.includes('blocks for every app and website, not one app') &&
      f.mustKeep.includes('check your apps still work'), f.id);
  }
});

test('readable app names: apps.ts list, else last part of the bundle ID; bundle ID kept in evidence', () => {
  const names = loadAppNames();
  assert.equal(names['com.burbn.instagram'], 'Instagram');
  assert.equal(appLabel('com.burbn.instagram'), 'Instagram');
  assert.equal(appLabel('com.example.flashlight'), 'Flashlight');
  assert.equal(appLabel('My App'), 'My App');
  const r = run(fixture('snapshot-night.json'));
  const mic = byId(r, 'night-permission-com-example-flashlight-microphone');
  assert.match(mic.evidence[0], /^Flashlight \(com\.example\.flashlight\), microphone, 2026-11-29 03:30$/);
  assert.match(mic.fix[0], /Microphone > Flashlight:/);
  assert.equal(byId(r, 'app-companies-com-example-flashlight').title, 'Flashlight contacts 3 tracker companies');
  const ig = run({ access: [{ app: 'com.burbn.instagram', permission: 'contacts', timestamp: '2026-11-29T02:40:00Z' }] });
  assert.equal(ig.findings[0].title, 'Instagram used contacts at 02:40');
});

test('wording: seen facts stated plainly with time, guesses say may, detail says what it can reveal', () => {
  const r = run(fixture('snapshot-night.json'));
  const mic = byId(r, 'night-permission-com-example-flashlight-microphone');
  assert.equal(mic.title, 'Flashlight used the microphone at 03:30');
  assert.match(mic.detail, /^Flashlight used the microphone at 03:30 .*pick up what is said near the phone/);
  assert.deepEqual(mic.about, ['Flashlight', 'microphone', '03:30']);
  const odd = byId(r, 'odd-permission-com-example-flashlight-location');
  assert.equal(odd.title, 'Flashlight used location, which may not fit what the app does');
  assert.match(odd.detail, /used location at 14:00\. Location shows where you are/);
  for (const f of r.findings) {
    assert.ok(Array.isArray(f.about) && f.about.length, `${f.id} about`);
    assert.doesNotMatch(`${f.title} ${f.detail}`, /\b(may|might) have\b/, f.id);
    if (!f.id.startsWith('odd-')) assert.doesNotMatch(f.title, /\b(may|might)\b/, f.id);
  }
  assert.match(byId(r, 'top-companies').detail, /can see /);
  assert.match(byId(r, 'badlist-example').detail, /^The phone looked up upload\.spy-upload\.invalid \(from Flashlight\), which/);
});

test('permission then trackers: same app, tracker lookups within 60 s after the permission', () => {
  const r = run(fixture('snapshot-permission.json'));
  checkShape(r);
  const f = byId(r, 'permission-then-trackers-com-example-flashlight-location');
  assert.equal(f.severity, 'medium');
  assert.equal(f.title, 'Flashlight looked up 2 tracker companies right after using location');
  assert.match(f.detail, /^Flashlight used location at 14:00 and within 60 seconds looked up domains of Google, Meta\. Location shows/);
  assert.match(f.detail, /timing only/);
  assert.doesNotMatch(`${f.title} ${f.detail}`, /\b(spy|spies|steal|secretly|sold|sells)\b/i);
  assert.deepEqual(f.evidence, [
    'Flashlight (com.example.flashlight), location, 2026-11-29 14:00',
    'then Google: app-measurement.com (+20 s)',
    'then Meta: graph.facebook.com (+45 s)',
  ]);
  assert.deepEqual(f.about, ['Flashlight', 'location', '14:00', 'Google', 'Meta']);
  assert.match(f.fix[0], /Settings > Privacy & Security > Location Services > Flashlight:/);
  assert.ok(f.mustKeep.includes('Settings > Privacy & Security > Location Services > Flashlight'));
  assert.equal(f.action, null);
  // Lookup before the permission, lookup without an app, non-tracker domain: no finding.
  assert.equal(byId(r, 'permission-then-trackers-com-example-camera-camera'), undefined);
  assert.equal(byId(r, 'permission-then-trackers-com-example-weather-location'), undefined);
  // Live lookups have no app: never matched.
  assert.ok(!run(fixture('snapshot-night.json')).findings.some((x) => x.id.startsWith('permission-then-trackers')));
});

test('permission then trackers: 61 s is outside the window, unknown permission is ignored', () => {
  const at = (s) => new Date(Date.parse('2026-11-29T14:00:00Z') + s * 1000).toISOString();
  const snap = (perm, s) => ({
    lookups: [{ domain: 'app-measurement.com', timestamp: at(s), status: 'allowed', app: 'com.x.y' }],
    access: [{ app: 'com.x.y', permission: perm, timestamp: at(0) }],
  });
  const has = (r) => r.findings.some((x) => x.id.startsWith('permission-then-trackers'));
  assert.ok(has(run(snap('microphone', 60))));
  assert.ok(!has(run(snap('microphone', 61))));
  assert.ok(!has(run(snap('bluetooth', 10))));
  assert.ok(has(run(snap('photoLibrary', 5))), 'alias photoLibrary -> photos');
});

test('utcOffsetMinutes: times and night hours in the phone zone', () => {
  const snap = { utcOffsetMinutes: 240, lookups: [], access: [{ app: 'com.example.flashlight', permission: 'microphone', timestamp: '2026-11-28T22:30:00Z' }] };
  const r = analyze(snap, { trackers, badlists }); // no hourOf/clockOf: uses the snapshot offset
  const mic = r.findings.find((f) => f.id === 'night-permission-com-example-flashlight-microphone');
  assert.ok(mic, '22:30 UTC is 02:30 at +4, so night');
  assert.equal(mic.title, 'Flashlight used the microphone at 02:30');
  assert.match(mic.evidence[0], /2026-11-29 02:30$/);
});
