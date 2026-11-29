// node --test tools/brain/   (fake Ollama, no real model needed)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { merge, rewrite, trimWords, warmup, LIMITS, RULES_ONLY, TOP_N } from './llm.mjs';
import { createServer } from './server.mjs';

const rules = {
  summary: 'Rule summary.',
  findings: [
    { id: 'top', severity: 'low', title: 'T top', detail: 'D top', evidence: ['e1'], fix: ['f1'], action: null },
    { id: 'night', severity: 'medium', title: 'T night', detail: 'D night', evidence: ['e2'], fix: ['f2'], action: null },
    { id: 'bad', severity: 'high', title: 'T bad', detail: 'D bad', evidence: ['e3'], fix: ['f3'],
      action: { type: 'block', domains: ['bad.example'] } },
    { id: 'new', severity: 'low', title: 'T new', detail: 'D new', evidence: [], fix: [], action: null },
  ],
};
const clone = () => structuredClone(rules);

// Fake Ollama: reply() decides the response per request; last request body is kept.
let reply = () => ({ status: 200, body: {} });
let lastReq = null;
let reqs = [];
let fake;
let url;
before(async () => {
  fake = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', async () => {
      lastReq = { path: req.url, body: JSON.parse(b) };
      reqs.push(lastReq);
      const r = await reply(lastReq);
      if (r.hang) return; // never answers
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      res.end(typeof r.body === 'string' ? r.body : JSON.stringify(r.body));
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${fake.address().port}`;
});
after(() => fake.closeAllConnections() || fake.close());

const chat = (content) => () => ({ status: 200, body: { message: { role: 'assistant', content: JSON.stringify(content) } } });
const quiet = (fn) => async (...a) => {
  const { error, log } = console;
  console.error = console.log = () => {};
  try {
    return await fn(...a);
  } finally {
    Object.assign(console, { error, log });
  }
};

test('sends /api/chat with JSON format, no stream, only text fields', quiet(async () => {
  reply = chat({ summary: 'S', findings: [] });
  await rewrite(clone(), { url, model: 'm1' });
  assert.equal(lastReq.path, '/api/chat');
  assert.equal(lastReq.body.model, 'm1');
  assert.equal(lastReq.body.stream, false);
  assert.equal(lastReq.body.format, 'json');
  const sent = JSON.parse(lastReq.body.messages.at(-1).content);
  assert.deepEqual(Object.keys(sent.findings[0]).sort(), ['detail', 'fix', 'id', 'severity', 'title']);
  assert.deepEqual(lastReq.body.options, { temperature: 0.2, num_predict: 300 });
  assert.match(lastReq.body.messages[0].content, /title at most 8 words/);
  assert.ok(!JSON.stringify(sent).includes('bad.example'), 'evidence/actions are not sent');
}));

test('sends think:false and keep_alive; strips a leaked <think> block', quiet(async () => {
  reply = () => ({ status: 200, body: { message: { content: '<think>hmm</think>{"summary":"After think.","findings":[]}' } } });
  const r = await rewrite(clone(), { url, model: 'qwen3:1.7b', keepAlive: '10m' });
  assert.equal(lastReq.body.think, false);
  assert.equal(lastReq.body.keep_alive, '10m');
  assert.equal(r.summary, 'After think.');
  assert.equal(r.model, 'qwen3:1.7b');
}));

test('model that rejects think (400) is retried once without it', quiet(async () => {
  reqs = [];
  reply = (q) => ('think' in q.body ? { status: 400, body: { error: 'does not support thinking' } }
    : chat({ summary: 'No-think model.', findings: [] })());
  const r = await rewrite(clone(), { url, model: 'qwen2.5:3b' });
  assert.equal(reqs.length, 2);
  assert.equal(reqs[0].body.think, false);
  assert.ok(!('think' in reqs[1].body));
  assert.equal(r.summary, 'No-think model.');
}));

test('warmup loads the model with empty messages and keep_alive', quiet(async () => {
  reply = () => ({ status: 200, body: { model: 'm1', message: { role: 'assistant', content: '' }, done_reason: 'load', done: true } });
  assert.equal(await warmup({ url, model: 'm1' }), true);
  assert.equal(lastReq.path, '/api/chat');
  assert.deepEqual(lastReq.body.messages, []);
  assert.equal(lastReq.body.keep_alive, '30m');
  assert.equal(await warmup({ url: 'http://127.0.0.1:1', model: 'm1' }), false, 'never throws when down');
}));

test('trimWords cuts to the word limit and marks the cut', () => {
  assert.equal(trimWords('  one   two three ', 8), 'one two three');
  assert.equal(trimWords('a b c d e f g h i j', 8), 'a b c d e f g h…');
  assert.equal(trimWords('a b c d e f g h, i', 8), 'a b c d e f g h…');
});

test('LLM text is trimmed: summary 30, title 8, detail 20 words, fix 3 steps', () => {
  const w = (n) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
  const r = merge(clone(), { summary: w(40), findings: [{ id: 'bad', title: w(12), detail: w(25), fix: ['s1', 's2', 's3', 's4', 's5'] }] });
  const bad = r.findings.find((f) => f.id === 'bad');
  assert.equal(r.summary.split(' ').length, LIMITS.summary);
  assert.equal(bad.title.split(' ').length, LIMITS.title);
  assert.ok(bad.title.endsWith('…'));
  assert.equal(bad.detail.split(' ').length, LIMITS.detail);
  assert.deepEqual(bad.fix, ['s1', 's2', 's3']);
});

test('bad fix from the LLM keeps the rule fix', () => {
  for (const fix of ['do it', [], [''], ['ok', 42], ['It is safe now.']]) {
    const r = merge(clone(), { summary: 'S', findings: [{ id: 'bad', fix }] });
    assert.deepEqual(r.findings.find((f) => f.id === 'bad').fix, ['f3'], JSON.stringify(fix));
  }
});

test(`only the top ${TOP_N} by severity go to the LLM; the rest unchanged, more: true`, quiet(async () => {
  const big = clone();
  for (let i = 0; i < 4; i++) {
    big.findings.push({ id: `extra${i}`, severity: i === 0 ? 'high' : 'low', title: `T x${i}`, detail: 'D', evidence: [], fix: [], action: null });
  }
  reply = (q) => {
    const sent = JSON.parse(q.body.messages.at(-1).content).findings;
    return chat({ summary: 'S', findings: sent.map((f) => ({ id: f.id, title: `New ${f.id}` })) })();
  };
  const r = await rewrite(big, { url, model: 'm1' });
  const sent = JSON.parse(lastReq.body.messages.at(-1).content).findings.map((f) => f.id);
  assert.equal(sent.length, TOP_N);
  assert.deepEqual(sent.slice(0, 3), ['bad', 'extra0', 'night'], 'high first, then medium');
  assert.equal(r.more, true);
  assert.equal(r.findings.length, big.findings.length);
  const rest = r.findings.slice(TOP_N);
  assert.ok(rest.every((f) => f.title.startsWith('T ')), 'rest keeps rule text');
  assert.ok(r.findings.slice(0, TOP_N).every((f) => f.title.startsWith('New ')));
  assert.equal((await rewrite(clone(), { url, model: 'm1' })).more, false);
}));

test('answer cut at num_predict (done_reason length) falls back', quiet(async () => {
  reply = () => ({ status: 200, body: { message: { content: '{"summary":"S","findings":[]}' }, done_reason: 'length' } });
  const r = await rewrite(clone(), { url });
  assert.equal(r.model, RULES_ONLY);
  assert.equal(r.summary, rules.summary);
}));

test('merges text by id, keeps evidence/fix/action, ignores unknown ids, never adds', async () => {
  reply = chat({
    summary: 'Plain summary.',
    findings: [
      { id: 'new', title: 'New sites', detail: 'Your phone looked up new sites.' },
      { id: 'invented', title: 'Fake', detail: 'Should be dropped' },
      { id: 'bad', title: 'Known bad site', detail: 'A listed domain was looked up.', evidence: ['x'], action: null },
    ],
  });
  const r = await rewrite(clone(), { url, model: 'm1' });
  assert.equal(r.model, 'm1');
  assert.equal(r.summary, 'Plain summary.');
  assert.deepEqual(r.findings.map((f) => f.id).sort(), ['bad', 'new', 'night', 'top']);
  const bad = r.findings.find((f) => f.id === 'bad');
  assert.equal(bad.title, 'Known bad site');
  assert.deepEqual(bad.evidence, ['e3']);
  assert.deepEqual(bad.action, { type: 'block', domains: ['bad.example'] });
  assert.equal(r.findings.find((f) => f.id === 'night').title, 'T night', 'missing id keeps rule text');
});

test('orders by LLM within severity, high always first', () => {
  const r = merge(clone(), { summary: 'S', findings: [{ id: 'new' }, { id: 'top' }, { id: 'night' }, { id: 'bad' }] });
  assert.deepEqual(r.findings.map((f) => f.id), ['bad', 'night', 'new', 'top']);
});

test('"no known signs" from the LLM is rejected (it only runs when there are findings)', () => {
  assert.equal(merge(clone(), { summary: 'No known signs found.', findings: [] }).summary, 'Rule summary.');
  assert.equal(merge(clone(), { summary: 'Nothing found.', findings: [] }).summary, 'Rule summary.');
});

test('bad or dishonest text falls back per field', () => {
  const r = merge(clone(), {
    summary: 'Your phone is clean.',
    findings: [{ id: 'top', title: '', detail: 42 }, { id: 'night', title: 'x'.repeat(500), detail: 'It is safe.' }],
  });
  assert.equal(r.summary, 'Rule summary.');
  const top = r.findings.find((f) => f.id === 'top');
  const night = r.findings.find((f) => f.id === 'night');
  assert.equal(top.title, 'T top');
  assert.equal(top.detail, 'D top');
  assert.equal(night.title, 'T night');
  assert.equal(night.detail, 'D night');
});

for (const [name, r] of [
  ['HTTP 500', () => ({ status: 500, body: { error: 'x' } })],
  ['not JSON content', () => ({ status: 200, body: { message: { content: 'Sure! Here you go' } } })],
  ['wrong shape', chat({ summary: 'S', findings: 'nope' })],
]) {
  test(`fallback on ${name}: rule texts unchanged`, quiet(async () => {
    reply = r;
    const res = await rewrite(clone(), { url });
    assert.equal(res.model, RULES_ONLY);
    assert.deepEqual(res.findings, rules.findings);
    assert.equal(res.summary, rules.summary);
  }));
}

test('fallback when Ollama is down', quiet(async () => {
  const res = await rewrite(clone(), { url: 'http://127.0.0.1:1' });
  assert.equal(res.model, RULES_ONLY);
  assert.deepEqual(res.findings, rules.findings);
}));

test('fallback on timeout', quiet(async () => {
  reply = () => ({ hang: true });
  const t = Date.now();
  const res = await rewrite(clone(), { url, timeoutMs: 200 });
  assert.equal(res.model, RULES_ONLY);
  assert.ok(Date.now() - t < 2000);
}));

test('POST /analyze uses the LLM text and model name', async () => {
  reply = chat({ summary: 'From the model.', findings: [] });
  const stateFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'brain-llm-')), 'state.json');
  const srv = createServer({ stateFile, llm: { url, model: 'fake-model' } });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const snap = fs.readFileSync(new URL('./fixtures/snapshot-night.json', import.meta.url), 'utf8');
  const r = await fetch(`http://127.0.0.1:${srv.address().port}/analyze`, { method: 'POST', body: snap });
  const j = await r.json();
  srv.close();
  assert.equal(r.status, 200);
  assert.equal(j.model, 'fake-model');
  assert.equal(j.summary, 'From the model.');
  assert.ok(j.findings.length > 0);
  assert.ok(j.generatedAt);
});
