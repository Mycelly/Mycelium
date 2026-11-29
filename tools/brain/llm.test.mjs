// node --test tools/brain/   (fake Ollama, no real model needed)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { ASK_BUSY, ASK_NOT_IN_DATA, LIMITS_ASK, askFacts, blockAnswer, checkAnswer, focusFacts, addNotes, checkFix, checkText, checkWhy, clearCache, explain, invents, rawPaths, settingsPaths, summarize, summaryStats, trimWords, warmup, LIMITS, RULES_ONLY, TOP_N } from './llm.mjs';
import { createServer } from './server.mjs';

const rules = {
  summary: 'Rule summary.',
  findings: [
    { id: 'top', severity: 'low', title: 'T top', detail: 'D top', evidence: ['e1'], fix: ['f1'], action: null },
    { id: 'night', severity: 'medium', title: 'T night', detail: 'D night', evidence: ['e2'], fix: ['f2'], action: null },
    { id: 'bad', severity: 'high', title: 'T bad', detail: 'D bad', evidence: ['e3'], fix: ['f3'],
      action: { type: 'block', domains: ['bad.example'] } },
  ],
};
const clone = () => structuredClone(rules);
const perm = {
  id: 'night-permission-weather-location', severity: 'medium', title: 'Weather used location at night',
  detail: 'Weather used location 3 times between 00:00 and 06:00.', evidence: ['02:00 location'],
  fix: [
    'On the iPhone: Settings > Privacy & Security > Location Services > Weather: turn it off or choose "Never" / "While Using".',
    'On Android: Settings > Apps > Weather > Permissions.',
    'If you do not use the app, delete it.',
  ],
  action: null,
};
const IOS = 'Settings > Privacy & Security > Location Services > Weather';
const AND = 'Settings > Apps > Weather > Permissions';

// Fake Ollama: reply() decides the response per request.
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
beforeEach(() => {
  clearCache();
  reqs = [];
});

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

test('summary: /api/chat, format json, no stream, think off, keep_alive 30m, num_predict 80, only titles sent', quiet(async () => {
  reply = chat({ summary: 'Some apps may share data.' });
  const r = await summarize(clone(), { url, model: 'm1' });
  assert.equal(lastReq.path, '/api/chat');
  const b = lastReq.body;
  assert.equal(b.model, 'm1');
  assert.equal(b.stream, false);
  assert.equal(b.format, 'json');
  assert.equal(b.think, false);
  assert.equal(b.keep_alive, '30m');
  assert.equal(b.options.num_predict, 80);
  const sent = JSON.parse(b.messages.at(-1).content);
  assert.deepEqual(Object.keys(sent.findings[0]).sort(), ['severity', 'title']);
  assert.equal(sent.findings[0].title, 'T bad', 'high first');
  assert.ok(!JSON.stringify(sent).includes('bad.example'), 'evidence/actions are not sent');
  assert.match(b.messages[0].content, /may or might/);
  assert.deepEqual(r, { summary: 'Some apps may share data.', model: 'm1', ai: true, llm: r.llm });
}));

test(`summary: one sentence, at most ${LIMITS.summary} words; leaked <think> stripped`, quiet(async () => {
  reply = () => ({ status: 200, body: { message: { content: `<think>x</think>{"summary":"${'word '.repeat(40)}end. Second one."}` } } });
  const r = await summarize(clone(), { url });
  assert.equal(r.ai, true);
  assert.equal(r.summary.split(' ').length, LIMITS.summary);
  assert.ok(!r.summary.includes('Second'));
}));

test('summary falls back to the rule summary (ai:false): down, timeout, bad JSON, dishonest, invented number', quiet(async () => {
  const cases = [
    [{ url: 'http://127.0.0.1:1' }, null],
    [{ url, timeoutMs: 200 }, () => ({ hang: true })],
    [{ url }, () => ({ status: 200, body: { message: { content: 'not json' } } })],
    [{ url }, chat({ summary: 'Your phone is clean.' })],
    [{ url }, chat({ summary: 'An app is spying on you.' })],
    [{ url }, chat({ summary: '12 apps may track you.' })],
  ];
  for (const [opts, r] of cases) {
    if (r) reply = r;
    const t = Date.now();
    const res = await summarize(clone(), opts);
    assert.equal(res.ai, false);
    assert.equal(res.model, RULES_ONLY);
    assert.equal(res.summary, rules.summary);
    assert.ok(Date.now() - t < 2000);
  }
}));

test('model that rejects think (400) is retried once without it', quiet(async () => {
  reply = (q) => ('think' in q.body ? { status: 400, body: { error: 'does not support thinking' } } : chat({ summary: 'Ok may.' })());
  const r = await summarize(clone(), { url });
  assert.equal(reqs.length, 2);
  assert.ok(!('think' in reqs[1].body));
  assert.equal(r.summary, 'Ok may.');
}));

test('no findings: no LLM call', quiet(async () => {
  const r = await summarize({ summary: 'None.', findings: [] }, { url });
  assert.equal(reqs.length, 0);
  assert.equal(r.ai, false);
}));

test(`why: only that finding is sent, at most ${LIMITS.why} words, cached by id+kind`, quiet(async () => {
  reply = chat({ why: `Location at night may show where you sleep. ${'more '.repeat(60)}` });
  const r = await explain(perm, 'why', { url, model: 'm1' });
  const sent = JSON.parse(lastReq.body.messages.at(-1).content);
  assert.deepEqual(Object.keys(sent).sort(), ['detail', 'evidence', 'title']);
  assert.match(lastReq.body.messages[0].content, /ONE privacy finding/);
  assert.equal(r.ai, true);
  assert.equal(r.cached, false);
  assert.equal(r.why.split(' ').length, LIMITS.why);
  const again = await explain(perm, 'why', { url, model: 'm1' });
  assert.equal(reqs.length, 1, 'second call from cache');
  assert.equal(again.cached, true);
  assert.equal(again.why, r.why);
  await explain(perm, 'fix', { url });
  assert.equal(reqs.length, 2, 'other kind is a separate cache entry');
  await explain({ ...perm, detail: 'Weather used location 5 times.' }, 'why', { url });
  assert.equal(reqs.length, 3, 'changed finding text is not served from cache');
}));

test('why falls back to the rule detail with ai:false (timeout 6 s default, dishonest, invented facts); failures not cached', quiet(async () => {
  for (const [r, opts] of [
    [() => ({ hang: true }), { url, timeoutMs: 200 }],
    [chat({ why: 'The app is stealing your data.' }), { url }],
    [chat({ why: 'It may send data to tracker.example.com.' }), { url }],
    [chat({ why: 'It might do this 40 times a day.' }), { url }],
  ]) {
    reply = r;
    const res = await explain(perm, 'why', opts);
    assert.deepEqual([res.ai, res.why, res.model], [false, perm.detail, RULES_ONLY]);
  }
  reply = chat({ why: 'It may show your routine.' });
  assert.equal((await explain(perm, 'why', { url })).ai, true);
}));

test('fix: AI steps kept, no invented path, max 3 steps', quiet(async () => {
  const good = [`iPhone: open ${IOS} and choose "While Using".`, `Android: open ${AND}.`];
  reply = chat({ fix: good });
  const r = await explain(perm, 'fix', { url });
  assert.deepEqual([r.ai, r.fix], [true, good]);
  for (const bad of [
    [`Open ${IOS}.`, `Open ${AND}.`, 'Open Settings > Privacy & Security > Camera.'], // invented path
    [`Open ${IOS}.`, `Open ${AND}.`, 'a', 'b'], // 4 steps
  ]) {
    clearCache();
    reply = chat({ fix: bad });
    const res = await explain(perm, 'fix', { url });
    assert.deepEqual([res.ai, res.fix], [false, perm.fix], JSON.stringify(bad));
  }
}));

test('settingsPaths / checkFix / invents helpers', () => {
  assert.deepEqual(settingsPaths(perm.fix.join(' ')), [IOS.toLowerCase(), AND.toLowerCase()]);
  assert.deepEqual(settingsPaths('iPhone: Settings > General > Background App Refresh, turn it off'), ['settings > general > background app refresh']);
  const noPath = { id: 'x', title: 't', detail: 'd', fix: ['Tap Block to stop these domains.'] };
  assert.deepEqual(checkFix(['Tap Block.'], noPath), { steps: ['Tap Block.'] });
  assert.match(checkFix(['Open Settings > Privacy & Security.'], noPath).reason, /path not in the rule/, 'no settings path when the rule has none');
  assert.deepEqual(checkFix([`Open ${IOS}.`], perm), { steps: [`Open ${IOS}.`] }, 'a lost path becomes a note, not a reject');
  assert.match(checkFix(['a', 'b', 'c', 'd'], perm).reason, /4 steps/);
  assert.equal(invents('3 times at 02:00', perm.detail + '02:00'), null);
  assert.equal(invents('9 times', perm.detail), '9');
  assert.deepEqual(rawPaths(perm.fix.join(' ')), [IOS, AND]);
});

test('accusing summaries seen on the Jetson (qwen2.5:3b) are rejected', quiet(async () => {
  for (const t of [
    'May involve unauthorized tracking and access to microphone and contacts.',
    'May involve unauthorized use of microphone and location.',
    'The app may use the microphone without your permission.',
    'Some lookups look suspicious.',
    'An app may be illegally sharing data.',
  ]) {
    assert.match(checkText(t, LIMITS.summary, JSON.stringify(rules)).reason, /banned word/, t);
    reply = chat({ summary: t });
    const r = await summarize(clone(), { url });
    assert.deepEqual([r.ai, r.summary], [false, rules.summary], t);
  }
}));

test('fix prompt gets the exact Settings paths as mustInclude', quiet(async () => {
  reply = chat({ fix: ['x'] });
  await explain(perm, 'fix', { url });
  const sent = JSON.parse(lastReq.body.messages.at(-1).content);
  assert.deepEqual(sent.mustInclude, [IOS, AND]);
  assert.match(lastReq.body.messages[0].content, /mustInclude exactly/);
}));

test('server log says why the AI text was rejected and shows it', async () => {
  const lines = [];
  const { error, log } = console;
  console.error = console.log = (...a) => lines.push(a.join(' '));
  try {
    reply = chat({ fix: [`Open ${IOS}.`, 'Open Settings > Privacy & Security > Camera.'] });
    const r = await explain(perm, 'fix', { url });
    assert.match(r.llm.status, /^rejected: step 2: .*|^rejected: path not in the rule/);
    reply = chat({ summary: 'May involve unauthorized use of microphone.' });
    await summarize(clone(), { url });
    reply = () => ({ hang: true });
    assert.equal((await explain(perm, 'why', { url, timeoutMs: 100 })).llm.status, 'timeout');
  } finally {
    Object.assign(console, { error, log });
  }
  assert.match(lines[0], /LLM fix .* rejected: path not in the rule "settings > privacy & security > camera" .* text \["Open Settings/);
  assert.match(lines[1], /LLM summary rejected: banned word "unauthorized" .* text "May involve/);
  assert.match(lines[2], /LLM why .* timeout in/);
});

test('trimWords cuts to the word limit and marks the cut', () => {
  assert.equal(trimWords('a b c', 5), 'a b c');
  assert.equal(trimWords('one two three, four', 3), 'one two three…');
});

test('warmup loads the model with empty messages and keep_alive', quiet(async () => {
  reply = () => ({ status: 200, body: { done_reason: 'load', done: true } });
  assert.equal(await warmup({ url, model: 'm1' }), true);
  assert.deepEqual(lastReq.body.messages, []);
  assert.equal(lastReq.body.keep_alive, '30m');
  assert.equal(await warmup({ url: 'http://127.0.0.1:1', model: 'm1' }), false, 'never throws when down');
}));

const brain = async (llm) => {
  const stateFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'brain-llm-')), 'state.json');
  const srv = createServer({ stateFile, llm });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { srv, base: `http://127.0.0.1:${srv.address().port}` };
};
const snap = fs.readFileSync(new URL('./fixtures/snapshot-night.json', import.meta.url), 'utf8');
const post = (b, p, body) => fetch(`${b}${p}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });

test('POST /analyze: rule findings unchanged + AI summary', quiet(async () => {
  const { srv, base } = await brain(false);
  const ruleJ = await (await post(base, '/analyze', snap)).json();
  srv.close();
  reply = chat({ summary: 'Some apps may send lookups to trackers.' });
  const b2 = await brain({ url, model: 'fake-model' });
  const r = await post(b2.base, '/analyze', snap);
  const j = await r.json();
  b2.srv.close();
  assert.equal(r.status, 200);
  assert.equal(j.model, 'fake-model');
  assert.equal(j.ai, true);
  assert.equal(j.summary, 'Some apps may send lookups to trackers.');
  assert.deepEqual(j.findings, ruleJ.findings, 'findings are pure rules');
  assert.equal(j.more, j.findings.length > TOP_N);
  assert.equal(ruleJ.ai, false);
}));

test('POST /explain: AI text, rule text when LLM off, 400 on bad body', quiet(async () => {
  reply = chat({ why: 'It may show your routine.' });
  const on = await brain({ url, model: 'fake-model' });
  const j = await (await post(on.base, '/explain', { finding: perm, kind: 'why' })).json();
  assert.deepEqual([j.id, j.kind, j.why, j.ai, j.model], [perm.id, 'why', 'It may show your routine.', true, 'fake-model']);
  for (const bad of [{ finding: perm, kind: 'how' }, { kind: 'why' }, { finding: { id: 'x' }, kind: 'fix' }]) {
    assert.equal((await post(on.base, '/explain', bad)).status, 400);
  }
  assert.equal((await fetch(`${on.base}/explain`)).status, 405);
  on.srv.close();
  const off = await brain(false);
  const k = await (await post(off.base, '/explain', { finding: perm, kind: 'fix' })).json();
  off.srv.close();
  assert.deepEqual([k.fix, k.ai, k.model], [perm.fix, false, RULES_ONLY]);
}));

const badlist = {
  id: 'badlist-example', severity: 'high', title: '1 domain on the "example" list', detail: 'The phone looked up 1 domain.',
  evidence: ['bad.example'],
  fix: [
    'Look for apps you do not recognise and delete them.',
    'iPhone: Settings > General > VPN & Device Management, remove profiles you did not install.',
    'Tap Block to stop these domains on this network list (blocks for every app and website, not one app).',
    'Check your apps still work afterwards; undo the block if one breaks.',
  ],
  action: { type: 'block', domains: ['bad.example'] },
};

test('fix: block steps come word for word from the rule, after the AI steps (Jetson case)', quiet(async () => {
  // What qwen2.5:3b answered on the Jetson: the block note "every app ... not one app" and the undo step were lost.
  reply = chat({ fix: [
    'Look for apps you do not recognise and delete them.',
    'iPhone: Remove profiles you did not install from Settings > General > VPN & Device Management.',
    'Tap Block to stop these domains on this network list.',
  ] });
  const r = await explain(badlist, 'fix', { url });
  const sent = JSON.parse(lastReq.body.messages.at(-1).content);
  assert.deepEqual(sent.fix, badlist.fix.slice(0, 2), 'block steps are not sent to the AI');
  assert.equal(r.ai, true);
  assert.deepEqual(r.fix, [
    'Look for apps you do not recognise and delete them.',
    'iPhone: Remove profiles you did not install from Settings > General > VPN & Device Management.',
    badlist.fix[2],
    badlist.fix[3],
  ]);
}));

test('fix: a finding with only block steps skips the AI', quiet(async () => {
  const f = { ...badlist, id: 'top-companies', fix: badlist.fix.slice(2) };
  const r = await explain(f, 'fix', { url });
  assert.equal(reqs.length, 0);
  assert.deepEqual([r.ai, r.fix, r.llm.status], [false, f.fix, 'only block steps']);
}));

test('fix: when the AI fails, the full rule fix (with block steps) comes back', quiet(async () => {
  reply = chat({ fix: ['Open Settings > Privacy & Security > Camera.'] }); // invents a path
  const r = await explain(badlist, 'fix', { url });
  assert.deepEqual([r.ai, r.fix], [false, badlist.fix]);
  assert.match(r.llm.status, /path not in the rule/);
}));

test('summary prompt: says what was seen, forbids the accusing words', quiet(async () => {
  reply = chat({ summary: 'An app used the microphone, which may not fit it.' });
  await summarize(clone(), { url });
  const sys = lastReq.body.messages[0].content;
  assert.match(sys, /Describe only what was seen/);
  assert.match(sys, /Examples .*"Notes used the microphone at night, which may not fit it\." "Most tracker lookups went to Google and Meta\."/);
  assert.match(sys, /Never use these words: unauthorized, illegal, spying, malicious, hacked, stealing\./);
}));

test('summary: any banned word -> rule summary after ONE try; accepted count goes up only on ok', quiet(async () => {
  for (const w of ['unauthorized', 'illegal', 'spying', 'malicious', 'hacked', 'stealing']) {
    reqs = [];
    const before = { ...summaryStats };
    reply = chat({ summary: `An app may be ${w} your data.` });
    const r = await summarize(clone(), { url });
    assert.deepEqual([r.ai, r.summary, r.model, reqs.length], [false, rules.summary, RULES_ONLY, 1], w);
    assert.deepEqual(summaryStats, { tries: before.tries + 1, accepted: before.accepted }, w);
  }
  const before = summaryStats.accepted;
  reply = chat({ summary: 'An app used the microphone at night, which may not fit it.' });
  assert.equal((await summarize(clone(), { url })).ai, true);
  assert.equal(summaryStats.accepted, before + 1);
}));

test('summary: AI_SUMMARY off -> rule summary, no LLM call', quiet(async () => {
  reqs = [];
  const r = await summarize(clone(), { url, aiSummary: 'off' });
  assert.deepEqual([r.ai, r.summary, r.llm.status, reqs.length], [false, rules.summary, 'AI_SUMMARY off', 0]);
}));

test('fix: AI text that lacks a Settings path or safety note gets it as "Note: …" (all findings)', quiet(async () => {
  // Permission finding (no block): the AI drops the Android path.
  reply = chat({ fix: [`iPhone: open ${IOS}.`, 'Delete the app if you do not use it.'] });
  const p = await explain(perm, 'fix', { url });
  assert.deepEqual([p.ai, p.fix], [true, [`iPhone: open ${IOS}.`, 'Delete the app if you do not use it.', `Note: ${AND}.`]]);
  assert.deepEqual(addNotes(['Open settings>general>vpn & device management.'], ['Settings > General > VPN & Device Management',
    'blocks for every app and website, not one app', 'check your apps still work']),
  ['Open settings>general>vpn & device management.', 'Note: Blocks for every app and website, not one app.', 'Note: Check your apps still work.']);
}));

const mic = {
  id: 'night-permission-com-example-notes-microphone', severity: 'high', title: 'Notes used the microphone at 02:40',
  detail: 'Notes used the microphone at 02:40 (between 00:00 and 06:00). The microphone can pick up what is said near the phone.',
  about: ['Notes', 'microphone', '02:40'], evidence: ['Notes (com.example.notes), microphone, 2026-11-29 02:40'],
  fix: ['On the iPhone: Settings > Privacy & Security > Microphone > Notes: turn it off.'], action: null,
};

test('why prompt asks for concrete evidence + what it can reveal; "about" is sent', quiet(async () => {
  reply = chat({ why: 'Notes used the microphone at 02:40; the microphone can pick up what is said near the phone.' });
  const r = await explain(mic, 'why', { url });
  assert.equal(r.ai, true);
  const sys = lastReq.body.messages[0].content;
  assert.match(sys, /concrete evidence/);
  assert.match(sys, /can reveal/);
  assert.match(sys, /may or might only for guesses/);
  assert.deepEqual(JSON.parse(lastReq.body.messages.at(-1).content).about, mic.about);
}));

test('why: vague, hedged or evidence-free text -> rule detail', quiet(async () => {
  for (const t of [
    'This could expose you to harmful content.',
    'Your privacy may be at risk.',
    'This is a privacy risk.',
    'Notes may have used the microphone at 02:40.',
    'This may matter for your privacy because apps can listen.',
    'Notes used the microphone at 02:40, which may not fit what the app does.',
    'Notes used the microphone at 02:40, a privacy concern.',
    'Notes used the microphone at 02:40, suggesting misuse of permissions.',
  ]) {
    assert.ok(checkWhy(t, mic).reason, t);
    reply = chat({ why: t });
    const r = await explain(mic, 'why', { url });
    assert.deepEqual([r.ai, r.why], [false, mic.detail], t);
  }
  assert.equal(checkWhy('The microphone can pick up speech near the phone.', mic).text, 'The microphone can pick up speech near the phone.');
}));

// A1: POST /ask
const askBody = (question) => ({ question, snapshot: JSON.parse(snap) });

test('askFacts: counts, companies, apps, phone hours and night come from the snapshot only', () => {
  const findings = [{ severity: 'medium', title: 'Flashlight used the microphone at 07:30' }, { severity: 'low', title: '3 lookups between 00:00 and 06:00' },
    { severity: 'high', title: 'Bad list', action: { type: 'block', domains: ['a.example', 'b.example', 'c.example', 'd.example'] } }];
  const s = JSON.parse(snap);
  s.lookups[0].hour = '02:10';
  s.access[1].hour = '03:30';
  const f = askFacts(s, { trackers: { 'appsflyer.com': { company: 'AppsFlyer', category: 'analytics' } }, findings, clockOf: () => '2026-11-29 12:00' });
  assert.equal(f.lookups, 6);
  assert.equal(f.trackerLookups, 4);
  assert.deepEqual(f.companies[0], { company: 'Google', category: 'analytics', lookups: 2 });
  assert.equal(f.apps[0].app, 'Flashlight');
  assert.equal(f.apps[0].trackerCompanies, 3);
  assert.deepEqual(f.access.find((a) => a.permission === 'microphone'), { app: 'Flashlight', permission: 'microphone', count: 1, times: ['03:30'] });
  assert.equal(f.domains.find((d) => d.domain === 'app-measurement.com').times[0], '02:10', 'phone hour wins');
  assert.equal(f.domains.find((d) => d.domain === 'www.apple.com').times[0], '12:00', 'else the Jetson clock');
  assert.equal(f.night.lookups, 1);
  assert.deepEqual(f.night.companies, [{ company: 'Google', category: 'analytics', lookups: 1 }]);
  assert.deepEqual(f.night.access, [{ app: 'Flashlight', permission: 'microphone', time: '03:30' }]);
  assert.deepEqual(f.night.events, ['02:10 lookup app-measurement.com (Google)', '03:30 Flashlight used microphone']);
  assert.deepEqual(f.findings.map((x) => x.title), ['Bad list', 'Flashlight used the microphone', '3 lookups at night']);
  assert.deepEqual(f.findings[0].block, ['a.example', 'b.example', 'c.example']);
  assert.deepEqual(f.blocked, ['doubleclick.net']);
  assert.doesNotMatch(JSON.stringify(f), /07:30|2026-/, 'no Jetson-clock title times, no dates');
  assert.equal(askFacts({ lookups: [{ domain: 'x.com' }] }).night, null, 'no times -> no night facts');
});

test('checkAnswer: times only from the facts, no dates, night only with times', () => {
  const facts = { night: { access: [{ time: '03:30' }] } };
  assert.equal(checkAnswer('Flashlight used the microphone at 03:30.', facts).text, 'Flashlight used the microphone at 03:30.');
  assert.match(checkAnswer('It happened at 03:31.', facts).reason, /time not in the facts "03:31"/);
  assert.match(checkAnswer('On 2026-11-29 it happened.', facts).reason, /date/);
  assert.match(checkAnswer('Nothing at night.', { night: null }).reason, /night/);
  const d = { domains: ['upload.spy-upload.invalid'] };
  assert.equal(checkAnswer('Block upload.spy-upload.invalid first.', d).text, 'Block upload.spy-upload.invalid first.', 'domain in facts is a name');
  assert.match(checkAnswer('Flashlight is spying.', d).reason, /banned/);
  assert.match(checkAnswer('TrackerLookups: 3.', { trackerLookups: 3 }).reason, /field name "trackerLookups"/);
  assert.equal(checkAnswer('AppsFlyer got 3 lookups.', { trackerLookups: 3, c: 'AppsFlyer' }).text, 'AppsFlyer got 3 lookups.');
});

test('POST /ask: accepted answer, request uses json, num_predict 120, keep_alive 30m', quiet(async () => {
  reply = chat({ answer: 'Flashlight used the microphone in the last 24 hours, which may not fit a flashlight.' });
  const { srv, base } = await brain({ url, model: 'fake-model' });
  const r = await post(base, '/ask', askBody('Did any app use the microphone?'));
  const j = await r.json();
  srv.close();
  assert.equal(r.status, 200);
  assert.equal(j.answer, 'Flashlight used the microphone in the last 24 hours, which may not fit a flashlight.');
  assert.equal(j.ai, true);
  assert.equal(j.model, 'fake-model');
  assert.equal(lastReq.body.format, 'json');
  assert.equal(lastReq.body.options.num_predict, 120);
  assert.equal(lastReq.body.keep_alive, '30m');
  const user = JSON.parse(lastReq.body.messages[1].content);
  assert.equal(user.question, 'Did any app use the microphone?');
  assert.equal(user.facts.lookups, 6);
  assert.match(lastReq.body.messages[0].content, /I can't see that in your data\./);
  assert.match(lastReq.body.messages[0].content, /unauthorized/);
}));

test('POST /ask: answer cut to 60 words', quiet(async () => {
  reply = chat({ answer: 'Google '.repeat(80) });
  const { srv, base } = await brain({ url });
  const j = await (await post(base, '/ask', askBody('Who?'))).json();
  srv.close();
  assert.equal(j.answer.split(/\s+/).length, LIMITS_ASK.words);
  assert.ok(j.answer.endsWith('…'));
}));

test('POST /ask: banned, accusing, hedged or invented answers -> "I can\'t see that in your data."', quiet(async () => {
  for (const a of ['Your phone is clean.', 'Flashlight is spying on you.', 'Flashlight may have used the microphone.',
    'Google got 4000 lookups.', 'Most went to tiktok.com.', '', 'Flashlight used the microphone at 11:11.',
    'Flashlight used the microphone on 2026-11-29.']) {
    reply = chat({ answer: a });
    const { srv, base } = await brain({ url });
    const j = await (await post(base, '/ask', askBody('Anything?'))).json();
    srv.close();
    assert.equal(j.answer, ASK_NOT_IN_DATA, a);
    assert.equal(j.ai, false, a);
    assert.match(j.llm.status, /^rejected/, a);
  }
}));

test('POST /ask: slow (> timeout) or down Ollama -> "The Jetson is busy, try again."', quiet(async () => {
  reply = () => ({ hang: true });
  const { srv, base } = await brain({ url, timeoutMs: 200 });
  const j = await (await post(base, '/ask', askBody('Who?'))).json();
  srv.close();
  assert.equal(j.answer, ASK_BUSY);
  assert.equal(j.llm.status, 'timeout');
  const down = await brain({ url: 'http://127.0.0.1:1' });
  const d = await (await post(down.base, '/ask', askBody('Who?'))).json();
  down.srv.close();
  assert.equal(d.answer, ASK_BUSY);
  const off = await brain(false);
  const o = await (await post(off.base, '/ask', askBody('Who?'))).json();
  off.srv.close();
  assert.equal(o.answer, ASK_BUSY);
  assert.equal(LIMITS_ASK.timeoutMs, 8000);
}));

test('POST /ask: bad bodies -> 400', quiet(async () => {
  const { srv, base } = await brain(false);
  for (const b of [{}, { question: '', snapshot: {} }, { question: 'x'.repeat(301), snapshot: { lookups: [] } },
    { question: 'Who?' }, { question: 'Who?', snapshot: { lookups: 'no' } },
    { question: 'Who?', snapshot: { lookups: [{ domain: 'a.com', hour: '2am' }] } }]) {
    const r = await post(base, '/ask', b);
    assert.equal(r.status, 400, JSON.stringify(b).slice(0, 60));
  }
  srv.close();
}));

test('focusFacts: night questions get only night facts, block questions only what to block', () => {
  const s = JSON.parse(snap);
  s.access[1].hour = '03:30';
  const f = askFacts(s, { findings: [{ severity: 'high', title: 'Bad list', action: { type: 'block', domains: ['upload.spy-upload.invalid'] } }], clockOf: () => '2026-11-29 12:00' });
  const n = focusFacts('What happened last night?', f);
  assert.deepEqual(Object.keys(n), ['device', 'period', 'night']);
  assert.equal(n.night.seen, true);
  assert.equal(focusFacts('night?', { ...f, night: { ...f.night, lookups: 0, access: [] } }).night.seen, false);
  const b = focusFacts('What should I block first?', f);
  assert.deepEqual(b.suggestions, ['upload.spy-upload.invalid: Bad list (high)']);
  assert.ok(b.trackers.length && b.trackers.every((t) => /: \w+, \d+ lookups$/.test(t)));
  assert.equal(focusFacts('Which app tracks me most?', f), f);
});

test('block questions: rule answer, most severe first, never an already blocked domain, no LLM call', quiet(async () => {
  assert.equal(blockAnswer({ suggestions: ['bad.example: On the list (high)', 'a.com: Google got most (medium)'], trackers: [] }),
    'Block bad.example (On the list) first. Then: a.com (Google got most). Blocking works for every app on This phone.');
  assert.equal(blockAnswer({ suggestions: [], trackers: ['t.com: Google, 2 lookups'] }), 'Block t.com (Google, 2 lookups) first. Blocking works for every app on This phone.');
  assert.match(blockAnswer({ suggestions: [], trackers: [] }), /^Nothing to block/);
  reqs = [];
  const { srv, base } = await brain({ url });
  const j = await (await post(base, '/ask', askBody('What should I block first?'))).json();
  srv.close();
  assert.equal(reqs.length, 0);
  assert.equal(j.ai, false);
  assert.match(j.answer, /^Block upload\.spy-upload\.invalid \(/);
  assert.doesNotMatch(j.answer, /doubleclick/);
}));
