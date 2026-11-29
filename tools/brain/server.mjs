// Jetson brain HTTP server (B2 rules + B3d local LLM: summary on /analyze, why/fix on /explain, A1 answers on /ask; env LLM=off for rules
// only, /analyze?fast=1 skips the summary). Node 20+, no deps.
//   node tools/brain/server.mjs   (PORT env, default 8787)
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { analyze, loadBadlists, loadState, loadTrackers, saveState, STATE_FILE } from './rules.mjs';
import { ASK_BUSY, LIMITS_ASK, MODEL, RULES_ONLY, TOP_N, answer, askFacts, explain, ruleExplain, summarize, warmup } from './llm.mjs';

export const MAX_BODY = 1024 * 1024;
export { MODEL };

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';
const optStr = (v) => v === undefined || isStr(v);

/** Returns an error message, or null when the snapshot is valid. */
export function validate(b) {
  if (!isObj(b)) return 'body must be a JSON object';
  if (!optStr(b.device)) return 'device must be a string';
  if (b.window !== undefined && !isStr(b.window) && !isObj(b.window)) return 'window must be a string or object';
  for (const k of ['lookups', 'apps', 'access', 'blocked']) {
    if (b[k] !== undefined && !Array.isArray(b[k])) return `${k} must be an array`;
  }
  if (!Array.isArray(b.lookups)) return 'lookups is required';
  for (const [i, l] of b.lookups.entries()) {
    if (!isObj(l) || !isStr(l.domain)) return `lookups[${i}].domain must be a string`;
    for (const f of ['company', 'category', 'timestamp', 'status']) {
      if (l[f] !== undefined && l[f] !== null && !isStr(l[f]) && typeof l[f] !== 'number') return `lookups[${i}].${f} is invalid`;
    }
  }
  for (const [i, a] of (b.apps ?? []).entries()) {
    if (!isObj(a) || !isStr(a.app)) return `apps[${i}].app must be a string`;
    if (a.domains !== undefined && !(Array.isArray(a.domains) && a.domains.every(isStr))) return `apps[${i}].domains must be strings`;
    if (a.hits !== undefined && typeof a.hits !== 'number') return `apps[${i}].hits must be a number`;
  }
  for (const [i, a] of (b.access ?? []).entries()) {
    if (!isObj(a) || !isStr(a.app) || !isStr(a.permission)) return `access[${i}] needs app and permission strings`;
  }
  if (!(b.blocked ?? []).every(isStr)) return 'blocked must be strings';
  return null;
}

/** Returns an error message, or null when the /explain body is valid. */
export function validateExplain(b) {
  if (!isObj(b)) return 'body must be a JSON object';
  if (b.kind !== 'why' && b.kind !== 'fix') return 'kind must be "why" or "fix"';
  const f = b.finding;
  if (!isObj(f) || !isStr(f.id) || !f.id) return 'finding.id must be a string';
  if (!isStr(f.title) || !isStr(f.detail)) return 'finding needs title and detail strings';
  for (const k of ['fix', 'evidence']) {
    if (f[k] !== undefined && !(Array.isArray(f[k]) && f[k].every(isStr))) return `finding.${k} must be strings`;
  }
  return null;
}

/** Returns an error message, or null when the /ask body {question, snapshot} is valid. */
export function validateAsk(b) {
  if (!isObj(b)) return 'body must be a JSON object';
  if (!isStr(b.question) || !b.question.trim()) return 'question must be a string';
  if (b.question.length > LIMITS_ASK.question) return `question over ${LIMITS_ASK.question} characters`;
  const err = validate(b.snapshot);
  if (err) return `snapshot: ${err}`;
  const hhmm = (x) => x.hour === undefined || (isStr(x.hour) && /^\d{2}:\d{2}$/.test(x.hour));
  if (!b.snapshot.lookups.every(hhmm) || !(b.snapshot.access ?? []).every(hhmm)) return 'hour must be "HH:MM"';
  return null;
}

/** Rule findings (no LLM). Stores only the last snapshot's domains. */
// save=false: reads but does not store state.
export function ruleReply(body, { stateFile = STATE_FILE, trackers = loadTrackers(), badlists = loadBadlists(), save = true } = {}) {
  const prev = loadState(stateFile);
  const { summary, findings, state } = analyze(body, { trackers, badlists, prev });
  if (save) {
    try {
      saveState(state, stateFile);
    } catch (e) {
      console.error('state not saved:', e.message);
    }
  }
  return { summary, findings, more: findings.length > TOP_N, model: RULES_ONLY, generatedAt: new Date().toISOString() };
}

function send(res, status, body) {
  res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (declared > MAX_BODY) return reject(Object.assign(new Error('too large'), { status: 413 }));
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        req.removeAllListeners('data');
        reject(Object.assign(new Error('too large'), { status: 413 }));
        req.resume();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function createServer(opts = {}) {
  const trackers = opts.trackers ?? loadTrackers();
  const badlists = opts.badlists ?? loadBadlists();
  // opts.llm: false = rules only; object = summarize()/explain() options (url, model, timeoutMs, fetch).
  const llm = opts.llm ?? (process.env.LLM === 'off' ? false : {});
  return http.createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    const path = u.pathname;
    const fast = u.searchParams.get('fast') === '1';
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      return res.end();
    }
    if (path === '/health') {
      if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });
      return send(res, 200, { ok: true, model: MODEL });
    }
    if (path === '/analyze' || path === '/explain' || path === '/ask') {
      if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
      let text;
      try {
        text = await readBody(req);
      } catch (e) {
        res.setHeader('Connection', 'close');
        return send(res, e.status ?? 400, { error: e.status === 413 ? 'body over 1 MB' : 'bad body' });
      }
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return send(res, 400, { error: 'invalid JSON' });
      }
      if (path === '/ask') {
        const err = validateAsk(body);
        if (err) return send(res, 400, { error: err });
        if (llm === false) return send(res, 200, { answer: ASK_BUSY, ai: false, model: RULES_ONLY, llm: { ms: 0, status: 'LLM off' } });
        // Rule findings (not stored) give the model the same titles the app shows.
        const { findings } = ruleReply(body.snapshot, { stateFile: opts.stateFile, trackers, badlists, save: false });
        const facts = askFacts(body.snapshot, { trackers, findings });
        return send(res, 200, await answer(body.question.trim(), facts, llm));
      }
      if (path === '/explain') {
        const err = validateExplain(body);
        if (err) return send(res, 400, { error: err });
        if (llm === false) return send(res, 200, ruleExplain(body.finding, body.kind));
        return send(res, 200, await explain(body.finding, body.kind, llm));
      }
      const err = validate(body);
      if (err) return send(res, 400, { error: err });
      // Rule findings at once; only the 1-sentence summary waits for the LLM (max 6 s). fast=1 skips it.
      const reply = ruleReply(body, { stateFile: opts.stateFile, trackers, badlists });
      if (fast || llm === false) return send(res, 200, { ...reply, ai: false });
      const s = await summarize(reply, llm);
      return send(res, 200, { ...reply, summary: s.summary, model: s.model, ai: s.ai, llm: s.llm });
    }
    return send(res, 404, { error: 'not found' });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT ?? 8787);
  createServer().listen(port, '0.0.0.0', () => {
    console.log(`brain on :${port}`);
    if (process.env.LLM !== 'off') warmup();
  });
}
