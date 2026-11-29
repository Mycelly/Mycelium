// Brain LLM step (B3): a local Ollama model only shortens summary/titles/details/fix steps in plain words and
// orders findings. It never adds or removes findings and never changes evidence or actions. Only the top 5
// (by severity) go to the model; the rest come back unchanged with `more: true`. Down, slow (>20 s), cut off
// or bad JSON -> rule texts unchanged. Node 20+, no deps.
export const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
export const MODEL = process.env.MODEL ?? 'qwen2.5:3b';
export const TIMEOUT_MS = 20_000;
export const KEEP_ALIVE = process.env.KEEP_ALIVE ?? '30m';
const WARMUP_MS = 120_000;
export const RULES_ONLY = 'none (rules only)';
export const TOP_N = 5;
export const OPTIONS = { temperature: 0.2, num_predict: 300 };
// Word limits for LLM text (enforced by trimming); char caps reject one-word garbage.
export const LIMITS = { summary: 30, title: 8, detail: 20, fixSteps: 3 };
const CHARS = { summary: 300, title: 100, detail: 200, step: 300 };

const SEV = { high: 0, medium: 1, low: 2 };
// Honest wording: never claim the phone is clean or safe. The LLM only runs when there are findings,
// so "no known signs" / "nothing found" from it is always wrong.
const BANNED = /\b(clean|safe|no threats?|nothing (to worry|wrong|found)|no (known )?(signs|issues|problems))\b/i;

const SYSTEM = [
  'You shorten privacy findings for a phone owner into plain, short words. No filler, no greetings.',
  'Input: JSON {summary, findings:[{id,severity,title,detail,fix:[steps]}]}.',
  'Output ONLY compact JSON on one line: {"summary":string,"findings":[{"id":string,"title":string,"detail":string,"fix":[string]}]}.',
  `Limits: summary at most ${LIMITS.summary} words, title at most ${LIMITS.title} words,`,
  `detail at most ${LIMITS.detail} words, fix at most ${LIMITS.fixSteps} short steps.`,
  'Shorten the input, do not copy it. Keep every id exactly once, most important first.',
  'Do not add findings, facts, numbers, apps or domains. Keep settings paths in fix steps exact.',
  'There are findings: never say the phone is clean, safe or that nothing was found.',
].join(' ');

/** Cuts to max words; marks a cut with "…". */
export function trimWords(text, max) {
  const words = text.trim().split(/\s+/);
  if (words.length <= max) return words.join(' ');
  return words.slice(0, max).join(' ').replace(/[\s,;:.–-]+$/, '') + '…';
}

const fits = (v) => typeof v === 'string' && v.trim().length > 0 && !BANNED.test(v);
const text = (v, words, chars) => {
  if (!fits(v)) return null;
  const t = trimWords(v, words);
  return t.length <= chars ? t : null;
};
const steps = (v) => {
  if (!Array.isArray(v) || !v.length) return null;
  const out = v.slice(0, LIMITS.fixSteps).map((s) => (fits(s) && s.trim().length <= CHARS.step ? s.trim() : null));
  return out.every(Boolean) ? out : null;
};

export const bySeverity = (findings) =>
  findings.map((f, i) => [f, i]).sort((a, b) => SEV[a[0].severity] - SEV[b[0].severity] || a[1] - b[1]).map((x) => x[0]);

/**
 * Merges LLM text into the top TOP_N rule findings by id (rest unchanged, after them). Only known ids, only
 * text fields; bad text keeps the rule text. Returns null when the LLM JSON has the wrong shape.
 */
export function merge(rules, out) {
  if (!out || typeof out !== 'object' || !Array.isArray(out.findings)) return null;
  const sorted = bySeverity(rules.findings);
  const top = sorted.slice(0, TOP_N);
  const rest = sorted.slice(TOP_N);
  const ids = new Set(top.map((f) => f.id));
  const rank = new Map();
  const got = new Map();
  for (const f of out.findings) {
    if (!f || typeof f.id !== 'string' || !ids.has(f.id) || rank.has(f.id)) continue;
    rank.set(f.id, rank.size);
    got.set(f.id, f);
  }
  const merged = top.map((f, i) => {
    const t = got.get(f.id) ?? {};
    return {
      ...f,
      title: text(t.title, LIMITS.title, CHARS.title) ?? f.title,
      detail: text(t.detail, LIMITS.detail, CHARS.detail) ?? f.detail,
      fix: steps(t.fix) ?? f.fix,
      _r: rank.get(f.id) ?? top.length + i,
    };
  });
  // LLM order only within a severity: a low finding never jumps above a high one.
  merged.sort((a, b) => SEV[a.severity] - SEV[b.severity] || a._r - b._r);
  for (const f of merged) delete f._r;
  const summary = text(out.summary, LIMITS.summary, CHARS.summary) ?? rules.summary;
  return { summary, findings: [...merged, ...rest] };
}

/**
 * rules = {summary, findings}. Returns {summary, findings, more, model}; model = RULES_ONLY on any failure.
 * opts: url, model, timeoutMs, keepAlive, fetch (for tests).
 */
export async function rewrite(rules, opts = {}) {
  const url = opts.url ?? OLLAMA_URL;
  const model = opts.model ?? MODEL;
  const doFetch = opts.fetch ?? fetch;
  const more = rules.findings.length > TOP_N;
  const fallback = { summary: rules.summary, findings: rules.findings, more, model: RULES_ONLY };
  if (!rules.findings.length) return fallback;
  const input = {
    summary: rules.summary,
    findings: bySeverity(rules.findings)
      .slice(0, TOP_N)
      .map(({ id, severity, title, detail, fix }) => ({ id, severity, title, detail, fix })),
  };
  const t0 = Date.now();
  const signal = AbortSignal.timeout(opts.timeoutMs ?? TIMEOUT_MS);
  const chat = (think) =>
    doFetch(`${base(url)}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        format: 'json',
        ...(think === false ? { think: false } : {}),
        keep_alive: opts.keepAlive ?? KEEP_ALIVE,
        options: OPTIONS,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
      signal,
    });
  try {
    // think:false stops thinking models (qwen3) from spending the time budget thinking. If a model
    // rejects the field (not documented), retry once without it inside the same time budget.
    let res = await chat(false);
    if (res.status === 400) res = await chat(undefined);
    if (!res.ok) throw new Error(`ollama ${res.status}`);
    const j = await res.json();
    if (j?.done_reason === 'length') throw new Error(`answer cut at num_predict ${OPTIONS.num_predict}`);
    const content = String(j?.message?.content ?? '').replace(/^[\s\S]*<\/think>/, '');
    const merged = merge(rules, JSON.parse(content));
    if (!merged) throw new Error('bad LLM JSON shape');
    console.log(`LLM ok in ${Date.now() - t0} ms (${model})`);
    return { ...merged, more, model };
  } catch (e) {
    console.error(`LLM skipped after ${Date.now() - t0} ms:`, e.name === 'TimeoutError' ? 'timeout' : e.message);
    return fallback;
  }
}

const base = (url) => url.replace(/\/+$/, '');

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
