// POST /ask (A3). Code builds a fact sheet (plain sentences) from the snapshot; lookups and permission use are always
// separate sentences. The 3 chips get fixed answers from these sentences. Typed questions: the AI may only rephrase
// fact sentences; every number in its answer must sit in a fact sentence with the same words after it, else the
// best-matching fact sentences are returned ("From your data"). Ollama down or > 8 s -> ASK_BUSY.
import { ask, bySeverity, checkText, MODEL, PROMPT_BANNED, RULES_ONLY, TOP_N } from './llm.mjs';
import { appLabel, localClock, matchSuffix, norm, normPermission, toMs } from './rules.mjs';

export const LIMITS_ASK = { words: 60, question: 300, timeoutMs: 8_000, companies: 8, domains: 5, apps: 5, nightList: 6, uses: 8, best: 3 };
export const ASK_NOT_IN_DATA = "I can't see that in your data.";
export const ASK_BUSY = 'The Jetson is busy, try again.';
export const CHIPS = { night: 'What happened last night?', app: 'Which app tracks me most?', block: 'What should I block first?' };
const NIGHT = 'at night (00:00 to 06:00)';
const PERMS = ['location', 'microphone', 'camera', 'contacts', 'photos', 'calendar', 'bluetooth', 'motion', 'health'];

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const count = (xs, key) => {
  const m = new Map();
  for (const x of xs) {
    const e = m.get(key(x));
    m.set(key(x), e ? { n: e.n + 1, x: e.x, all: [...e.all, x] } : { n: 1, x, all: [x] });
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
};
const isHour = (h) => typeof h === 'string' && /^\d{2}:\d{2}$/.test(h);
/** Phone hour ("hour", HH:MM) wins; else the Jetson's clock from the timestamp. */
const hourOf = (x, clockOf) => {
  if (isHour(x.hour)) return x.hour;
  const ms = toMs(x.timestamp);
  return ms === null ? null : clockOf(ms).slice(-5);
};
const atNight = (h) => h !== null && h < '06:00';
// Finding titles lose Jetson-clock times so the only times are the phone's.
const noTimes = (t) => String(t).replace(/\s*between 00:00 and 06:00/g, ' at night')
  .replace(/\s*at \d{1,2}:\d{2}( and \d+ more times?)?/g, '').replace(/\d{4}-\d{2}-\d{2}\s*/g, '');
const permWord = (p) => {
  const n = normPermission(p);
  return n === 'camera' || n === 'microphone' ? `the ${n}` : n;
};

/** Fact sheet: [{kind, text}] in plain sentences. Only these may be shown or rephrased. */
export function buildFacts(snap, { trackers = {}, findings = [], clockOf = localClock } = {}) {
  const blocked = new Set((snap.blocked ?? []).map(norm));
  const companyOf = new Map();
  const ls = (snap.lookups ?? []).map((l) => {
    const domain = norm(l.domain);
    const hit = l.company ? null : matchSuffix(domain, trackers);
    const company = l.company ?? hit?.value.company ?? null;
    if (company) companyOf.set(domain, company);
    return { domain, company, category: l.category ?? hit?.value.category ?? null, hour: hourOf(l, clockOf), blocked: l.status === 'blocked' || blocked.has(domain) };
  });
  const acc = (snap.access ?? []).map((a) => ({ app: appLabel(a.app), permission: permWord(a.permission), hour: hourOf(a, clockOf) }));
  const tr = ls.filter((l) => l.company);
  const facts = [];
  const add = (kind, text) => facts.push({ kind, text });

  add('total', `This phone made ${plural(ls.length, 'lookup')} in the last 24 hours; ${tr.length} of them went to tracker companies.`);
  const companies = count(tr, (l) => l.company);
  if (!companies.length) add('company', 'No tracker company lookups were seen.');
  for (const { n, x } of companies.slice(0, LIMITS_ASK.companies)) add('company', `${x.company} got ${plural(n, 'tracker lookup')}${x.category ? ` (${x.category})` : ''}.`);
  for (const { n, x } of count(ls, (l) => l.domain).slice(0, LIMITS_ASK.domains)) {
    add('domain', `${x.domain} was looked up ${plural(n, 'time')}${x.company ? ` (${x.company})` : ''}${x.blocked ? ', blocked' : ''}.`);
  }
  if (blocked.size) add('blocked', `Already blocked: ${list([...blocked])}.`);

  const apps = (snap.apps ?? []).map((a) => {
    const cs = [...new Set((a.domains ?? []).map((d) => companyOf.get(norm(d)) ?? matchSuffix(d, trackers)?.value.company).filter(Boolean))];
    return { app: appLabel(a.app), hits: a.hits ?? null, domains: (a.domains ?? []).length, companies: cs };
  }).sort((a, b) => b.companies.length - a.companies.length || (b.hits ?? 0) - (a.hits ?? 0));
  if (!apps.length) add('noapps', 'This data has no app names: live monitoring sees lookups, not which app made them.');
  for (const a of apps.slice(0, LIMITS_ASK.apps)) {
    add('app', `${a.app} made ${a.hits === null ? 'lookups' : plural(a.hits, 'lookup')} to ${plural(a.domains, 'domain')}, including ` +
      `${plural(a.companies.length, 'tracker company', 'tracker companies')}${a.companies.length ? `: ${list(a.companies)}` : ''}.`);
  }

  const hasHours = ls.some((l) => l.hour) || acc.some((a) => a.hour);
  if (!hasHours) add('night', 'This data has no times, so night lookups cannot be told apart.');
  else {
    const night = ls.filter((l) => atNight(l.hour)).sort((a, b) => a.hour.localeCompare(b.hour));
    const items = night.slice(0, LIMITS_ASK.nightList).map((l) => `${l.hour} ${l.domain}${l.company ? ` (${l.company})` : ''}`);
    const more = night.length - items.length;
    add('night', night.length
      ? `${NIGHT[0].toUpperCase()}${NIGHT.slice(1)} This phone made ${plural(night.length, 'lookup')}: ${items.join(', ')}${more ? ` and ${more} more` : ''}.`
      : `This phone made no lookups ${NIGHT}.`);
  }

  if (!acc.length) add('use', 'This data has no permission use (camera, microphone, location).');
  for (const { n, x, all } of count(acc, (a) => `${a.app}|${a.permission}`).slice(0, LIMITS_ASK.uses)) {
    const hours = [...new Set(all.map((a) => a.hour).filter(Boolean))].sort().slice(0, 5);
    add('use', `Permission use (not a lookup): ${x.app} used ${x.permission} ${plural(n, 'time')}${hours.length ? ` at ${list(hours)}` : ''}.`);
  }
  if (acc.length && hasHours) {
    const nightAcc = acc.filter((a) => atNight(a.hour)).sort((a, b) => a.hour.localeCompare(b.hour));
    add('nightuse', nightAcc.length
      ? `Permission use ${NIGHT}: ${list(nightAcc.slice(0, LIMITS_ASK.nightList).map((a) => `${a.app} used ${a.permission} at ${a.hour}`))}.`
      : `No permission use ${NIGHT}.`);
  }

  for (const f of bySeverity(findings).slice(0, TOP_N)) add('finding', `Finding (${f.severity}): ${noTimes(f.title)}.`);
  const seen = new Set();
  for (const f of bySeverity(findings)) {
    if (f.action?.type !== 'block') continue;
    for (const d of f.action.domains ?? []) {
      if (seen.has(d) || blocked.has(norm(d)) || seen.size >= 3) continue;
      seen.add(d);
      add('block', `${d}: ${noTimes(f.title)}.`);
    }
  }
  if (!seen.size) {
    for (const { n, x } of count(tr.filter((l) => !l.blocked), (l) => l.domain).slice(0, 3)) add('block', `${x.domain}: ${x.company}, ${plural(n, 'lookup')}.`);
  }
  return facts;
}

const texts = (facts, kind) => facts.filter((f) => f.kind === kind).map((f) => f.text);

/** Fixed answer for a chip (null when the question is not a chip). */
export function chipAnswer(question, facts) {
  const key = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').trim();
  const chip = Object.entries(CHIPS).find(([, q]) => key(q) === key(question))?.[0];
  if (!chip) return null;
  if (chip === 'night') return [...texts(facts, 'night'), ...(texts(facts, 'nightuse').length ? texts(facts, 'nightuse') : texts(facts, 'use').slice(0, 1))].join(' ');
  if (chip === 'app') {
    const apps = texts(facts, 'app');
    return apps.length ? apps[0] : [...texts(facts, 'noapps'), ...texts(facts, 'company').slice(0, 1)].join(' ');
  }
  const b = texts(facts, 'block').map((t) => t.replace(/^([^:]+): (.*)\.$/, '$1 ($2)'));
  if (!b.length) return 'Nothing to block in this data: no tracker or listed domain that is not blocked yet.';
  return `Block ${b[0]} first.${b.length > 1 ? ` Then: ${b.slice(1).join('; ')}.` : ''} Blocking works for every app on This phone.`;
}

const MATCH = 2;
const STOP = new Set('the a an and or of to in on at by for is are was were did do does my me i what which who how many much any app apps phone this that with from there have has most went go goes got get gets made make makes many much how'.split(' '));
const words = (s) => s.toLowerCase().match(/[a-z][a-z0-9-]+/g)?.filter((w) => !STOP.has(w)) ?? [];
const stem = (w) => (/ies$/.test(w) ? w.replace(/ies$/, 'y') : w.replace(/(?<!s)s$/, ''));

/** Fact sentences that best match the question (null when nothing matches). */
export const bestFacts = (question, facts) => matchFacts(question, facts)?.text ?? null;

/** {text, score} of the best-matching fact sentences, or null. score = matches of the top sentence. */
export function matchFacts(question, facts) {
  const q = new Set(words(question).map(stem));
  const night = /\bnight|\bsleep|\bmidnight/i.test(question);
  const perm = PERMS.some((p) => question.toLowerCase().includes(p)) || /permission/i.test(question);
  const fw = facts.map((f) => new Set(words(f.text).map(stem)));
  // Rare words count more: "google" beats "lookups", which is in most sentences.
  const df = (w) => fw.filter((set) => set.has(w)).length;
  const scored = facts.map((f, i) => {
    const hits = [...fw[i]].filter((w) => q.has(w));
    let weight = hits.reduce((sum, w) => sum + 1 / df(w), 0);
    if (night && (f.kind === 'night' || f.kind === 'nightuse')) weight += 1;
    if (perm && (f.kind === 'use' || f.kind === 'nightuse')) weight += 0.5;
    return { f, s: hits.length, weight, i };
  }).filter((x) => x.s > 0 || x.weight > 0).sort((a, b) => b.weight - a.weight || a.i - b.i);
  if (!scored.length) return null;
  const top = scored[0];
  const out = [];
  let n = 0;
  for (const { f, weight } of scored.slice(0, LIMITS_ASK.best)) {
    const w = f.text.split(/\s+/).length;
    if (out.length && (weight < 0.8 * top.weight || n + w > LIMITS_ASK.words)) break;
    out.push(f.text);
    n += w;
  }
  return { text: out.join(' '), score: top.s + (top.weight >= 1 ? 1 : 0) };
}

// Number tokens ("3", "03:30") with the unit words right after them ("tracker lookups"). Domains are masked first.
const DOMAIN = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi;
const UNITS = new Set(['lookup', 'time', 'tracker', 'company', 'domain', 'app', 'hour', 'minute', 'day', 'permission', 'use', 'night']);
function numbers(text) {
  const toks = text.replace(DOMAIN, 'site').toLowerCase().match(/\d{1,2}:\d{2}|\d+|[a-z]+/g) ?? [];
  return toks.flatMap((t, i) => {
    if (!/\d/.test(t)) return [];
    const unit = [];
    for (const w of toks.slice(i + 1).map(stem)) {
      if (!UNITS.has(w)) break;
      unit.push(w);
    }
    return [{ n: t, unit: unit.join(' ') }];
  });
}

/** {text} or {reason}. Banned words etc. as /analyze; numbers must match a fact sentence; permission words only next to permission facts. */
export function checkAnswer(v, facts) {
  const src = facts.map((f) => f.text).join(' ');
  if (typeof v !== 'string' || !v.trim()) return { reason: 'empty or not text' };
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(v)) return { reason: 'date' };
  const masked = v.replace(DOMAIN, (d) => (src.toLowerCase().includes(d.toLowerCase()) ? 'site' : d));
  const base = checkText(masked, LIMITS_ASK.words, src);
  if (base.reason) return base;
  const factNums = facts.map((f) => ({ f, nums: numbers(f.text) }));
  for (const sentence of v.split(/(?<=[.!?])\s+/)) {
    const used = new Set();
    for (const { n, unit } of numbers(sentence)) {
      // Same number with the same unit words (or none in the answer); times only need the same HH:MM.
      const hit = factNums.find(({ nums }) => nums.some((x) => x.n === n && (n.includes(':') || !unit || x.unit === unit)));
      if (!hit) return { reason: `number "${n}${unit ? ` ${unit}` : ''}" not in a fact sentence` };
      used.add(hit.f);
    }
    if (!used.size) continue;
    const perm = PERMS.find((p) => new RegExp(`\\b${p}\\b`, 'i').test(sentence));
    if (perm && ![...used].some((f) => f.text.toLowerCase().includes(perm))) return { reason: `mixes lookup counts with "${perm}"` };
  }
  return { text: trim(v) };
}
const trim = (v) => {
  const w = v.trim().split(/\s+/);
  return w.length <= LIMITS_ASK.words ? w.join(' ') : `${w.slice(0, LIMITS_ASK.words).join(' ').replace(/[\s,;:.–-]+$/, '')}…`;
};

const SYSTEM = [
  'You answer ONE question from a phone owner. Input: JSON {question, facts:[sentences]}.',
  `Output ONLY JSON {"answer":"<at most ${LIMITS_ASK.words} words>"}.`,
  'Pick the fact sentences that answer the question and rephrase them in plain words. Do not compute, add up or compare numbers:',
  'copy each number and time exactly with the words that follow it in the fact. Lookups and permission use are different things; never mix them.',
  `If no fact answers the question, answer exactly "${ASK_NOT_IN_DATA}"`,
  'Call the phone "This phone", never "I". No advice that is not in the facts.',
  `Never use these words: ${PROMPT_BANNED.join(', ')}. Never say clean, safe or nothing found. Use may or might only for guesses. Never accuse anyone.`,
].join(' ');

/** -> {answer, ai, source: "data"|"ai"|"busy"|"none", model, llm:{ms,status}}. opts.llm false = no AI (facts only). */
export async function answerQuestion(question, snap, { trackers, findings, clockOf, llm = {} } = {}) {
  const facts = buildFacts(snap, { trackers, findings, clockOf });
  const data = (text, status) => (text
    ? { answer: text, ai: false, source: 'data', model: RULES_ONLY, llm: { ms: 0, status } }
    : { answer: ASK_NOT_IN_DATA, ai: false, source: 'none', model: RULES_ONLY, llm: { ms: 0, status } });
  const chip = chipAnswer(question, facts);
  if (chip) return data(chip, 'chip answer from data');
  if (llm === false) return data(bestFacts(question, facts), 'LLM off: fact sentences');
  const model = llm.model ?? MODEL;
  const r = await ask('answer', { question, facts: facts.map((f) => f.text) }, { timeoutMs: LIMITS_ASK.timeoutMs, ...llm, system: SYSTEM });
  if (!r.json) {
    console.error(`LLM answer ${r.why} in ${r.ms} ms (${model})`);
    return { answer: ASK_BUSY, ai: false, source: 'busy', model: RULES_ONLY, llm: { ms: r.ms, status: r.why } };
  }
  const v = r.json.answer;
  if (typeof v === 'string' && v.trim() === ASK_NOT_IN_DATA) {
    // The small model gives up too often: fact sentences that clearly match the question win.
    const m = matchFacts(question, facts);
    console.log(`LLM answer not in data in ${r.ms} ms (${model})${m && m.score >= MATCH ? ', fact sentences match' : ''}`);
    if (m && m.score >= MATCH) return { ...data(m.text, 'AI said not in data; fact sentences match'), llm: { ms: r.ms, status: 'not in data, facts match' } };
    return { answer: ASK_NOT_IN_DATA, ai: true, source: 'none', model, llm: { ms: r.ms, status: 'not in data' } };
  }
  const c = checkAnswer(v, facts);
  if (c.text) {
    console.log(`LLM answer ok in ${r.ms} ms (${model})`);
    return { answer: c.text, ai: true, source: 'ai', model, llm: { ms: r.ms, status: 'ok' } };
  }
  console.error(`LLM answer rejected: ${c.reason} in ${r.ms} ms (${model}) text ${JSON.stringify(v ?? null).slice(0, 300)}`);
  return { ...data(bestFacts(question, facts), `rejected: ${c.reason}`), llm: { ms: r.ms, status: `rejected: ${c.reason}` } };
}
