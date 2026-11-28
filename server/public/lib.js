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
