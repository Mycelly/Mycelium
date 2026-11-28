// Storage: only (id, second, domain), 24 hours. No IPs, no query types, no headers.

export interface D1Stmt {
  bind(...values: unknown[]): D1Stmt;
  run(): Promise<unknown>;
  all<T>(): Promise<{ results: T[] }>;
}
export interface D1 {
  prepare(sql: string): D1Stmt;
}

export const KEEP_SEC = 24 * 3600;
export const PAGE_MAX = 1000;
export const ID_RE = /^[a-z2-7]{24}$/;
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;

const B32 = 'abcdefghijklmnopqrstuvwxyz234567';

function base32(bytes: Uint8Array): string {
  let out = '';
  let bits = 0;
  let acc = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(acc >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The id in the profile. Derived from the secret, so there is no signup and the profile cannot read logs. */
export async function deriveId(secret: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
  return base32(hash).slice(0, 24);
}

export async function newSecret(): Promise<{ secret: string; id: string }> {
  const secret = b64url(crypto.getRandomValues(new Uint8Array(32)));
  return { secret, id: await deriveId(secret) };
}

/** `since` as ISO date or relative ("-24h", "-30m", "-10s", "-1d"). Never older than 24 h. null if invalid. */
export function parseSince(v: string | null, nowSec: number): number | null {
  const floor = nowSec - KEEP_SEC;
  if (!v) return floor;
  const rel = /^-(\d{1,6})([smhd])$/.exec(v);
  let sec: number;
  if (rel) sec = nowSec - Number(rel[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[rel[2] as 's' | 'm' | 'h' | 'd'];
  else {
    const ms = Date.parse(v);
    if (Number.isNaN(ms)) return null;
    sec = Math.floor(ms / 1000);
  }
  return Math.max(sec, floor);
}

/** One row per name per second (A/AAAA/HTTPS share it). A blocked lookup marks the row blocked; writes only if it changes. */
export function store(db: D1, id: string, tsSec: number, domain: string, blocked = false): Promise<unknown> {
  const sql = blocked
    ? 'INSERT INTO lookups (id, ts, domain, blocked) VALUES (?1, ?2, ?3, 1) ON CONFLICT (id, ts, domain) DO UPDATE SET blocked = 1 WHERE blocked = 0'
    : 'INSERT OR IGNORE INTO lookups (id, ts, domain) VALUES (?1, ?2, ?3)';
  return db.prepare(sql).bind(id, tsSec, domain).run();
}

export function purge(db: D1, nowSec: number): Promise<unknown> {
  return db.prepare('DELETE FROM lookups WHERE ts < ?1').bind(nowSec - KEEP_SEC).run();
}

export interface LogsPage {
  data: { timestamp: string; domain: string; status: 'default' | 'blocked' }[];
  meta: { cursor: string | null };
}

type Row = { ts: number; domain: string; blocked: number };

/** Newest first. Cursor = "<ts>~<domain>" of the last row returned. */
export async function readPage(db: D1, id: string, sinceSec: number, cursor: string | null, limit: number): Promise<LogsPage> {
  const n = Math.min(Math.max(Math.floor(limit) || PAGE_MAX, 1), PAGE_MAX);
  let rows: Row[];
  if (cursor) {
    const cut = cursor.indexOf('~');
    const cTs = Number(cursor.slice(0, cut));
    const cDomain = cursor.slice(cut + 1);
    if (cut < 1 || !Number.isInteger(cTs)) throw new RangeError('bad cursor');
    rows = (
      await db
        .prepare('SELECT ts, domain, blocked FROM lookups WHERE id = ?1 AND ts >= ?2 AND (ts, domain) < (?3, ?4) ORDER BY ts DESC, domain DESC LIMIT ?5')
        .bind(id, sinceSec, cTs, cDomain, n + 1)
        .all<Row>()
    ).results;
  } else {
    rows = (
      await db
        .prepare('SELECT ts, domain, blocked FROM lookups WHERE id = ?1 AND ts >= ?2 ORDER BY ts DESC, domain DESC LIMIT ?3')
        .bind(id, sinceSec, n + 1)
        .all<Row>()
    ).results;
  }
  const more = rows.length > n;
  const page = more ? rows.slice(0, n) : rows;
  const last = page[page.length - 1];
  return {
    data: page.map((r) => ({ timestamp: new Date(r.ts * 1000).toISOString(), domain: r.domain, status: r.blocked ? 'blocked' : 'default' })),
    meta: { cursor: more && last ? `${last.ts}~${last.domain}` : null },
  };
}
