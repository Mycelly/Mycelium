// Browser logic for the website. Same rules as mobile/src/capture (tested for parity there). No DOM here.

export const TRACKER_CATEGORIES = new Set(['ads', 'analytics', 'fingerprinting', 'social']);
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;

export const normalizeDomain = (d) => String(d).trim().replace(/\.+$/, '').toLowerCase();

export function parseTrackers(obj) {
  const map = new Map();
  for (const [k, v] of Object.entries(obj)) map.set(normalizeDomain(k), { company: v.company, category: v.category });
  return map;
}

/** Walk a.b.x.com, b.x.com, x.com, com. First hit wins. Only tracker categories count. */
export function matchTracker(domain, list) {
  let s = normalizeDomain(domain);
  while (s) {
    const e = list.get(s);
    if (e) return TRACKER_CATEGORIES.has(e.category) ? e : null;
    const i = s.indexOf('.');
    s = i >= 0 ? s.slice(i + 1) : '';
  }
  return null;
}

/** { domain, company, category, timestamp, hits, app? } */
export function toContact(domain, timestamp, list, hits = 1, app) {
  const d = normalizeDomain(domain);
  const m = matchTracker(d, list);
  const c = { domain: d, company: m ? m.company : null, category: m ? m.category : null, timestamp, hits };
  if (app) c.app = app;
  return c;
}

/** Tracker contacts grouped by company. Category = most frequent; sorted by hits, then name. Counts use `hits`. */
export function summarize(contacts) {
  let total = 0;
  let trackerHits = 0;
  const groups = new Map();
  for (const c of contacts) {
    total += c.hits;
    if (!c.company) continue;
    trackerHits += c.hits;
    const g = groups.get(c.company) ?? { hits: 0, cats: new Map(), domains: new Set(), apps: new Set(), lastSeen: '' };
    g.hits += c.hits;
    g.cats.set(c.category, (g.cats.get(c.category) ?? 0) + c.hits);
    g.domains.add(c.domain);
    if (c.app) g.apps.add(c.app);
    if (c.timestamp > g.lastSeen) g.lastSeen = c.timestamp;
    groups.set(c.company, g);
  }
  const companies = [...groups].map(([company, g]) => ({
    company,
    category: [...g.cats].reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0],
    hits: g.hits,
    domains: [...g.domains],
    apps: [...g.apps],
    lastSeen: g.lastSeen,
  }));
  companies.sort((a, b) => b.hits - a.hits || a.company.localeCompare(b.company));
  return { total, trackerHits, companies };
}

/** iOS App Privacy Report (.ndjson). networkActivity rows only. Throws if the text is not a report. */
export function parsePrivacyReport(text, list) {
  const out = [];
  let recognized = 0;
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    if (row?.type === 'access') {
      recognized++;
      continue;
    }
    if (row?.type !== 'networkActivity') continue;
    recognized++;
    if (typeof row.domain !== 'string' || typeof row.timeStamp !== 'string') continue;
    const t = new Date(row.timeStamp);
    if (Number.isNaN(t.getTime()) || !normalizeDomain(row.domain)) continue;
    const hits = typeof row.hits === 'number' && row.hits >= 1 ? Math.floor(row.hits) : 1;
    const app = typeof row.bundleID === 'string' && row.bundleID ? row.bundleID : undefined;
    out.push(toContact(row.domain, t.toISOString(), list, hits, app));
  }
  if (recognized === 0) throw new Error('This file does not look like an App Privacy Report (.ndjson).');
  return out.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

/** Apps that contacted trackers: [{ app, trackerHits, companies[] }], most tracker hits first. */
export function appsWithTrackers(contacts) {
  const apps = new Map();
  for (const c of contacts) {
    if (!c.app || !c.company) continue;
    const a = apps.get(c.app) ?? { app: c.app, trackerHits: 0, companies: new Set() };
    a.trackerHits += c.hits;
    a.companies.add(c.company);
    apps.set(c.app, a);
  }
  return [...apps.values()]
    .map((a) => ({ ...a, companies: [...a.companies].sort() }))
    .sort((a, b) => b.trackerHits - a.trackerHits || a.app.localeCompare(b.app));
}

/** Same id as the server: base32(SHA-256(secret))[:24]. */
export async function deriveId(secret) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
  const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
  let out = '';
  let bits = 0;
  let acc = 0;
  for (const b of hash) {
    acc = ((acc << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += B32[(acc >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out.slice(0, 24);
}

// ---- Block list (Mycelium server: only your own list counts as blocked) ----

export const BLOCK_MAX = 500;

/** The list entry that blocks `domain` (itself or a parent: a block on x.com covers a.x.com), or null. */
export function coveredBy(domain, list) {
  for (let s = domain; s; s = s.includes('.') ? s.slice(s.indexOf('.') + 1) : '') if (list.has(s)) return s;
  return null;
}
export const onList = (domain, list) => coveredBy(domain, list) !== null;

/**
 * Tracker domains seen at or after `sinceIso`, most lookups first:
 * [{ domain, company, category, hits, firstSeen, lastSeen, blockedBy, refused }]. `blockedBy` = the list entry
 * covering it, or null. `refused` = lookups the server answered as blocked after the last one it let through
 * (0 while the newest lookup was still allowed), so it proves the block from the logs.
 */
export function trackerDomains(contacts, list, sinceIso = '') {
  const by = new Map();
  for (const c of contacts) {
    if (!c.company || c.timestamp < sinceIso) continue;
    let d = by.get(c.domain);
    if (!d) {
      d = { domain: c.domain, company: c.company, category: c.category, hits: 0, firstSeen: c.timestamp, lastSeen: c.timestamp, allowedAt: '', refusals: [] };
      by.set(c.domain, d);
    }
    d.hits += c.hits;
    if (c.timestamp > d.lastSeen) d.lastSeen = c.timestamp;
    if (c.timestamp < d.firstSeen) d.firstSeen = c.timestamp;
    if (c.blocked) d.refusals.push(c);
    else if (c.timestamp > d.allowedAt) d.allowedAt = c.timestamp;
  }
  return [...by.values()]
    .map(({ allowedAt, refusals, ...d }) => ({
      ...d,
      blockedBy: coveredBy(d.domain, list),
      refused: refusals.reduce((n, c) => (c.timestamp > allowedAt ? n + c.hits : n), 0),
    }))
    .sort((a, b) => b.hits - a.hits || a.domain.localeCompare(b.domain));
}

/**
 * Company cards from `trackerDomains`: [{ company, category, hits, firstSeen, lastSeen, needs, domains }], most lookups
 * first. Category = the one with most lookups. `needs` = domains not blocked.
 */
export function companyCards(domains) {
  const by = new Map();
  for (const d of domains) {
    const c = by.get(d.company) ?? { company: d.company, cats: new Map(), hits: 0, firstSeen: d.firstSeen, lastSeen: d.lastSeen, needs: 0, domains: [] };
    c.hits += d.hits;
    c.cats.set(d.category, (c.cats.get(d.category) ?? 0) + d.hits);
    if (d.firstSeen < c.firstSeen) c.firstSeen = d.firstSeen;
    if (d.lastSeen > c.lastSeen) c.lastSeen = d.lastSeen;
    if (!d.blockedBy) c.needs++;
    c.domains.push(d);
    by.set(d.company, c);
  }
  return [...by.values()]
    .map(({ cats, ...c }) => ({ ...c, category: [...cats].reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0] }))
    .sort((a, b) => b.hits - a.hits || a.company.localeCompare(b.company));
}

/** Tracker lookups per hour for the last `hours` hours, oldest first; the last slot is the current hour. */
export function hourlySeries(contacts, nowMs, hours = 24) {
  const out = new Array(hours).fill(0);
  const end = Math.floor(nowMs / 3600_000);
  for (const c of contacts) {
    if (!c.company) continue;
    const slot = hours - 1 - (end - Math.floor(Date.parse(c.timestamp) / 3600_000));
    if (slot >= 0 && slot < hours) out[slot] += c.hits;
  }
  return out;
}

/** A pasted recovery key without spaces or line breaks, or null if it is not one. */
export function parseRecoveryKey(text) {
  const key = String(text ?? '').replace(/\s+/g, '');
  return SECRET_RE.test(key) ? key : null;
}

// ---- Requests: every one has a time limit, so a stalled request never holds buttons or polling ----

/** Longest any request to the server may take, body included. */
export const REQUEST_MS = 8_000;
const defaultFetch = (...a) => fetch(...a);
const requestError = (code, message) => Object.assign(new Error(message), { code });
/** The only place the recovery key goes: the Authorization header. */
export const authHeader = (secret) => ({ Authorization: `Bearer ${secret}` });

/**
 * fetch + JSON body (or {}), within `ms` even if `fetchImpl` ignores the abort signal.
 * Errors: code 'network' or 'timeout', plain message. HTTP errors are returned, not thrown.
 */
export async function requestJson(url, init = {}, fetchImpl = defaultFetch, ms = REQUEST_MS) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctrl?.abort();
      reject(requestError('timeout', `The Mycelium server did not answer within ${Math.round(ms / 1000)} seconds.`));
    }, ms);
  });
  const work = (async () => {
    let res;
    try {
      res = await fetchImpl(url, { ...init, cache: 'no-store', signal: ctrl?.signal });
    } catch {
      throw requestError('network', 'Could not reach the Mycelium server.');
    }
    const body = await res.json().catch(() => ({}));
    return { res, body };
  })();
  work.catch(() => undefined);
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** True once the server has any lookup for this key's ID in the last 24 h. The key goes only in the header. */
export async function hasLookups(secret, fetchImpl = defaultFetch, ms = REQUEST_MS) {
  const { res, body } = await requestJson('/logs?since=-24h&limit=1', { headers: authHeader(secret) }, fetchImpl, ms);
  if (res.status === 401) throw new Error('The server did not accept this recovery key.');
  if (!res.ok) throw new Error(res.status === 503 ? 'The server cannot read its storage right now.' : `Server error ${res.status}.`);
  return Array.isArray(body.data) && body.data.length > 0;
}

/** All log rows since `since` (ISO or -24h), up to `maxPages` pages of 1000. Each page has the time limit. */
export async function readLogs(secret, since, fetchImpl = defaultFetch, { maxPages = 20, ms = REQUEST_MS } = {}) {
  const rows = [];
  let cursor = null;
  for (let page = 0; page < maxPages; page++) {
    const q = new URLSearchParams({ since, limit: '1000' });
    if (cursor) q.set('cursor', cursor);
    const { res, body } = await requestJson(`/logs?${q}`, { headers: authHeader(secret) }, fetchImpl, ms);
    if (res.status === 401) throw requestError('unauthorized', 'The server did not accept the saved recovery key. Use Forget, then start again.');
    if (!res.ok) throw requestError('server', res.status === 503 ? 'The server cannot read its storage right now.' : `Server error ${res.status}.`);
    rows.push(...(Array.isArray(body.data) ? body.data : []));
    cursor = body.meta?.cursor;
    if (!cursor) break;
  }
  return rows;
}

/** "Block all trackers": domains not blocked yet, most lookups first, cut to the room left on the list. */
export function blockAllPlan(domains, listSize, max = BLOCK_MAX) {
  const want = domains.filter((d) => !d.blockedBy).map((d) => d.domain);
  const room = Math.max(0, max - listSize);
  return { want: want.length, send: want.slice(0, room), left: Math.max(0, want.length - room) };
}

const blockError = requestError;

/**
 * /blocks calls. The secret goes only in the Authorization header. Errors: plain `message` + `code`
 * ('network', 'timeout', 'unauthorized', 'full', 'own', 'bad', 'storage', 'server').
 */
export function blocksApi(secret, fetchImpl = defaultFetch, ms = REQUEST_MS) {
  async function call(method, path, body) {
    const headers = authHeader(secret);
    if (body !== undefined) headers['content-type'] = 'application/json';
    const { res, body: out } = await requestJson(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, fetchImpl, ms);
    if (res.ok) return out;
    if (res.status === 401) throw blockError('unauthorized', 'The server did not accept the saved recovery key.');
    if (out.error === 'list full') throw blockError('full', `Your block list is full (${out.limit ?? BLOCK_MAX} domains). Unblock some first.`);
    if (out.error === 'own server') throw blockError('own', 'This domain runs the Mycelium server, so it cannot be blocked.');
    if (out.error === 'bad domain') throw blockError('bad', 'This is not a domain that can be blocked.');
    if (res.status === 503) throw blockError('storage', 'The server cannot read its storage right now.');
    throw blockError('server', `Server error ${res.status}.`);
  }
  return {
    list: async () => (await call('GET', '/blocks')).data ?? [],
    add: (domain) => call('POST', '/blocks', { domain }),
    remove: (domain) => call('DELETE', `/blocks/${encodeURIComponent(domain)}`),
  };
}

/** Network or time-limit errors in a row after which a batch stops sending (the server is not reachable). */
export const BATCH_GIVE_UP = 3;

/**
 * Calls `fn` for each item, `concurrency` at a time. No new call starts after a 'full' or 'unauthorized' error,
 * or after BATCH_GIVE_UP 'network'/'timeout' errors in a row. { done: items, failed: [{ item, error }], notSent: items }.
 */
export async function runBatch(items, fn, { concurrency = 4, onProgress } = {}) {
  const done = [];
  const failed = [];
  let next = 0;
  let stop = false;
  let offline = 0;
  async function worker() {
    while (!stop && next < items.length) {
      const item = items[next++];
      try {
        await fn(item);
        done.push(item);
        offline = 0;
      } catch (error) {
        failed.push({ item, error });
        if (error?.code === 'full' || error?.code === 'unauthorized') stop = true;
        if (error?.code === 'network' || error?.code === 'timeout') {
          if (++offline >= BATCH_GIVE_UP) stop = true;
        } else offline = 0;
      }
      onProgress?.(done.length + failed.length, items.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return { done, failed, notSent: items.slice(next) };
}

const domainsText = (n) => `${n} ${n === 1 ? 'domain' : 'domains'}`;

/** One honest line for a batch result. `verb`: 'Blocked' or 'Unblocked'. */
export function batchSummary(verb, r) {
  const total = r.done.length + r.failed.length + r.notSent.length;
  if (!r.failed.length && !r.notSent.length) return `${verb} ${domainsText(total)}.`;
  const parts = [`${verb} ${r.done.length} of ${domainsText(total)}.`];
  if (r.failed.length) parts.push(`${r.failed.length} failed: ${r.failed[0].error?.message ?? 'unknown error'}`);
  if (r.notSent.length) parts.push(`${r.notSent.length} not sent.`);
  return parts.join(' ');
}

/** Adds new log rows to `seen` (key time|domain); a row seen again as blocked becomes blocked. Returns how many were new. */
export function mergeLogs(seen, rows, list) {
  let added = 0;
  for (const r of rows) {
    if (!r || typeof r.domain !== 'string' || typeof r.timestamp !== 'string') continue;
    const key = `${r.timestamp}|${r.domain}`;
    const old = seen.get(key);
    if (old) {
      if (r.status === 'blocked') old.blocked = true;
      continue;
    }
    const c = toContact(r.domain, r.timestamp, list);
    if (r.status === 'blocked') c.blocked = true;
    seen.set(key, c);
    added++;
  }
  return added;
}
