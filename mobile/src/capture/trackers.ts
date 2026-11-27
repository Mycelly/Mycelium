// Same matching as engine/.../classify/Trackers.kt. trackers.json is a copy of engine/src/main/assets/trackers.json.
import trackersJson from './trackers.json';

export type TrackerEntry = { company: string; category: string };
export type TrackerMatch = TrackerEntry & { suffix: string };

export const TRACKER_CATEGORIES = new Set(['ads', 'analytics', 'fingerprinting', 'social']);

export function normalizeDomain(domain: string): string {
  return domain.trim().replace(/\.+$/, '').toLowerCase();
}

/** "a.b.x.com" -> a.b.x.com, b.x.com, x.com, com */
export function suffixes(domain: string): string[] {
  const out: string[] = [];
  let s = normalizeDomain(domain);
  while (s) {
    out.push(s);
    const i = s.indexOf('.');
    s = i >= 0 ? s.slice(i + 1) : '';
  }
  return out;
}

export function parseTrackers(obj: Record<string, TrackerEntry>): Map<string, TrackerEntry> {
  const map = new Map<string, TrackerEntry>();
  for (const [k, v] of Object.entries(obj)) map.set(normalizeDomain(k), { company: v.company, category: v.category });
  return map;
}

export const trackers = parseTrackers(trackersJson as Record<string, TrackerEntry>);

/** First suffix hit wins. */
export function matchTracker(domain: string, list: Map<string, TrackerEntry> = trackers): TrackerMatch | null {
  for (const s of suffixes(domain)) {
    const e = list.get(s);
    if (e) return { suffix: s, ...e };
  }
  return null;
}
