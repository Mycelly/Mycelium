// Same matching as engine/.../classify/Trackers.kt.
import { readFileSync } from 'node:fs';

export const TRACKER_CATEGORIES = new Set(['ads', 'analytics', 'fingerprinting', 'social']);

export function normalizeDomain(domain) {
  return domain.trim().replace(/\.+$/, '').toLowerCase();
}

/** "a.b.x.com" -> a.b.x.com, b.x.com, x.com, com */
export function suffixes(domain) {
  const out = [];
  let s = normalizeDomain(domain);
  while (s) {
    out.push(s);
    const i = s.indexOf('.');
    s = i >= 0 ? s.slice(i + 1) : '';
  }
  return out;
}

export function parseTrackers(json) {
  const map = new Map();
  for (const [k, v] of Object.entries(JSON.parse(json))) map.set(normalizeDomain(k), { company: v.company, category: v.category });
  return map;
}

export function loadTrackers(path) {
  return parseTrackers(readFileSync(path, 'utf8'));
}

/** First suffix hit wins. Returns { suffix, company, category } or null. */
export function match(trackers, domain) {
  for (const s of suffixes(domain)) {
    const e = trackers.get(s);
    if (e) return { suffix: s, ...e };
  }
  return null;
}
