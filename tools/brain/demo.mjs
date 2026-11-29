// Demo with timing: POST /analyze (rules + AI summary), then POST /explain for the top finding (kind why or fix),
// twice (second one from cache).
//   node tools/brain/demo.mjs [brainUrl=http://127.0.0.1:8787] [snapshot=fixtures/snapshot-night.json] [why|fix]
// A1: POST /ask with timing per question (3 default questions):
//   node tools/brain/demo.mjs <brainUrl> <snapshot> ask ["question" ...]
import fs from 'node:fs';

const url = (process.argv[2] ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
const file = process.argv[3] ?? new URL('./fixtures/snapshot-night.json', import.meta.url);
const kind = process.argv[4] ?? 'why';

async function call(path, body) {
  const t0 = performance.now();
  const r = await fetch(`${url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} ${r.status} ${j.error ?? ''}`);
  return { j, ms: Math.round(performance.now() - t0) };
}

const llm = (j) => (j.llm ? `, LLM ${j.llm.status} in ${j.llm.ms} ms` : '');

async function askDemo() {
  const snapshot = JSON.parse(fs.readFileSync(file, 'utf8'));
  const qs = process.argv.slice(5).length ? process.argv.slice(5)
    : ['Which company got the most tracker lookups?', 'Did any app use the microphone at night?', 'What is my bank balance?'];
  const times = [];
  for (const q of qs) {
    const a = await call('/ask', JSON.stringify({ question: q, snapshot }));
    times.push(a.ms);
    console.log(`== ${q}\n  ${a.j.answer}\n  (${a.ms} ms, ai ${a.j.ai}${llm(a.j)})`);
  }
  console.log(`\n== timing: ${times.map((t) => `${t} ms`).join(', ')}`);
}

try {
  if (kind === 'ask') {
    await askDemo();
  } else {
  const a = await call('/analyze', fs.readFileSync(file, 'utf8'));
  console.log(`== /analyze: ${a.ms} ms, ai ${a.j.ai}, model ${a.j.model}${llm(a.j)}`);
  console.log(`summary: ${a.j.summary}`);
  for (const f of a.j.findings) console.log(`  [${f.severity}] ${f.id}: ${f.title}`);
  const f = a.j.findings[0];
  if (!f) throw new Error('no findings to explain');
  const body = JSON.stringify({ finding: f, kind });
  const e = await call('/explain', body);
  console.log(`\n== /explain ${kind} ${f.id}: ${e.ms} ms, ai ${e.j.ai}, cached ${e.j.cached}${llm(e.j)}`);
  console.log([e.j[kind]].flat().map((s) => `  ${s}`).join('\n'));
  const c = await call('/explain', body);
  console.log(`\n== /explain again: ${c.ms} ms, cached ${c.j.cached}`);
  console.log(`\n== timing: analyze ${a.ms} ms, explain ${e.ms} ms, cached explain ${c.ms} ms`);
  }
} catch (err) {
  console.error(`brain error at ${url}: ${err.message}`);
  process.exitCode = 1;
}
