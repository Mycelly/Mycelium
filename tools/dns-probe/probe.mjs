// NextDNS logs probe. Usage (from repo root):
//   node tools/dns-probe/probe.mjs [--since -1h] [--pages 5] [--save] [--watch]
// Reads NEXTDNS_PROFILE_ID and NEXTDNS_API_KEY from .env. Never prints the key.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTrackers, match, TRACKER_CATEGORIES } from './trackers.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OUT = join(HERE, 'out');
const API = 'https://api.nextdns.io';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : dflt; };

const envPath = join(ROOT, '.env');
if (existsSync(envPath)) process.loadEnvFile(envPath);
const PROFILE = process.env.NEXTDNS_PROFILE_ID;
const KEY = process.env.NEXTDNS_API_KEY;

const redact = (s) => (KEY ? String(s).split(KEY).join('[redacted]') : String(s));
const log = (...a) => console.log(...a.map(redact));
const fail = (msg) => { console.error(redact(msg)); process.exit(1); };

if (!PROFILE || !KEY) fail('Missing NEXTDNS_PROFILE_ID or NEXTDNS_API_KEY in .env');

const trackers = loadTrackers(join(ROOT, 'engine/src/main/assets/trackers.json'));

async function getPage(params) {
  const url = `${API}/profiles/${encodeURIComponent(PROFILE)}/logs?${new URLSearchParams(params)}`;
  let res;
  try {
    res = await fetch(url, { headers: { 'X-Api-Key': KEY } });
  } catch (e) {
    fail(`Network error: ${e.message}`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) {
    const detail = (body.errors ?? []).map((e) => `${e.code}${e.source?.parameter ? ` (${e.source.parameter})` : ''}: ${e.detail ?? ''}`).join('; ');
    fail(`NextDNS HTTP ${res.status}${detail ? ` — ${detail}` : ''}`);
  }
  return body;
}

async function getLogs(base, maxPages) {
  const all = [];
  let cursor;
  for (let p = 0; p < maxPages; p++) {
    const body = await getPage(cursor ? { ...base, cursor } : base);
    all.push(...(body.data ?? []));
    cursor = body.meta?.pagination?.cursor;
    if (!cursor) return { entries: all, complete: true };
  }
  return { entries: all, complete: false };
}

function count(list, keyFn) {
  const m = new Map();
  for (const x of list) { const k = keyFn(x); m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function report(label, { entries, complete }) {
  const hits = entries.map((e) => ({ e, m: match(trackers, e.domain) })).filter((x) => x.m && TRACKER_CATEGORIES.has(x.m.category));
  log(`\n== ${label}: ${entries.length} lookups${complete ? '' : ' (page cap hit, more exist)'}, ${hits.length} tracker lookups`);
  log('  devices:', count(entries, (e) => e.device?.name ?? e.device?.id ?? e.client ?? 'unidentified').map(([k, n]) => `${k}=${n}`).join(', ') || '-');
  log('  protocol:', count(entries, (e) => e.protocol ?? '?').map(([k, n]) => `${k}=${n}`).join(', ') || '-');
  log('  status:', count(entries, (e) => e.status ?? '?').map(([k, n]) => `${k}=${n}`).join(', ') || '-');
  if (entries.some((e) => e.type)) log('  query type:', count(entries, (e) => e.type).map(([k, n]) => `${k}=${n}`).join(', '));
  log('  top companies:');
  for (const [k, n] of count(hits, (x) => `${x.m.company} (${x.m.category})`).slice(0, 15)) log(`    ${String(n).padStart(5)}  ${k}`);
  const nextdnsOnly = entries.filter((e) => e.tracker && !match(trackers, e.domain)).length;
  // NextDNS "tracker" is a company/service label (incl. CDNs, Apple), not a tracker flag.
  log(`  has NextDNS company label, no match in our list: ${nextdnsOnly}`);
  return hits.length;
}

function save(name, data) {
  const file = join(OUT, name);
  const rel = relative(ROOT, file);
  try {
    execFileSync('git', ['check-ignore', '-q', rel], { cwd: ROOT, stdio: 'ignore' });
  } catch {
    fail(`Refusing to save: ${rel} is not git-ignored`);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 1));
  log(`  saved ${rel}`);
}

async function snapshot() {
  const since = opt('--since', '-1h');
  const pages = Number(opt('--pages', '5'));
  const base = { from: since, limit: '1000' };
  const def = await getLogs(base, pages);
  const raw = await getLogs({ ...base, raw: '1' }, pages);
  report(`default since ${since}`, def);
  report(`raw=1 since ${since}`, raw);
  const defDomains = new Set(def.entries.map((e) => e.domain));
  const extra = raw.entries.filter((e) => !defDomains.has(e.domain));
  log(`\n== raw=1 adds ${raw.entries.length - def.entries.length} lookups, ${new Set(extra.map((e) => e.domain)).size} domains not in default`);
  if (flag('--save')) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    save(`default-${stamp}.json`, def.entries);
    save(`raw-${stamp}.json`, raw.entries);
  }
}

async function watch() {
  log('Watching (every 10 s, Ctrl+C to stop). Open apps on the phone now.');
  let from = new Date().toISOString();
  const seen = new Set();
  for (;;) {
    const { data = [] } = await getPage({ from, sort: 'asc', limit: '1000' });
    for (const e of data) {
      const id = `${e.timestamp}|${e.domain}`;
      if (seen.has(id)) continue;
      seen.add(id);
      from = e.timestamp;
      const m = match(trackers, e.domain);
      const dev = e.device?.name ?? e.client ?? '?';
      log(`${e.timestamp.slice(11, 19)}  ${m ? `TRACKER ${m.company}/${m.category}` : '-'.padEnd(8)}  ${e.domain}  [${dev}, ${e.protocol ?? '?'}]`);
    }
    await new Promise((r) => setTimeout(r, 10_000));
  }
}

(flag('--watch') ? watch() : snapshot()).catch((e) => fail(`Error: ${e?.message ?? e}`));
