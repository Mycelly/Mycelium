// node --test tools/brain/*.test.mjs   (/ask with a fake Ollama, no real model needed)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { ASK_BUSY, ASK_NOT_IN_DATA, CHIPS, LIMITS_ASK, bestFacts, buildFacts, checkAnswer, chipAnswer } from './ask.mjs';
import { createServer } from './server.mjs';

// Night fixture + phone hours: night lookups 02:10 Google, 03:00 Meta, 04:00 upload.spy-upload.invalid; mic at 03:30.
const snap = JSON.parse(fs.readFileSync(new URL('./fixtures/snapshot-night.json', import.meta.url), 'utf8'));
['02:10', '03:00', '14:00', '13:00', '04:00', '14:00'].forEach((h, i) => (snap.lookups[i].hour = h));
['18:00', '03:30', '19:00'].forEach((h, i) => (snap.access[i].hour = h));
const trackers = { 'appsflyer.com': { company: 'AppsFlyer', category: 'analytics' } };
const findings = [{ severity: 'high', title: '1 domain on the "example" list', action: { type: 'block', domains: ['upload.spy-upload.invalid'] } },
  { severity: 'medium', title: 'Flashlight used the microphone at 07:30', action: null }];
const facts = buildFacts(snap, { trackers, findings });
const text = (kind) => facts.filter((f) => f.kind === kind).map((f) => f.text);

let reply = () => ({ status: 200, body: {} });
let reqs = [];
let fake;
let url;
before(async () => {
  fake = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', async () => {
      reqs.push(JSON.parse(b));
      const r = await reply();
      if (r.hang) return;
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(r.body));
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${fake.address().port}`;
});
after(() => fake.closeAllConnections() || fake.close());
beforeEach(() => (reqs = []));

const quiet = (fn) => async (...a) => {
  const [log, err] = [console.log, console.error];
  console.log = console.error = () => {};
  try { return await fn(...a); } finally { [console.log, console.error] = [log, err]; }
};
const says = (answer) => () => ({ status: 200, body: { message: { content: JSON.stringify({ answer }) } } });
async function askHttp(question, llm, body = { question, snapshot: snap }) {
  const stateFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'brain-ask-')), 'state.json');
  const srv = createServer({ stateFile, llm, trackers });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/ask`, { method: 'POST', body: JSON.stringify(body) });
    return { status: r.status, j: await r.json() };
  } finally {
    srv.close();
  }
}

test('fact sheet: lookups and permission use are separate sentences, night with phone times', () => {
  assert.deepEqual(text('night'), ['At night (00:00 to 06:00) This phone made 3 lookups: 02:10 app-measurement.com (Google), 03:00 graph.facebook.com (Meta), 04:00 upload.spy-upload.invalid.']);
  assert.deepEqual(text('nightuse'), ['Permission use at night (00:00 to 06:00): Flashlight used the microphone at 03:30.']);
  assert.ok(text('use').every((t) => t.startsWith('Permission use (not a lookup):') && !/lookups?\b(?!\))/.test(t.replace('(not a lookup)', ''))));
  assert.ok(text('use').includes('Permission use (not a lookup): Flashlight used location 1 time at 18:00.'));
  assert.deepEqual(text('app')[0], 'Flashlight made 9 lookups to 4 domains, including 3 tracker companies: Google, Meta and AppsFlyer.');
  assert.ok(text('app').every((t) => !/location|microphone/.test(t)), 'app sentences have no permissions');
  assert.equal(text('total')[0], 'This phone made 6 lookups in the last 24 hours; 4 of them went to tracker companies.');
  assert.ok(text('finding').includes('Finding (medium): Flashlight used the microphone.'), 'Jetson-clock time dropped from titles');
  assert.ok(!JSON.stringify(facts).includes('07:30'));
});

test('fact sheet: no times, no apps, no permission data are said plainly', () => {
  const f = buildFacts({ lookups: [{ domain: 'x.com' }] });
  const t = f.map((x) => x.text);
  assert.ok(t.includes('This data has no times, so night lookups cannot be told apart.'));
  assert.ok(t.includes('This data has no app names: live monitoring sees lookups, not which app made them.'));
  assert.ok(t.includes('This data has no permission use (camera, microphone, location).'));
  const day = buildFacts({ lookups: [{ domain: 'x.com', hour: '12:00' }] }).map((x) => x.text);
  assert.ok(day.includes('This phone made no lookups at night (00:00 to 06:00).'));
});

test('chips: fixed answers from the data', () => {
  assert.equal(chipAnswer(CHIPS.night, facts), `${text('night')[0]} ${text('nightuse')[0]}`);
  assert.equal(chipAnswer('which app tracks me most', facts), text('app')[0]);
  const b = chipAnswer(CHIPS.block, facts);
  assert.match(b, /^Block upload\.spy-upload\.invalid \(1 domain on the "example" list\) first\./);
  assert.doesNotMatch(b, /doubleclick/, 'never an already blocked domain');
  assert.equal(chipAnswer('Is Google bad?', facts), null);
  const noApps = buildFacts({ lookups: [{ domain: 'a.com', company: 'Google', category: 'ads' }] });
  assert.equal(chipAnswer(CHIPS.app, noApps), 'This data has no app names: live monitoring sees lookups, not which app made them. Google got 1 tracker lookup (ads).');
});

test('POST /ask chips: instant, no LLM call, source "data"', quiet(async () => {
  for (const q of Object.values(CHIPS)) {
    const { j } = await askHttp(q, { url });
    assert.equal(j.source, 'data', q);
    assert.equal(j.ai, false, q);
  }
  assert.equal(reqs.length, 0);
}));

test('night-count case: "2 company lookups" / "3 app lookups" rejected -> the night fact sentences', quiet(async () => {
  const bad = 'Last night, This phone made 2 company lookups (to Google and Meta), used the Flashlight app with microphone access at 03:30, and had 3 app lookups.';
  assert.match(checkAnswer(bad, facts).reason, /number "2 company lookup" not in a fact sentence/);
  reply = says(bad);
  const { j } = await askHttp('Anything at night?', { url });
  assert.equal(j.source, 'data');
  assert.ok(j.answer.includes('made 3 lookups: 02:10'), j.answer);
  assert.ok(j.answer.includes('microphone at 03:30'), j.answer);
  assert.match(j.llm.status, /^rejected/);
}));

test('lookups vs permissions: lookup counts next to a permission are rejected', () => {
  assert.match(checkAnswer('Flashlight made 9 lookups, mostly for location and microphone access.', facts).reason, /mixes lookup counts with "location"/);
  assert.match(checkAnswer('Flashlight tracked you most with 9 lookups.', facts).reason, /banned word "tracked"/);
  assert.equal(checkAnswer('Flashlight made 9 lookups to 4 domains.', facts).text, 'Flashlight made 9 lookups to 4 domains.');
  assert.equal(checkAnswer('At night This phone made 3 lookups, and Flashlight used the microphone at 03:30.', facts).text,
    'At night This phone made 3 lookups, and Flashlight used the microphone at 03:30.');
  assert.match(checkAnswer('Flashlight used the microphone at 04:30.', facts).reason, /number "04:30"/);
  assert.match(checkAnswer('Google got 3 tracker lookups.', facts).reason, /number "3 tracker lookup"/);
});

test('POST /ask typed: AI rephrase accepted; request carries only fact sentences', quiet(async () => {
  reply = says('Flashlight made 9 lookups to 4 domains, including 3 tracker companies.');
  const { j } = await askHttp('Which app made the most lookups?', { url, model: 'fake' });
  assert.deepEqual([j.answer, j.ai, j.source, j.model], ['Flashlight made 9 lookups to 4 domains, including 3 tracker companies.', true, 'ai', 'fake']);
  const r = reqs[0];
  assert.equal(r.format, 'json');
  assert.equal(r.options.num_predict, 120);
  assert.equal(r.keep_alive, '30m');
  const user = JSON.parse(r.messages[1].content);
  assert.ok(Array.isArray(user.facts) && user.facts.every((f) => typeof f === 'string'));
  assert.match(r.messages[0].content, /Do not compute/);
}));

test('POST /ask typed: banned, invented or dated answers -> best fact sentences; no match -> not in data', quiet(async () => {
  for (const a of ['Flashlight is spying on you.', 'Google got 4000 lookups.', 'On 2026-11-29 Flashlight used the microphone.', '']) {
    reply = says(a);
    const { j } = await askHttp('Did Flashlight use the microphone?', { url });
    assert.equal(j.source, 'data', a);
    assert.match(j.answer, /Flashlight used the microphone/, a);
  }
  reply = says(ASK_NOT_IN_DATA);
  assert.equal((await askHttp('What is my bank balance?', { url })).j.answer, ASK_NOT_IN_DATA);
  const mic = (await askHttp('Did any app use the microphone?', { url })).j;
  assert.deepEqual([mic.source, mic.answer.includes('Flashlight used the microphone')], ['data', true], 'AI gave up but facts match');
  const g = (await askHttp('How many lookups went to Google?', { url })).j;
  assert.match(g.answer, /Google got 2 tracker lookups/);
  assert.equal(bestFacts('What is my bank balance?', facts), null);
  const off = await askHttp('What is my bank balance?', false);
  assert.deepEqual([off.j.answer, off.j.source], [ASK_NOT_IN_DATA, 'none']);
  const offMic = await askHttp('Did Flashlight use the microphone?', false);
  assert.equal(offMic.j.source, 'data');
}));

test('POST /ask: answer cut to 60 words; slow or down Ollama -> busy', quiet(async () => {
  reply = says('Google '.repeat(80));
  const long = (await askHttp('Who?', { url })).j.answer;
  assert.equal(long.split(/\s+/).length, LIMITS_ASK.words);
  reply = () => ({ hang: true });
  const slow = await askHttp('Who got lookups?', { url, timeoutMs: 200 });
  assert.deepEqual([slow.j.answer, slow.j.source, slow.j.llm.status], [ASK_BUSY, 'busy', 'timeout']);
  assert.equal((await askHttp('Who got lookups?', { url: 'http://127.0.0.1:1' })).j.answer, ASK_BUSY);
  assert.equal(LIMITS_ASK.timeoutMs, 8000);
}));

test('POST /ask: bad bodies -> 400', quiet(async () => {
  for (const b of [{}, { question: '', snapshot: {} }, { question: 'x'.repeat(301), snapshot: { lookups: [] } }, { question: 'Who?' },
    { question: 'Who?', snapshot: { lookups: 'no' } }, { question: 'Who?', snapshot: { lookups: [{ domain: 'a.com', hour: '2am' }] } }]) {
    assert.equal((await askHttp('', false, b)).status, 400, JSON.stringify(b).slice(0, 60));
  }
}));
