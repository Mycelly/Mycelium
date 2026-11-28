// Block list per id. The DNS path must never fail or wait long because of it: any doubt -> answer normally.
import type { D1 } from './logs.ts';

export const BLOCK_MAX = 500;
/** How long an isolate trusts its copy of a block list. */
export const CACHE_MS = 30_000;
/** After a failed read, answer normally and try again after this long. */
const RETRY_MS = 10_000;
/** Longest a DNS answer waits for the block list (the upstream fetch runs at the same time). */
export const WAIT_MS = 250;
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
const cache = new Map<string, { list: ReadonlySet<string>; at: number }>();
type Loading = { p: Promise<ReadonlySet<string> | null>; start: number };
const loading = new Map<string, Loading>();

function remember(id: string, list: ReadonlySet<string>, at: number) {
  if (cache.size >= CACHE_IDS) cache.clear();
  cache.set(id, { list, at });
}

/** Starts one read. Its result is used only if no newer read or change replaced it meanwhile. */
function load(db: D1, id: string, now: number): Loading {
  const l: Loading = { start: now, p: Promise.resolve(null) };
  l.p = Promise.resolve()
    .then(() => db.prepare('SELECT domain FROM blocks WHERE id = ?1').bind(id).all<{ domain: string }>())
    .then(
      (r) => new Set(r.results.map((x) => x.domain)) as ReadonlySet<string>,
      () => null,
    )
    .then((list) => {
      if (loading.get(id) !== l) return list;
      loading.delete(id);
      if (list) remember(id, list, Date.now());
      else remember(id, new Set(), Date.now() - CACHE_MS + RETRY_MS);
      return list;
    });
  loading.set(id, l);
  return l;
}

/** Never throws, never waits more than WAIT_MS. false when unsure. */
export async function isBlocked(db: D1, id: string, name: string, waitUntil: (p: Promise<unknown>) => void): Promise<boolean> {
  const now = Date.now();
  const hit = cache.get(id);
  if (hit && now - hit.at < CACHE_MS) return matches(hit.list, name);
  let l = loading.get(id);
  // A read that has not finished after RETRY_MS is given up on; a new one starts.
  if (!l || now - l.start > RETRY_MS) {
    l = load(db, id, now);
    waitUntil(l.p);
  }
  const left = WAIT_MS - (now - l.start);
  if (left <= 0) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const list = await Promise.race([l.p, new Promise<null>((r) => (timer = setTimeout(() => r(null), left)))]);
  clearTimeout(timer);
  return list ? matches(list, name) : false;
}

/** Changes made through this isolate apply at once here (a read in flight is ignored); other isolates within CACHE_MS. */
export function forget(id: string) {
  cache.delete(id);
  loading.delete(id);
}

export async function listBlocks(db: D1, id: string): Promise<string[]> {
  return (await db.prepare('SELECT domain FROM blocks WHERE id = ?1 ORDER BY domain').bind(id).all<{ domain: string }>()).results.map((r) => r.domain);
}

/** 'full' when the list already has BLOCK_MAX domains. */
export async function addBlock(db: D1, id: string, domain: string): Promise<'ok' | 'full'> {
  const [{ n }] = (await db.prepare('SELECT count(*) AS n FROM blocks WHERE id = ?1').bind(id).all<{ n: number }>()).results;
  if (n >= BLOCK_MAX) return 'full';
  await db.prepare('INSERT OR IGNORE INTO blocks (id, domain) VALUES (?1, ?2)').bind(id, domain).run();
  forget(id);
  return 'ok';
}

export async function removeBlock(db: D1, id: string, domain: string): Promise<void> {
  await db.prepare('DELETE FROM blocks WHERE id = ?1 AND domain = ?2').bind(id, domain).run();
  forget(id);
}
