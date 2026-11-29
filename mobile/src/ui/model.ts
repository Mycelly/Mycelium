// Shared data for every view (Simple, Detailed, Pro). Pure functions, no React (tested with node --test).
import type { Contact } from '../types';
import { type BlockDomain, coveredBy, type DomainStatus } from './blockingView';

/** 'other' = not on the tracker list and not on your block list. */
export type RowStatus = DomainStatus | 'other';

export interface TableRow {
  domain: string;
  company: string | null;
  category: string | null;
  hits: number;
  firstSeen: string;
  lastSeen: string;
  status: RowStatus;
  blockedBy: string | null;
  allowedBy: string | null;
  refused: number;
}

/**
 * Every domain in the data (trackers and others) with counts, first and last seen, and its blocking status.
 * Every number (hits, refused, first/last) comes from `contacts`, so a row never mixes time ranges.
 */
export function domainTable(contacts: Contact[], tracked: BlockDomain[], yours: ReadonlySet<string>): TableRow[] {
  const known = new Map(tracked.map((d) => [d.domain, d]));
  const by = new Map<string, TableRow>();
  for (const c of contacts) {
    const r = by.get(c.domain);
    if (!r) {
      by.set(c.domain, { domain: c.domain, company: c.company, category: c.category, hits: 1, firstSeen: c.timestamp, lastSeen: c.timestamp, status: 'other', blockedBy: null, allowedBy: null, refused: c.status === 'blocked' ? 1 : 0 });
      continue;
    }
    r.hits++;
    if (c.status === 'blocked') r.refused++;
    if (c.timestamp < r.firstSeen) r.firstSeen = c.timestamp;
    if (c.timestamp > r.lastSeen) r.lastSeen = c.timestamp;
  }
  for (const r of by.values()) {
    const d = known.get(r.domain);
    if (d) {
      r.status = d.status;
      r.blockedBy = d.blockedBy;
      r.allowedBy = d.allowedBy;
    } else {
      r.blockedBy = coveredBy(r.domain, yours);
      if (r.blockedBy) r.status = 'yours';
    }
  }
  return [...by.values()];
}

export type RowFilter = 'all' | 'trackers' | 'needs' | 'blocked';
export type RowSort = 'hits' | 'last' | 'first' | 'name';

export const isBlockedStatus = (s: RowStatus) => s === 'yours' || s === 'shield' || s === 'blocked';

export function filterRows(rows: TableRow[], filter: RowFilter, query = ''): TableRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === 'trackers' && !r.company) return false;
    if (filter === 'needs' && r.status !== 'needs') return false;
    if (filter === 'blocked' && !isBlockedStatus(r.status)) return false;
    return !q || r.domain.includes(q) || (r.company ?? '').toLowerCase().includes(q);
  });
}

export function sortRows(rows: TableRow[], sort: RowSort): TableRow[] {
  const out = [...rows];
  const byName = (a: TableRow, b: TableRow) => a.domain.localeCompare(b.domain);
  if (sort === 'name') return out.sort(byName);
  if (sort === 'last') return out.sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : a.lastSeen > b.lastSeen ? -1 : byName(a, b)));
  if (sort === 'first') return out.sort((a, b) => (a.firstSeen > b.firstSeen ? 1 : a.firstSeen < b.firstSeen ? -1 : byName(a, b)));
  return out.sort((a, b) => b.hits - a.hits || byName(a, b));
}

export function filterCounts(rows: TableRow[]): Record<RowFilter, number> {
  return {
    all: rows.length,
    trackers: rows.filter((r) => r.company).length,
    needs: rows.filter((r) => r.status === 'needs').length,
    blocked: rows.filter((r) => isBlockedStatus(r.status)).length,
  };
}

/** Short status words. `canBlock` false (demo, not set up): a tracker is just "Tracker", never "Not blocked". */
export function statusLabel(s: RowStatus, canBlock: boolean): string {
  switch (s) {
    case 'needs': return canBlock ? 'Not blocked' : 'Tracker';
    case 'yours': return 'Blocked · your list';
    case 'shield': return 'Blocked · known trackers';
    case 'allowed': return 'Allowed';
    case 'blocked': return 'Blocked by DNS';
    case 'pending': return 'Updating';
    default: return '';
  }
}

const csvCell = (v: string | number | null) => {
  const s = v === null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(rows: TableRow[], canBlock: boolean): string {
  const head = ['domain', 'company', 'category', 'lookups', 'first_seen', 'last_seen', 'status'];
  const lines = rows.map((r) => [r.domain, r.company, r.category, r.hits, r.firstSeen, r.lastSeen, statusLabel(r.status, canBlock)].map(csvCell).join(','));
  return [head.join(','), ...lines].join('\n');
}

export function toText(rows: TableRow[], canBlock: boolean, title: string): string {
  const lines = rows.map((r) => {
    const st = statusLabel(r.status, canBlock);
    return `${String(r.hits).padStart(5)}  ${r.domain}${r.company ? `  (${r.company})` : ''}${st ? `  [${st}]` : ''}`;
  });
  return [title, '', ...lines].join('\n');
}

/** Lookups per hour for the 24 hours before `endMs`, split by tracker category; `other` = not a tracker. */
export function categoryHours(contacts: Contact[], endMs: number): { other: number; byCategory: Record<string, number> }[] {
  const out = Array.from({ length: 24 }, () => ({ other: 0, byCategory: {} as Record<string, number> }));
  for (const c of contacts) {
    const h = Math.floor((endMs - Date.parse(c.timestamp)) / 3_600_000);
    if (!(h >= 0 && h < 24)) continue;
    const slot = out[23 - h];
    if (c.company && c.category) slot.byCategory[c.category] = (slot.byCategory[c.category] ?? 0) + 1;
    else slot.other++;
  }
  return out;
}

/** Share of tracker lookups, rounded to a whole percent (0 when there are no lookups). */
export const trackerShare = (trackers: number, total: number) => (total > 0 ? Math.round((trackers / total) * 100) : 0);

export type LiveFilter = 'all' | 'trackers' | 'blocked';
export function filterLive(rows: Contact[], filter: LiveFilter, query = ''): Contact[] {
  const q = query.trim().toLowerCase();
  return rows.filter((c) => {
    if (filter === 'trackers' && !c.company) return false;
    if (filter === 'blocked' && c.status !== 'blocked') return false;
    return !q || c.domain.includes(q) || (c.company ?? '').toLowerCase().includes(q);
  });
}

/** A domain someone typed for the block list: lowercase, no scheme, path or trailing dot. null if it is not a domain. */
export function cleanDomain(input: string): string | null {
  const d = input.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].replace(/\.$/, '');
  return /^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/.test(d) && !d.split('.').some((p) => p.startsWith('-') || p.endsWith('-')) ? d : null;
}

/** Numbers with a comma for thousands ("2,558"): the same narrow grouping on every phone language. */
export const num = (n: number) => n.toLocaleString('en-US');

const HOUR = 3_600_000;
export const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

export interface HourSlot {
  /** Start of the clock hour (local time). Slot 23 is the current hour, so it is still filling. */
  start: number;
  hour: number;
  total: number;
  trackers: number;
  refused: number;
  other: number;
  byCategory: Record<string, number>;
}

/** 24 clock-hour slots ending with the hour of `endMs`. Lookups outside them are left out. */
export function hourSlots(contacts: Contact[], endMs: number): HourSlot[] {
  const top = new Date(endMs);
  top.setMinutes(0, 0, 0);
  const first = top.getTime() - 23 * HOUR;
  const slots: HourSlot[] = Array.from({ length: 24 }, (_, i) => {
    const start = first + i * HOUR;
    return { start, hour: new Date(start).getHours(), total: 0, trackers: 0, refused: 0, other: 0, byCategory: {} };
  });
  for (const c of contacts) {
    const i = Math.floor((Date.parse(c.timestamp) - first) / HOUR);
    if (!(i >= 0 && i < 24)) continue;
    const s = slots[i];
    s.total++;
    if (c.company && c.category) {
      s.trackers++;
      s.byCategory[c.category] = (s.byCategory[c.category] ?? 0) + 1;
      if (c.status === 'blocked') s.refused++;
    } else s.other++;
  }
  return slots;
}

/** Chart gridline value: a round number (1, 2 or 5 × 10^n) at or under the tallest bar; small maxima as is. */
export function gridValue(max: number): number {
  if (max <= 4) return Math.max(0, max);
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [5, 2, 1]) if (m * step <= max) return m * step;
  return step;
}

/**
 * Splits `px` whole pixels over `values` in proportion (largest remainder), so the parts add up exactly and
 * nothing is thinner than `minPx`: such parts are dropped and their pixels go to the largest part.
 */
export function stackPx(values: number[], px: number, minPx = 2): number[] {
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0 || px <= 0) return values.map(() => 0);
  const raw = values.map((v) => (v / sum) * px);
  const out = raw.map(Math.floor);
  let left = px - out.reduce((a, b) => a + b, 0);
  for (const [, i] of raw.map((r, k) => [r - Math.floor(r), k] as const).sort((a, b) => b[0] - a[0])) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  const big = out.indexOf(Math.max(...out));
  for (let i = 0; i < out.length; i++) {
    if (i !== big && out[i] > 0 && out[i] < minPx) {
      out[big] += out[i];
      out[i] = 0;
    }
  }
  return out;
}

export interface Insights {
  trackers: number;
  refused: number;
  through: number;
  /** Whole percent of tracker lookups that were refused (0 with no tracker lookups). */
  refusedPct: number;
  topCompany: { company: string; hits: number; pct: number } | null;
  topDomain: { domain: string; company: string; hits: number } | null;
  busiest: { slot: number; start: number; hour: number; total: number } | null;
  /** Slot indexes with no lookup recorded. */
  empty: number[];
}

/** Facts from the last 24 hours only. No comparisons, no app attribution, no scores. */
export function insights(contacts: Contact[], slots: HourSlot[]): Insights {
  const tr = contacts.filter((c) => c.company && c.category);
  const refused = tr.filter((c) => c.status === 'blocked').length;
  const byCo = new Map<string, number>();
  const byDomain = new Map<string, { company: string; hits: number }>();
  for (const c of tr) {
    byCo.set(c.company!, (byCo.get(c.company!) ?? 0) + 1);
    const d = byDomain.get(c.domain) ?? { company: c.company!, hits: 0 };
    d.hits++;
    byDomain.set(c.domain, d);
  }
  const top = [...byCo].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const dom = [...byDomain].sort((a, b) => b[1].hits - a[1].hits || a[0].localeCompare(b[0]))[0];
  let busiest: Insights['busiest'] = null;
  for (let slot = 0; slot < slots.length; slot++) {
    const s = slots[slot];
    if (s.total > 0 && (!busiest || s.total > busiest.total)) busiest = { slot, start: s.start, hour: s.hour, total: s.total };
  }
  return {
    trackers: tr.length,
    refused,
    through: tr.length - refused,
    refusedPct: trackerShare(refused, tr.length),
    topCompany: top ? { company: top[0], hits: top[1], pct: trackerShare(top[1], tr.length) } : null,
    topDomain: dom ? { domain: dom[0], company: dom[1].company, hits: dom[1].hits } : null,
    busiest,
    empty: slots.flatMap((s, i) => (s.total === 0 ? [i] : [])),
  };
}

/** Runs of slot indexes as hour ranges: [2, 3, 4, 9] -> ["02:00–05:00", "09:00–10:00"]. */
export function hourRanges(slots: HourSlot[], idx: number[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < idx.length; i++) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    out.push(`${hourLabel(slots[idx[i]].hour)}–${hourLabel((slots[idx[j]].hour + 1) % 24)}`);
    i = j;
  }
  return out;
}

/**
 * One protection summary instead of three separate facts (known trackers, not blocked, block list).
 * Parts are plain words; `needs` is the count of tracker domains not blocked.
 */
export function protectionParts(p: { available: boolean; loaded: boolean; reason: string; shield: { on: boolean } | null; needs: number; list: number }): string[] {
  if (!p.available) return [p.reason];
  if (!p.loaded) return ['Reading your block settings…'];
  const out: string[] = [];
  if (p.shield) out.push(`Block known trackers ${p.shield.on ? 'on' : 'off'}`);
  out.push(p.needs === 0 ? 'every tracker domain seen is blocked' : `${num(p.needs)} tracker ${p.needs === 1 ? 'domain' : 'domains'} not blocked`);
  out.push(p.list === 0 ? 'your block list is empty' : `${num(p.list)} on your block list`);
  return out;
}

/** Lookups inside one hour slot. */
export const inSlot = (contacts: Contact[], start: number) =>
  contacts.filter((c) => {
    const t = Date.parse(c.timestamp);
    return t >= start && t < start + HOUR;
  });
