// Brain LLM step (B3): a local Ollama model only rewrites summary/titles/details in plain words and orders
// findings. It never adds, removes or changes evidence, fixes or actions. Down, slow (>20 s) or bad JSON ->
// rule texts unchanged. Node 20+, no deps.
export const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
export const MODEL = process.env.MODEL ?? 'qwen2.5:3b';
export const TIMEOUT_MS = 20_000;
export const KEEP_ALIVE = process.env.KEEP_ALIVE ?? '30m';
const WARMUP_MS = 120_000;
export const RULES_ONLY = 'none (rules only)';

const SEV = { high: 0, medium: 1, low: 2 };
const MAX_SUMMARY = 600;
const MAX_TITLE = 120;
const MAX_DETAIL = 600;
// Honest wording: never claim the phone is clean or safe. The LLM only runs when there are findings,
// so "no known signs" / "nothing found" from it is always wrong.
const BANNED = /\b(clean|safe|no threats?|nothing (to worry|wrong|found)|no (known )?(signs|issues|problems))\b/i;

const SYSTEM = [
  'You rewrite privacy findings for a phone owner in short plain words.',
  'Input: JSON {summary, findings:[{id,severity,title,detail}]}.',
  'Output ONLY JSON {"summary":string,"findings":[{"id":string,"title":string,"detail":string}]}.',
  'Keep every id exactly once, most important first. Do not add findings, facts, numbers, apps or domains.',
  'There are findings: never say the phone is clean, safe or that nothing was found.',
].join(' ');

const okText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !BANNED.test(v);

/** Merges LLM text into the rule findings by id. Only known ids, only text fields; bad text is ignored. */
export function merge(rules, out) {
  if (!out || typeof out !== 'object' || !Array.isArray(out.findings)) return null;
  const byId = new Map(rules.findings.map((f) => [f.id, f]));
  const rank = new Map();
  const text = new Map();
  for (const f of out.findings) {
    if (!f || typeof f.id !== 'string' || !byId.has(f.id) || rank.has(f.id)) continue;
    rank.set(f.id, rank.size);
    text.set(f.id, f);
  }
  const findings = rules.findings.map((f, i) => {
    const t = text.get(f.id) ?? {};
    return {
      ...f,
      title: okText(t.title, MAX_TITLE) ? t.title.trim() : f.title,
      detail: okText(t.detail, MAX_DETAIL) ? t.detail.trim() : f.detail,
      _r: rank.get(f.id) ?? rules.findings.length + i,
    };
  });
  // LLM order only within a severity: a low finding never jumps above a high one.
  findings.sort((a, b) => SEV[a.severity] - SEV[b.severity] || a._r - b._r);
  for (const f of findings) delete f._r;
  const summary = okText(out.summary, MAX_SUMMARY) ? out.summary.trim() : rules.summary;
  return { summary, findings };
}

/**
 * rules = {summary, findings}. Returns {summary, findings, model}; model = RULES_ONLY on any failure.
 * opts: url, model, timeoutMs, fetch (for tests).
 */
export async function rewrite(rules, opts = {}) {
  const url = opts.url ?? OLLAMA_URL;
  const model = opts.model ?? MODEL;
  const doFetch = opts.fetch ?? fetch;
  const fallback = { summary: rules.summary, findings: rules.findings, model: RULES_ONLY };
  if (!rules.findings.length) return fallback;
  const input = {
    summary: rules.summary,
    findings: rules.findings.map(({ id, severity, title, detail }) => ({ id, severity, title, detail })),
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
        options: { temperature: 0 },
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
    const content = String(j?.message?.content ?? '').replace(/^[\s\S]*<\/think>/, '');
    const merged = merge(rules, JSON.parse(content));
    if (!merged) throw new Error('bad LLM JSON shape');
    console.log(`LLM ok in ${Date.now() - t0} ms (${model})`);
    return { ...merged, model };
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
