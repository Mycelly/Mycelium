// node --test tools/brain/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, validate, MAX_BODY } from './server.mjs';

const stateFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'brain-srv-')), 'state.json');

let server;
let base;
before(async () => {
  server = createServer({ stateFile, llm: false });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (body, headers = {}) =>
  fetch(`${base}/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });
const good = {
  device: 'iPhone',
  window: '24h',
  lookups: [{ domain: 'app-measurement.com', company: 'Google', category: 'analytics', timestamp: 1, status: 'allowed' }],
  apps: [{ app: 'Weather', domains: ['a.com'], hits: 3 }],
  access: [{ app: 'Weather', permission: 'location', timestamp: '2026-11-29T02:00:00Z' }],
  blocked: ['x.com'],
};

test('GET /health', async () => {
  const r = await fetch(`${base}/health`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.equal(typeof j.model, 'string');
});

test('POST /analyze valid body returns reply shape', async () => {
  const r = await post(JSON.stringify(good));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const j = await r.json();
  assert.equal(typeof j.summary, 'string');
  assert.ok(Array.isArray(j.findings) && j.findings.length > 0);
  for (const f of j.findings) {
    assert.ok(['high', 'medium', 'low'].includes(f.severity));
    for (const k of ['id', 'title', 'detail']) assert.equal(typeof f[k], 'string');
    assert.ok(Array.isArray(f.evidence) && Array.isArray(f.fix));
    assert.ok(f.action === null || f.action.type === 'block');
  }
  assert.ok(!Number.isNaN(Date.parse(j.generatedAt)));
  assert.doesNotMatch(j.summary, /\bclean\b/i);
});

test('minimal body (lookups only) is valid', () => {
  assert.equal(validate({ lookups: [] }), null);
  assert.equal(validate(good), null);
});

test('invalid bodies are rejected with 400', async () => {
  const bad = [
    'not json',
    '[]',
    'null',
    JSON.stringify({}),
    JSON.stringify({ lookups: 'x' }),
    JSON.stringify({ lookups: [{ company: 'G' }] }),
    JSON.stringify({ lookups: [], apps: [{ domains: [] }] }),
    JSON.stringify({ lookups: [], apps: [{ app: 'A', domains: [1] }] }),
    JSON.stringify({ lookups: [], access: [{ app: 'A' }] }),
    JSON.stringify({ lookups: [], blocked: [1] }),
    JSON.stringify({ lookups: [], device: 5 }),
  ];
  for (const b of bad) {
    const r = await post(b);
    assert.equal(r.status, 400, b);
    assert.equal(typeof (await r.json()).error, 'string');
  }
});

test('body over 1 MB returns 413', async () => {
  const big = JSON.stringify({ lookups: [], pad: 'x'.repeat(MAX_BODY) });
  const r = await post(big);
  assert.equal(r.status, 413);
});

test('CORS preflight', async () => {
  const r = await fetch(`${base}/analyze`, { method: 'OPTIONS' });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.match(r.headers.get('access-control-allow-methods'), /POST/);
});

test('wrong method and unknown path', async () => {
  assert.equal((await fetch(`${base}/analyze`)).status, 405);
  assert.equal((await fetch(`${base}/health`, { method: 'POST' })).status, 405);
  assert.equal((await fetch(`${base}/nope`)).status, 404);
});

test('POST /analyze runs the rules and stores only the last snapshot', async () => {
  const night = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/snapshot-night.json'), 'utf8');
  await post(JSON.stringify({ ...good, device: 'Test iPhone' }));
  const j = await (await post(night)).json();
  assert.equal(j.model, 'none (rules only)');
  const ids = j.findings.map((f) => f.id);
  for (const id of ['badlist-example', 'top-companies', 'new-domains']) assert.ok(ids.includes(id), id);
  assert.equal(j.findings[0].severity, 'high');
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  assert.deepEqual(Object.keys(state).sort(), ['device', 'domains', 'savedAt']);
  assert.ok(state.domains.includes('upload.spy-upload.invalid'));
});
