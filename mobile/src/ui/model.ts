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

/** Every domain in the data (trackers and others) with counts, first and last seen, and its blocking status. */
export function domainTable(contacts: Contact[], tracked: BlockDomain[], yours: ReadonlySet<string>): TableRow[] {
  const known = new Map(tracked.map((d) => [d.domain, d]));
  const by = new Map<string, TableRow>();
  for (const c of contacts) {
    const r = by.get(c.domain);
    if (!r) {
      by.set(c.domain, { domain: c.domain, company: c.company, category: c.category, hits: 1, firstSeen: c.timestamp, lastSeen: c.timestamp, status: 'other', blockedBy: null, allowedBy: null, refused: 0 });
      continue;
    }
    r.hits++;
    if (c.timestamp < r.firstSeen) r.firstSeen = c.timestamp;
    if (c.timestamp > r.lastSeen) r.lastSeen = c.timestamp;
  }
  for (const r of by.values()) {
    const d = known.get(r.domain);
    if (d) {
      r.status = d.status;
      r.blockedBy = d.blockedBy;
      r.allowedBy = d.allowedBy;
      r.refused = d.refused;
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
