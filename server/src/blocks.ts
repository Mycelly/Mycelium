// Block list per id. The DNS path must never fail or wait long because of it: any doubt -> last good list, else
// answer normally.
import type { D1 } from './logs.ts';

export const BLOCK_MAX = 500;
/** How long an isolate uses its copy of a block list before reading it again. */
export const CACHE_MS = 5_000;
/** After a failed read, use the last good list and read again after this long. A read running longer is replaced. */
const RETRY_MS = 10_000;
/** Longest a DNS answer waits for a fresh block list (the upstream fetch runs at the same time). */
export const WAIT_MS = 250;
/** Same, for a tracker name when this isolate has no list yet: a slow read must not let a blocked tracker through. */
export const TRACKER_WAIT_MS = 1_500;
const CACHE_IDS = 2000;

const LABEL = '[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?';
const DOMAIN_RE = new RegExp(`^(?=.{1,253}$)${LABEL}(?:\\.${LABEL})+$`);

/** Lowercase, no trailing dot, at least two labels. null if not a domain we accept. */
export function cleanDomain(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const d = v.trim().toLowerCase().replace(/\.$/, '');
  return DOMAIN_RE.test(d) ? d : null;
}

/** `name` is `domain` or one of its subdomains. */
export const covers = (domain: string, name: string) => name === domain || name.endsWith(`.${domain}`);

export function matches(list: ReadonlySet<string>, name: string): boolean {
  if (list.size === 0) return false;
  for (let s = name; s; ) {
    if (list.has(s)) return true;
    const i = s.indexOf('.');
    s = i >= 0 ? s.slice(i + 1) : '';
  }
  return false;
}

// Per-isolate cache. Isolates come and go, so a miss just means one D1 read.
// `list`: last good copy (null: none yet). `until`: no new read before this time.
const cache = new Map<string, { list: ReadonlySet<string> | null; until: number }>();
type Loading = { p: Promise<ReadonlySet<string> | null>; start: number };
const loading = new Map<string, Loading>();

function remember(id: string, list: ReadonlySet<string> | null, until: number) {
  if (!cache.has(id) && cache.size >= CACHE_IDS) cache.clear();
  cache.set(id, { list, until });
}

/** Starts one read. Its result counts only if no newer read or change replaced it meanwhile (then it gives null). */
function load(db: D1, id: string, now: number): Loading {
  const l: Loading = { start: now, p: Promise.resolve(null) };
  l.p = Promise.resolve()
    .then(() => db.prepare('SELECT domain FROM blocks WHERE id = ?1').bind(id).all<{ domain: string }>())
    .then(
      (r) => new Set(r.results.map((x) => x.domain)) as ReadonlySet<string>,
      () => null,
    )
    .then((list) => {
      if (loading.get(id) !== l) return null;
      loading.delete(id);
      if (list) remember(id, list, Date.now() + CACHE_MS);
      else remember(id, cache.get(id)?.list ?? null, Date.now() + RETRY_MS);
      return list;
    });
  loading.set(id, l);
  return l;
}

/**
 * Never throws. Waits at most WAIT_MS, or TRACKER_WAIT_MS for a tracker name with no list cached yet.
 * Read failed or too slow: the last good list, else false.
 */
export async function isBlocked(
  db: D1,
  id: string,
  name: string,
  waitUntil: (p: Promise<unknown>) => void,
  tracker = false,
): Promise<boolean> {
  const now = Date.now();
  const hit = cache.get(id);
  if (hit && now < hit.until) return hit.list ? matches(hit.list, name) : false;
  let l = loading.get(id);
  if (!l || now - l.start > RETRY_MS) {
    l = load(db, id, now);
    waitUntil(l.p);
  }
  const wait = tracker && !cache.get(id)?.list ? TRACKER_WAIT_MS : WAIT_MS;
  const left = wait - (now - l.start);
  let fresh: ReadonlySet<string> | null = null;
  if (left > 0) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    fresh = await Promise.race([l.p, new Promise<null>((r) => (timer = setTimeout(() => r(null), left)))]);
    clearTimeout(timer);
  }
  const list = fresh ?? cache.get(id)?.list ?? null;
  return list ? matches(list, name) : false;
}

/**
 * A change made through this isolate: applies here at once (also to the fallback copy), a read in flight is
 * ignored, and the next lookup reads the list again. Other isolates see it after their next read (CACHE_MS).
 */
function changed(id: string, domain: string, blocked: boolean) {
  loading.delete(id);
  const list = cache.get(id)?.list;
  if (!list) return void cache.delete(id);
  const next = new Set(list);
  if (blocked) next.add(domain);
  else next.delete(domain);
  cache.set(id, { list: next, until: 0 });
}

export async function listBlocks(db: D1, id: string): Promise<string[]> {
  return (await db.prepare('SELECT domain FROM blocks WHERE id = ?1 ORDER BY domain').bind(id).all<{ domain: string }>()).results.map((r) => r.domain);
}

/** 'full' when the list already has BLOCK_MAX domains. */
export async function addBlock(db: D1, id: string, domain: string): Promise<'ok' | 'full'> {
  const [{ n }] = (await db.prepare('SELECT count(*) AS n FROM blocks WHERE id = ?1').bind(id).all<{ n: number }>()).results;
  if (n >= BLOCK_MAX) return 'full';
  await db.prepare('INSERT OR IGNORE INTO blocks (id, domain) VALUES (?1, ?2)').bind(id, domain).run();
  changed(id, domain, true);
  return 'ok';
}

export async function removeBlock(db: D1, id: string, domain: string): Promise<void> {
  await db.prepare('DELETE FROM blocks WHERE id = ?1 AND domain = ?2').bind(id, domain).run();
  changed(id, domain, false);
}
