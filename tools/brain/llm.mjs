// Brain LLM step (B3g). /analyze: the local Ollama model writes only the summary (1 sentence). /explain: it
// writes "why" or "fix" for ONE finding on demand. Findings, evidence and actions always come from the rules.
// Any failure or > 6 s -> rule text with ai:false; the server log says why and shows the rejected text. Node 20+.
import { appLabel, localClock, matchSuffix, mustKeepOf, norm, rawPaths, toMs } from './rules.mjs';

export { rawPaths };
export const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
export const MODEL = process.env.MODEL ?? 'qwen2.5:3b';
export const TIMEOUT_MS = 6_000;
export const KEEP_ALIVE = process.env.KEEP_ALIVE ?? '30m';
const WARMUP_MS = 120_000;
export const RULES_ONLY = 'none (rules only)';
export const TOP_N = 5;
export const OPTIONS = {
  summary: { temperature: 0.2, num_predict: 80 },
  why: { temperature: 0.2, num_predict: 120 },
  fix: { temperature: 0.2, num_predict: 200 },
  answer: { temperature: 0.2, num_predict: 120 },
};
export const LIMITS = { summary: 25, why: 40, fixSteps: 3, step: 30 };

const SEV = { high: 0, medium: 1, low: 2 };
// /ask: answer <= 60 words from the snapshot facts only; 8 s or Ollama down -> ASK_BUSY.
export const LIMITS_ASK = { words: 60, question: 300, timeoutMs: 8_000, domains: 30, access: 30, nightEvents: 12 };
export const ASK_NOT_IN_DATA = "I can't see that in your data.";
export const ASK_BUSY = 'The Jetson is busy, try again.';
export const ASK_PERIOD = 'in the last 24 hours';
export const ASK_NIGHT_NONE = 'Nothing was seen at night (00:00 to 06:00) in the last 24 hours.';
// Honest wording: never claim clean/safe (there are findings), never accuse.
const BANNED = /\b(clean|safe|no threats?|nothing (to worry|wrong|found)|no (known )?(signs|issues|problems)|spy(ing|ware)?|steal(s|ing)?|hack(ed|er|ing)?|malware|virus|stalk(s|ing|er)?|unauthori[sz]ed|illegal(ly)?|illicit|malicious|suspicious|without (your |the user'?s? )?(permission|consent|knowledge)|secretly|harmful( content)?|(at|a|any|serious|potential|security|privacy) risks?|dangerous|compromised|misuse[ds]?|threats?|(privacy|security) (concerns?|issues?))\b/i;
// A seen fact must not be hedged ("may have used").
const HEDGED = /\b(may|might|could) have (been )?(used|accessed|looked|contacted|sent|made|turned|run|opened)\b/i;
const PROMPT_BANNED = ['unauthorized', 'illegal', 'spying', 'malicious', 'hacked', 'stealing'];
const HONEST = 'State what was seen plainly (e.g. "Notes used the microphone at 02:40"); use may or might only for guesses ' +
  '(for example about what an app needs). Never accuse anyone. Do not add facts, numbers, apps, domains or settings that are not in the input.';

const SYSTEM = {
  summary: [
    'You sum up privacy findings for a phone owner. Input: JSON {summary, findings:[{severity,title}]}.',
    `Output ONLY JSON {"summary":"<one plain sentence, at most ${LIMITS.summary} words>"}.`,
    'Describe only what was seen, using the titles. Fill it only from the titles.',
    'Examples (other data, do not copy the names): "Notes used the microphone at night, which may not fit it."',
    '"Most tracker lookups went to Google and Meta."',
    `Never use these words: ${PROMPT_BANNED.join(', ')}.`,
    'There are findings: never say clean, safe or nothing found. No advice.', HONEST,
  ].join(' '),
  why: [
    'You explain ONE privacy finding to a phone owner. Input: JSON {title, detail, evidence, about}.',
    `Output ONLY JSON {"why":"<why this matters, plain words, at most ${LIMITS.why} words>"}. No fix steps.`,
    'Name the concrete evidence from "about": the app, permission or company, and the time if given.',
    'Then say what that permission or company can reveal, using the detail.',
    'Example (other data, do not copy): "Notes used the microphone at 02:40; the microphone can pick up what is said near the phone."',
    'Never use vague words like "harmful content", "at risk" or "threat".', HONEST,
  ].join(' '),
  fix: [
    'You rewrite the fix steps of ONE privacy finding in plain words. Input: JSON {title, detail, fix:[steps], mustInclude:[paths]}.',
    `Output ONLY JSON {"fix":["step", ...]} with at most ${LIMITS.fixSteps} short steps.`,
    'Copy every string in mustInclude exactly, character for character, into a step. Use no other "Settings >" paths.', HONEST,
  ].join(' '),
  answer: [
    'You answer ONE question from a phone owner about their own phone data. Input: JSON {question, facts}.',
    `Output ONLY JSON {"answer":"<plain words, at most ${LIMITS_ASK.words} words>"}.`,
    'Use ONLY the facts. No general knowledge, no advice that is not in the facts, no guesses about what is not there.',
    `If the facts do not answer the question, answer exactly "${ASK_NOT_IN_DATA}"`,
    'Times are phone local time (HH:MM). Use only times that are in the facts, copied exactly; no dates.',
    'Night means 00:00 to 06:00. For night questions retell night.events in time order (all permission uses, the most notable lookups) and give the night lookup count.',
    'For block questions name the first suggestions in order, each with its reason in plain words.',
    'Write full sentences like a person, never JSON or field names. Call the phone "This phone", never "I".',
    `Never use these words: ${PROMPT_BANNED.join(', ')}. Never say clean, safe or nothing found.`,
    'State what was seen plainly; use may or might only for guesses (for example about what an app needs). Never accuse anyone.',
  ].join(' '),
};

/** Cuts to max words; marks a cut with "…". */
export function trimWords(text, max) {
  const words = text.trim().split(/\s+/);
  if (words.length <= max) return words.join(' ');
  return words.slice(0, max).join(' ').replace(/[\s,;:.–-]+$/, '') + '…';
}

export const bySeverity = (findings) =>
  findings.map((f, i) => [f, i]).sort((a, b) => SEV[a[0].severity] - SEV[b[0].severity] || a[1] - b[1]).map((x) => x[0]);

const firstSentence = (t) => t.trim().replace(/^(.+?[.!?])\s+\S[\s\S]*$/, '$1');

// "No invented facts": every number and domain-like word in the AI text must be in the input.
const NUM = /\d+/g;
const DOMAIN = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi;
/** First number or domain in out that is not in source, or null. */
export function invents(out, source) {
  const src = source.toLowerCase();
  return [...(out.match(NUM) ?? []), ...(out.match(DOMAIN) ?? [])].find((w) => !src.includes(w.toLowerCase())) ?? null;
}

/** {text} or {reason}: "why" must also name at least one concrete term from finding.about (when it has one). */
export function checkWhy(v, finding) {
  const c = checkText(v, LIMITS.why, JSON.stringify(finding));
  const about = (finding.about ?? []).map((a) => String(a).toLowerCase());
  if (c.text && about.length && !about.some((a) => c.text.toLowerCase().includes(a))) return { reason: 'names no evidence from about' };
  if (c.text && /may not fit/i.test(c.text) && !/may not fit/i.test(finding.title ?? '')) return { reason: 'copied "may not fit" guess' };
  return c;
}

/** rawPaths, lower case, for comparing. */
export const settingsPaths = (text) => rawPaths(text).map((p) => p.toLowerCase());

/** {text} or {reason}. Rejects empty, banned (dishonest or accusing) words and invented facts. */
export function checkText(v, words, source) {
  if (typeof v !== 'string' || !v.trim()) return { reason: 'empty or not text' };
  const bad = v.match(BANNED);
  if (bad) return { reason: `banned word "${bad[0]}"` };
  const hedge = v.match(HEDGED);
  if (hedge) return { reason: `hedged fact "${hedge[0]}"` };
  const inv = invents(v, source);
  if (inv) return { reason: `invented fact "${inv}"` };
  return { text: trimWords(v, words) };
}

// Block steps ("Tap Block ...", "... undo the block ...") always come word for word from the rule: the AI never
// rewrites them, so the "every app, not one app" and "undo" notes cannot be lost.
const BLOCK_STEP = /^Tap Block\b|undo the block/i;
export const splitFix = (fix = []) => ({ own: fix.filter((s) => !BLOCK_STEP.test(s)), block: fix.filter((s) => BLOCK_STEP.test(s)) });

const tidy = (t) => t.toLowerCase().replace(/\s*>\s*/g, ' > ').replace(/\s+/g, ' ');
/** steps + "Note: …" for every mustKeep item (Settings path, safety note) that the steps lack. */
export function addNotes(steps, mustKeep) {
  const text = tidy(steps.join('\n'));
  const lost = mustKeep.filter((k) => !text.includes(tidy(k)));
  return [...steps, ...lost.map((k) => `Note: ${k[0].toUpperCase()}${k.slice(1)}.`)];
}

/** {steps} or {reason}. AI fix steps add no Settings path that is not in the rule (lost ones become notes). */
export function checkFix(steps, finding) {
  if (!Array.isArray(steps) || !steps.length) return { reason: 'no steps' };
  if (steps.length > LIMITS.fixSteps) return { reason: `${steps.length} steps (max ${LIMITS.fixSteps})` };
  const source = JSON.stringify(finding);
  const out = [];
  for (const [i, st] of steps.entries()) {
    const c = checkText(st, LIMITS.step, source);
    if (c.reason) return { reason: `step ${i + 1}: ${c.reason}` };
    out.push(c.text);
  }
  const rulePaths = (finding.fix ?? []).flatMap(settingsPaths);
  // AI path = a rule path (maybe with words after it) or a shorter start of one.
  const known = (p) => rulePaths.some((r) => p === r || p.startsWith(`${r} `) || r.startsWith(`${p} > `));
  const extra = out.flatMap(settingsPaths).find((p) => !known(p));
  if (extra) return { reason: `path not in the rule "${extra}"` };
  return { steps: out };
}

// Rejected model text for the log, short.
const shown = (v) => JSON.stringify(v ?? null).slice(0, 300);

const base = (url) => url.replace(/\/+$/, '');

/** One Ollama /api/chat call with JSON output. Returns {json, why, ms}; json null on any failure. */
async function ask(kind, input, opts) {
  const t0 = Date.now();
  const doFetch = opts.fetch ?? fetch;
  const signal = AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS);
  const call = (think) =>
    doFetch(`${base(opts.url ?? OLLAMA_URL)}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: opts.model ?? MODEL,
        stream: false,
        format: 'json',
        ...(think === false ? { think: false } : {}),
        keep_alive: opts.keepAlive ?? KEEP_ALIVE,
        options: OPTIONS[kind],
        messages: [
          { role: 'system', content: SYSTEM[kind] },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
      signal,
    });
  try {
    // think:false stops thinking models (qwen3) spending the budget; retry once if the model rejects it.
    let res = await call(false);
    if (res.status === 400) res = await call(undefined);
    if (!res.ok) throw new Error(`ollama ${res.status}`);
    const j = await res.json();
    const content = String(j?.message?.content ?? '').replace(/^[\s\S]*<\/think>/, '');
    try {
      return { json: JSON.parse(content), why: 'ok', ms: Date.now() - t0 };
    } catch {
      return { json: null, why: j?.done_reason === 'length' ? `cut at num_predict ${OPTIONS[kind].num_predict}` : 'bad JSON', ms: Date.now() - t0 };
    }
  } catch (e) {
    return { json: null, why: e.name === 'TimeoutError' || signal.aborted ? 'timeout' : e.message, ms: Date.now() - t0 };
  }
}

// AI_SUMMARY=off: rule summary only (findings, why and fix still work as before).
export const AI_SUMMARY = process.env.AI_SUMMARY ?? 'on';
// How often the AI summary was accepted since start (logged on every try).
export const summaryStats = { tries: 0, accepted: 0 };

/** rules = {summary, findings}. Returns {summary, model, ai, llm:{ms,status}}. One try; rule summary when AI fails. */
export async function summarize(rules, opts = {}) {
  const model = opts.model ?? MODEL;
  const ruleOnly = (status, ms = 0) => ({ summary: rules.summary, model: RULES_ONLY, ai: false, llm: { ms, status } });
  if ((opts.aiSummary ?? AI_SUMMARY) === 'off') return ruleOnly('AI_SUMMARY off');
  if (!rules.findings.length) return ruleOnly('no findings');
  const input = { summary: rules.summary, findings: bySeverity(rules.findings).slice(0, TOP_N).map(({ severity, title }) => ({ severity, title })) };
  const r = await ask('summary', input, opts);
  const v = r.json?.summary;
  const c = r.json ? checkText(typeof v === 'string' ? firstSentence(v) : v, LIMITS.summary, JSON.stringify(rules)) : { reason: r.why };
  const s = c.text ?? null;
  const status = s ? 'ok' : r.json ? `rejected: ${c.reason}` : r.why;
  summaryStats.tries++;
  if (s) summaryStats.accepted++;
  console[s ? 'log' : 'error'](`LLM summary ${status} in ${r.ms} ms (${model})${s || !r.json ? '' : ` text ${shown(v)}`}` +
    ` [AI summary accepted ${summaryStats.accepted} of ${summaryStats.tries}]`);
  return s ? { summary: s, model, ai: true, llm: { ms: r.ms, status } } : ruleOnly(status, r.ms);
}

// Cache by finding id + kind; the stored copy is used only while the finding text is unchanged.
const cache = new Map();
export const clearCache = () => cache.clear();

/**
 * finding = a rule finding {id, title, detail, evidence, fix}. kind "why" | "fix".
 * Returns {id, kind, why|fix, ai, cached, model, llm:{ms,status}}. Rule text (detail / fix) when AI fails.
 */
export async function explain(finding, kind, opts = {}) {
  const model = opts.model ?? MODEL;
  const key = `${finding.id}:${kind}`;
  const fp = JSON.stringify([finding.title, finding.detail, finding.evidence, finding.fix, finding.about]);
  const hit = cache.get(key);
  if (hit && hit.fp === fp) return { ...hit.reply, cached: true, llm: { ms: 0, status: 'cached' } };
  const { title, detail } = finding;
  const evidence = (finding.evidence ?? []).slice(0, 5);
  const { own, block } = splitFix(finding.fix);
  const rule = kind === 'why' ? finding.detail : finding.fix ?? [];
  if (kind === 'fix' && !own.length) {
    return { id: finding.id, kind, fix: rule, ai: false, cached: false, model: RULES_ONLY, llm: { ms: 0, status: 'only block steps' } };
  }
  const about = finding.about?.length ? { about: finding.about } : {};
  const input = kind === 'why' ? { title, detail, evidence, ...about } : { title, detail, fix: own, mustInclude: [...new Set(own.flatMap(rawPaths))] };
  const r = await ask(kind, input, opts);
  // AI steps about blocking are dropped; the rule's block steps are added after the AI steps.
  const aiFix = Array.isArray(r.json?.fix) ? r.json.fix.filter((st) => !(typeof st === 'string' && /\bblock\b/i.test(st))) : r.json?.fix;
  const c = !r.json ? { reason: r.why }
    : kind === 'why' ? checkWhy(r.json.why, finding) : checkFix(aiFix, { ...finding, fix: own });
  // Rule block steps after the AI steps, then a note for every Settings path / safety note still missing.
  const out = c.text ?? (c.steps ? addNotes([...c.steps, ...block], mustKeepOf(finding.fix)) : null);
  const status = out ? 'ok' : r.json ? `rejected: ${c.reason}` : r.why;
  console[out ? 'log' : 'error'](`LLM ${kind} ${finding.id} ${status} in ${r.ms} ms (${model})` +
    (out || !r.json ? '' : ` text ${shown(r.json[kind])}`));
  const reply = { id: finding.id, kind, [kind]: out ?? rule, ai: Boolean(out), cached: false, model: out ? model : RULES_ONLY };
  if (out) cache.set(key, { fp, reply });
  return { ...reply, llm: { ms: r.ms, status } };
}

/** Rule text for /explain when the LLM is off. */
export const ruleExplain = (finding, kind) => ({
  id: finding.id, kind, [kind]: kind === 'why' ? finding.detail : finding.fix ?? [], ai: false, cached: false, model: RULES_ONLY,
});

/** Loads the model at server start (empty messages = load only) and keeps it loaded. Never throws. */
export async function warmup(opts = {}) {
  const url = opts.url ?? OLLAMA_URL;
  const model = opts.model ?? MODEL;
  const t0 = Date.now();
  try {
    const res = await (opts.fetch ?? fetch)(`${base(url)}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [], keep_alive: opts.keepAlive ?? KEEP_ALIVE }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? WARMUP_MS),
    });
    if (!res.ok) throw new Error(`ollama ${res.status}`);
    console.log(`LLM warm in ${Date.now() - t0} ms (${model})`);
    return true;
  } catch (e) {
    console.error(`LLM warmup failed (${model}):`, e.name === 'TimeoutError' ? 'timeout' : e.message);
    return false;
  }
}

const count = (xs, key) => {
  const m = new Map();
  for (const x of xs) {
    const k = key(x);
    const e = m.get(k) ?? { n: 0, x };
    m.set(k, { n: e.n + 1, x: e.x });
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
};

// /ask times: the phone sends each lookup/access "hour" (its local HH:MM); else the Jetson's clock. Finding titles lose
// their times (Jetson clock) so the only times are the phone's. Answers may use only times that are in the facts.
const noTimes = (t) => String(t).replace(/\s*between 00:00 and 06:00/g, ' at night')
  .replace(/\s*at \d{1,2}:\d{2}( and \d+ more times?)?/g, '').replace(/\d{4}-\d{2}-\d{2}\s*/g, '');
const HHMM = /\b\d{1,2}:\d{2}\b/g;
const DATE = /\b\d{4}-\d{2}-\d{2}\b/;
const isHour = (h) => typeof h === 'string' && /^\d{2}:\d{2}$/.test(h);
const hourOf = (x, clockOf) => {
  if (isHour(x.hour)) return x.hour;
  const ms = toMs(x.timestamp);
  return ms === null ? null : clockOf(ms).slice(-5);
};
export const atNight = (h) => h !== null && h < '06:00';
const firstHours = (xs, n = 3) => [...new Set(xs.map((x) => x.hour).filter(Boolean))].sort().slice(0, n);

/** Small facts object from a /ask snapshot (+ optional rule findings): only what the answer may use. */
export function askFacts(snap, { trackers = {}, findings = [], clockOf = localClock } = {}) {
  const blockedSet = new Set((snap.blocked ?? []).map(norm));
  const companyOf = new Map();
  const ls = (snap.lookups ?? []).map((l) => {
    const domain = norm(l.domain);
    const hit = l.company ? null : matchSuffix(domain, trackers);
    const company = l.company ?? hit?.value.company ?? null;
    if (company) companyOf.set(domain, company);
    return { domain, company, category: l.category ?? hit?.value.category ?? null,
      blocked: l.status === 'blocked' || blockedSet.has(domain), hour: hourOf(l, clockOf) };
  });
  const tr = ls.filter((l) => l.company);
  const acc = (snap.access ?? []).map((a) => ({ app: appLabel(a.app), permission: a.permission, hour: hourOf(a, clockOf) }));
  const domainsOf = (xs, n) => count(xs, (l) => l.domain).slice(0, n).map(({ n: k, x }) => ({
    domain: x.domain, company: x.company, lookups: k, blocked: x.blocked, times: firstHours(xs.filter((l) => l.domain === x.domain)) }));
  const companiesOf = (xs) => count(xs.filter((l) => l.company), (l) => l.company).map(({ n, x }) => ({ company: x.company, category: x.category, lookups: n }));
  const nightLs = ls.filter((l) => atNight(l.hour));
  const nightAcc = acc.filter((a) => atNight(a.hour));
  const hasHours = ls.some((l) => l.hour) || acc.some((a) => a.hour);
  return {
    device: snap.device ?? null,
    period: ASK_PERIOD,
    lookups: ls.length,
    trackerLookups: tr.length,
    companies: companiesOf(ls),
    domains: domainsOf(ls, LIMITS_ASK.domains),
    night: hasHours ? {
      hours: '00:00 to 06:00', lookups: nightLs.length, trackerLookups: nightLs.filter((l) => l.company).length,
      companies: companiesOf(nightLs).slice(0, 5),
      access: nightAcc.slice(0, 10).map(({ app, permission, hour }) => ({ app, permission, time: hour })),
      // Timeline the small model can read in order: "03:30 Flashlight used the microphone".
      events: [...nightLs.map((l) => `${l.hour} lookup ${l.domain}${l.company ? ` (${l.company})` : ''}`),
        ...nightAcc.map((a) => `${a.hour} ${a.app} used ${a.permission}`)].sort().slice(0, LIMITS_ASK.nightEvents),
    } : null,
    apps: (snap.apps ?? []).map((a) => {
      const companies = [...new Set((a.domains ?? []).map((d) => companyOf.get(norm(d)) ?? matchSuffix(d, trackers)?.value.company).filter(Boolean))];
      return { app: appLabel(a.app), hits: a.hits ?? null, trackerCompanies: companies.length, companies, domains: (a.domains ?? []).slice(0, 10) };
    }).sort((x, y) => y.trackerCompanies - x.trackerCompanies),
    access: count(acc, (a) => `${a.app}|${a.permission}`).slice(0, LIMITS_ASK.access).map(({ n, x }) => ({
      app: x.app, permission: x.permission, count: n, times: firstHours(acc.filter((a) => a.app === x.app && a.permission === x.permission), 5) })),
    blocked: [...blockedSet],
    findings: bySeverity(findings).slice(0, TOP_N).map(({ severity, title, action }) => ({
      severity, title: noTimes(title), ...(action?.type === 'block' && action.domains?.length ? { block: action.domains.slice(0, 3) } : {}) })),
  };
}

/** Only the facts the question is about, so a small model does not mix them up (night / block / everything). */
export function focusFacts(question, facts) {
  const q = String(question).toLowerCase();
  const base = { device: facts.device, period: facts.period };
  if (/\bnight\b|\bsleep|\bmidnight|\bearly morning|\b0?[0-5]\s?(am|:\d\d)/.test(q)) {
    const n = facts.night;
    return { ...base, night: n ? { ...n, seen: n.lookups > 0 || n.access.length > 0 } : null };
  }
  if (/\bblock/.test(q)) {
    const seen = new Set();
    // Plain lines, most severe first: "upload.x.invalid: 1 domain on the "example" list (high)".
    const suggestions = facts.findings.filter((f) => f.block).flatMap((f) => f.block.map((domain) => ({ domain, line: `${domain}: ${f.title} (${f.severity})` })))
      .filter((d) => !seen.has(d.domain) && seen.add(d.domain)).slice(0, 5).map((d) => d.line);
    const trackers = facts.domains.filter((d) => d.company && !d.blocked).slice(0, 5).map((d) => `${d.domain}: ${d.company}, ${d.lookups} lookups`);
    return { ...base, suggestions, trackers, blocked: facts.blocked };
  }
  return facts;
}

/** "Block first: a.com (reason). Then: b.com (reason)." from focusFacts block facts; never an already blocked domain. */
export function blockAnswer({ suggestions, trackers }) {
  const lines = suggestions.length ? suggestions : trackers;
  if (!lines.length) return 'Nothing to block in this data: no tracker or listed domain that is not blocked yet.';
  const item = (l) => l.replace(/^([^:]+): (.*?)(?: \((high|medium|low)\))?$/, '$1 ($2)');
  const [first, ...rest] = lines.slice(0, 3).map(item);
  return `Block ${first} first.` + (rest.length ? ` Then: ${rest.join('; ')}.` : '') + ' Blocking works for every app on This phone.';
}

/** camelCase keys of the facts ("trackerLookups"): an answer that names one is echoing JSON. */
const factKeys = (o, out = new Set()) => {
  if (Array.isArray(o)) o.forEach((x) => factKeys(x, out));
  else if (o && typeof o === 'object') for (const [k, x] of Object.entries(o)) { if (/[a-z][A-Z]/.test(k)) out.add(k); factKeys(x, out); }
  return [...out];
};

/** Every HH:MM in the answer must be a time in the facts; no dates; "night" only when the facts have hours. */
export function checkAnswer(v, facts) {
  const src = JSON.stringify(facts);
  if (typeof v !== 'string') return checkText(v, LIMITS_ASK.words, src);
  if (DATE.test(v)) return { reason: 'date' };
  const known = new Set(src.match(HHMM) ?? []);
  const bad = (v.match(HHMM) ?? []).find((t) => !known.has(t));
  if (bad) return { reason: `time not in the facts "${bad}"` };
  if (/\bnight\b/i.test(v) && !facts.night) return { reason: 'says night, facts have no times' };
  const field = factKeys(facts).find((k) => new RegExp(`\\b${k}\\b`, 'i').test(v));
  if (field) return { reason: `field name "${field}"` };
  // Domains that are in the facts are not checked for banned words ("upload.spy-upload.invalid" is a name, not a claim).
  const masked = v.replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi, (d) => (src.toLowerCase().includes(d.toLowerCase()) ? 'site' : d));
  const c = checkText(masked, LIMITS_ASK.words, src);
  return c.text ? { text: trimWords(v, LIMITS_ASK.words) } : c;
}

/** {question, facts} -> {answer, ai, model, llm:{ms,status}}. Rejected text -> ASK_NOT_IN_DATA; failure -> ASK_BUSY. */
export async function answer(question, facts, opts = {}) {
  const model = opts.model ?? MODEL;
  facts = focusFacts(question, facts);
  const rule = (text, status) => ({ answer: text, ai: false, model: RULES_ONLY, llm: { ms: 0, status } });
  // Night question with nothing at night: a fixed, true answer (the small model often returns nothing here).
  if (facts.night && facts.night.seen === false) return rule(ASK_NIGHT_NONE, 'nothing at night');
  // Block advice must be exact (the small model skipped the top one and suggested unblocking): rules answer it.
  if (facts.suggestions) return rule(blockAnswer(facts), 'block answer from rules');
  const r = await ask('answer', { question, facts }, { timeoutMs: LIMITS_ASK.timeoutMs, ...opts });
  if (!r.json) {
    console.error(`LLM answer ${r.why} in ${r.ms} ms (${model})`);
    return { answer: ASK_BUSY, ai: false, model: RULES_ONLY, llm: { ms: r.ms, status: r.why } };
  }
  const v = r.json.answer;
  const c = checkAnswer(v, facts);
  const status = c.text ? 'ok' : `rejected: ${c.reason}`;
  console[c.text ? 'log' : 'error'](`LLM answer ${status} in ${r.ms} ms (${model})${c.text ? '' : ` text ${shown(v)}`}`);
  return { answer: c.text ?? ASK_NOT_IN_DATA, ai: Boolean(c.text), model: c.text ? model : RULES_ONLY, llm: { ms: r.ms, status } };
}
