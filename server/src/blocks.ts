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

export function matches(list: ReadonlySet<string>, name: string, prefix = ''): boolean {
  if (list.size === 0) return false;
  for (let s = name; s; ) {
    if (list.has(prefix + s)) return true;
    const i = s.indexOf('.');
    s = i >= 0 ? s.slice(i + 1) : '';
  }
  return false;
}

// Shield: reserved rows in the same table, so the lookup path reads nothing extra. They start with "~", which no
// domain can, so the old /blocks calls (and the published app) can never add, list, count or remove them.
export const SHIELD = '~shield';
export const ALLOW = '~allow:';
export const ALLOW_MAX = 500;
const RESERVED = "domain LIKE '~%'";

/** The user's own list blocks it; or Shield is on, it is a tracker and no Allow exception covers it. */
export function decide(list: ReadonlySet<string>, name: string, tracker: boolean): boolean {
  if (matches(list, name)) return true;
  return tracker && list.has(SHIELD) && !matches(list, name, ALLOW);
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
  if (hit && now < hit.until) return hit.list ? decide(hit.list, name, tracker) : false;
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
  return list ? decide(list, name, tracker) : false;
}

/**
 * A change made through this isolate: applies here at once (also to the fallback copy), a read in flight is
 * ignored, and the next lookup reads the list again. Other isolates see it after their next read (CACHE_MS).
 */
function changed(id: string, edit: (list: Set<string>) => void) {
  loading.delete(id);
  const list = cache.get(id)?.list;
  if (!list) return void cache.delete(id);
  const next = new Set(list);
  edit(next);
  cache.set(id, { list: next, until: 0 });
}
const put = (key: string, on: boolean) => (l: Set<string>) => void (on ? l.add(key) : l.delete(key));

/** The user's own block list (no reserved rows). */
export async function listBlocks(db: D1, id: string): Promise<string[]> {
  return (await db.prepare(`SELECT domain FROM blocks WHERE id = ?1 AND NOT ${RESERVED} ORDER BY domain`).bind(id).all<{ domain: string }>()).results.map((r) => r.domain);
}

/** 'full' when the list already has BLOCK_MAX domains (reserved rows do not count). */
export async function addBlock(db: D1, id: string, domain: string): Promise<'ok' | 'full'> {
  const [{ n }] = (await db.prepare(`SELECT count(*) AS n FROM blocks WHERE id = ?1 AND NOT ${RESERVED}`).bind(id).all<{ n: number }>()).results;
  if (n >= BLOCK_MAX) return 'full';
  await db.prepare('INSERT OR IGNORE INTO blocks (id, domain) VALUES (?1, ?2)').bind(id, domain).run();
  changed(id, put(domain, true));
  return 'ok';
}

export async function removeBlock(db: D1, id: string, domain: string): Promise<void> {
  await db.prepare('DELETE FROM blocks WHERE id = ?1 AND domain = ?2').bind(id, domain).run();
  changed(id, put(domain, false));
}

export async function getShield(db: D1, id: string): Promise<{ on: boolean; allow: string[] }> {
  const rows = (await db.prepare(`SELECT domain FROM blocks WHERE id = ?1 AND ${RESERVED} ORDER BY domain`).bind(id).all<{ domain: string }>()).results.map((r) => r.domain);
  return { on: rows.includes(SHIELD), allow: rows.filter((d) => d.startsWith(ALLOW)).map((d) => d.slice(ALLOW.length)) };
}

export async function setShield(db: D1, id: string, on: boolean): Promise<void> {
  const q = on ? 'INSERT OR IGNORE INTO blocks (id, domain) VALUES (?1, ?2)' : 'DELETE FROM blocks WHERE id = ?1 AND domain = ?2';
  await db.prepare(q).bind(id, SHIELD).run();
  changed(id, put(SHIELD, on));
}

/** An Allow exception: Shield lets `domain` and its subdomains through. 'full' at ALLOW_MAX. */
export async function addAllow(db: D1, id: string, domain: string): Promise<'ok' | 'full'> {
  const [{ n }] = (await db.prepare(`SELECT count(*) AS n FROM blocks WHERE id = ?1 AND domain LIKE '~allow:%'`).bind(id).all<{ n: number }>()).results;
  if (n >= ALLOW_MAX) return 'full';
  await db.prepare('INSERT OR IGNORE INTO blocks (id, domain) VALUES (?1, ?2)').bind(id, ALLOW + domain).run();
  changed(id, put(ALLOW + domain, true));
  return 'ok';
}

export async function removeAllow(db: D1, id: string, domain: string): Promise<void> {
  await db.prepare('DELETE FROM blocks WHERE id = ?1 AND domain = ?2').bind(id, ALLOW + domain).run();
  changed(id, put(ALLOW + domain, false));
}

/** Forget: Shield off and every Allow exception gone. The user's own list is not touched. */
export async function clearShield(db: D1, id: string): Promise<void> {
  await db.prepare(`DELETE FROM blocks WHERE id = ?1 AND ${RESERVED}`).bind(id).run();
  changed(id, (l) => {
    for (const d of [...l]) if (d.startsWith('~')) l.delete(d);
  });
}
