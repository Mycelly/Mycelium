// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// Jetson brain client: snapshot, address, /analyze and /explain against the real brain server (LLM off, no model).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { analyzeSnapshot, ASK_CHIPS, askBrain, blockDomainsOf, buildSnapshot, explainFinding, localHour, withHours, loadBrainUrl, MAX_LOOKUPS, normalizeUrl, onBrainUrl, saveBrainUrl } from '../brain.ts';
import { mockContacts, mockReportContacts } from '../../mocks.ts';

const { createServer } = await import('../../../../tools/brain/server.mjs');

async function brain() {
  const srv = createServer({ llm: false, stateFile: join(mkdtempSync(join(tmpdir(), 'brain-')), 'state.json') });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise((r) => srv.close(r)) };
}

test('normalizeUrl adds http, drops path and slash, rejects junk', () => {
  assert.equal(normalizeUrl(' 192.168.55.1:8787/ '), 'http://192.168.55.1:8787');
  assert.equal(normalizeUrl('https://jetson.local:8787/x'), 'https://jetson.local:8787');
  assert.equal(normalizeUrl(''), null);
  assert.equal(normalizeUrl('http://'), null);
});

test('address saved, read back, listeners told, empty clears', async () => {
  const seen = [];
  const off = onBrainUrl((u) => seen.push(u));
  assert.equal(await saveBrainUrl('10.0.0.5:8787'), 'http://10.0.0.5:8787');
  assert.equal(await loadBrainUrl(), 'http://10.0.0.5:8787');
  assert.equal(await saveBrainUrl('  '), null);
  assert.equal(await loadBrainUrl(), null);
  off();
  assert.deepEqual(seen, ['http://10.0.0.5:8787', null]);
});

test('snapshot: demo never sends a block list, apps only from report contacts, capped', () => {
  const s = buildSnapshot([...mockContacts, ...mockReportContacts], { demo: true, blocked: ['x.com'] });
  assert.equal(s.device, 'Demo phone');
  assert.deepEqual(s.blocked, []);
  assert.equal(s.lookups.length, mockContacts.length + mockReportContacts.length);
  assert.ok(s.apps.length > 0 && s.apps.every((a) => a.hits >= a.domains.length));
  assert.deepEqual(buildSnapshot(mockContacts, { demo: false, blocked: ['x.com'] }).blocked, ['x.com']);
  const many = Array.from({ length: MAX_LOOKUPS + 5 }, (_, i) => ({ ...mockContacts[0], timestamp: new Date(i * 1000).toISOString() }));
  const capped = buildSnapshot(many, { demo: false });
  assert.equal(capped.lookups.length, MAX_LOOKUPS);
  assert.equal(capped.lookups[0].timestamp, many.at(-1).timestamp);
});

test('block domains only when the source can block', () => {
  const f = { id: 'a', severity: 'high', title: 't', detail: 'd', action: { type: 'block', domains: ['x.com'] } };
  assert.deepEqual(blockDomainsOf(f, true), ['x.com']);
  assert.deepEqual(blockDomainsOf(f, false), []);
  assert.deepEqual(blockDomainsOf({ ...f, action: null }, true), []);
});

test('analyze + explain against the brain server (rules only)', async () => {
  const b = await brain();
  try {
    const r = await analyzeSnapshot(b.url, buildSnapshot([...mockContacts, ...mockReportContacts], { demo: true }));
    assert.equal(typeof r.summary, 'string');
    assert.ok(r.findings.length > 0);
    assert.equal(r.ai, false);
    const rank = { high: 0, medium: 1, low: 2 };
    r.findings.forEach((f, i) => i && assert.ok(rank[r.findings[i - 1].severity] <= rank[f.severity]));
    const why = await explainFinding(b.url, r.findings[0], 'why');
    assert.equal(why.ai, false);
    assert.equal(why.text[0], r.findings[0].detail);
    const fix = await explainFinding(b.url, r.findings[0], 'fix');
    assert.ok(fix.text.length > 0);
  } finally {
    await b.close();
  }
});

test('clear errors: unreachable, bad request, not JSON', async () => {
  await assert.rejects(analyzeSnapshot('http://127.0.0.1:1', buildSnapshot([], { demo: true })), /Could not reach the Jetson at http:\/\/127\.0\.0\.1:1/);
  const b = await brain();
  try {
    await assert.rejects(explainFinding(b.url, { id: 'x' }, 'why'), /The Jetson brain said: finding needs title/);
  } finally {
    await b.close();
  }
  const html = async () => new Response('<html>', { status: 502 });
  await assert.rejects(analyzeSnapshot('http://h', buildSnapshot([], { demo: true }), html), /not JSON \(HTTP 502\)/);
});

test('/ask snapshot adds each lookup hour in phone local time', () => {
  const ts = '2026-11-29T02:40:00';
  const d = new Date(ts);
  const want = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  assert.equal(localHour(ts), want);
  assert.equal(localHour('nope'), undefined);
  const s = withHours({ ...buildSnapshot([], { demo: true }), lookups: [{ domain: 'a.com', company: null, category: null, timestamp: ts, status: 'allowed' }] });
  assert.equal(s.lookups[0].hour, want);
  assert.equal(ASK_CHIPS.length, 3);
});

test('askBrain: sends question + snapshot with hours; LLM off -> busy text; clear errors', async () => {
  const b = await brain();
  try {
    const r = await askBrain(b.url, '  What happened last night?  ', buildSnapshot(mockContacts, { demo: true }));
    assert.equal(r.answer, 'The Jetson is busy, try again.');
    assert.equal(r.ai, false);
    await assert.rejects(askBrain(b.url, '   ', buildSnapshot([], { demo: true })), /Type a question first/);
  } finally {
    await b.close();
  }
  let sent;
  const fake = async (_u, init) => {
    sent = JSON.parse(init.body);
    return new Response(JSON.stringify({ answer: 'Google got most lookups.', ai: true }), { status: 200 });
  };
  const r = await askBrain('http://h', 'Who?', buildSnapshot(mockContacts, { demo: true }), fake);
  assert.deepEqual(r, { answer: 'Google got most lookups.', ai: true });
  assert.equal(sent.question, 'Who?');
  assert.match(sent.snapshot.lookups[0].hour, /^\d{2}:\d{2}$/);
  await assert.rejects(askBrain('http://127.0.0.1:1', 'Who?', buildSnapshot([], { demo: true })), /Could not reach the Jetson at http:\/\/127\.0\.0\.1:1/);
});
