import { mockContacts, mockSummary } from '../mocks';
import type { CompanySummary, Contact, Summary } from '../types';
import { usePrefs } from './prefs';

export type DataState =
  | { kind: 'ready'; demo: boolean; summary: Summary; contacts: Contact[] }
  | { kind: 'needs-setup' }
  | { kind: 'live-pending' };

/** One source for every design. Live capture is wired in task 3. */
export function useData(): DataState {
  const { demo, config } = usePrefs();
  if (demo) return { kind: 'ready', demo: true, summary: mockSummary, contacts: mockContacts };
  if (!config) return { kind: 'needs-setup' };
  return { kind: 'live-pending' };
}

export interface DomainRow { domain: string; hits: number; lastSeen: string | null; blocked: boolean }

export function domainRows(company: CompanySummary, contacts: Contact[]): DomainRow[] {
  return company.domains.map((domain) => {
    const own = contacts.filter((c) => c.domain === domain);
    const last = own.reduce<Contact | null>((a, c) => (!a || c.timestamp > a.timestamp ? c : a), null);
    return { domain, hits: own.length, lastSeen: last?.timestamp ?? null, blocked: last?.status === 'blocked' };
  });
}

export function byCategory(companies: CompanySummary[]): { category: string; hits: number }[] {
  const m = new Map<string, number>();
  for (const c of companies) m.set(c.category, (m.get(c.category) ?? 0) + c.hits);
  return [...m].map(([category, hits]) => ({ category, hits })).sort((a, b) => b.hits - a.hits);
}

export function categoryLabel(c: string): string {
  return c ? c[0].toUpperCase() + c.slice(1) : 'Unknown';
}

const blurbs: Record<string, string> = {
  analytics: 'Measures how you use apps: screens opened, taps, crashes and how long you stay.',
  ads: 'Serves and measures ads, and builds a profile of you to target them.',
  social: 'Social network code inside apps. It can tell the network which apps you use.',
  fingerprinting: 'Tries to recognise your device across apps without asking.',
};
export const categoryBlurb = (c: string) => blurbs[c] ?? 'Known tracking company.';

export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function shortAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 60) return `${min}m`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
}

export const NEXTDNS_NOTICE =
  'Your domain lookups go through NextDNS so we can show them here. NextDNS receives every domain your phone looks up. It does not tell us which app made each lookup.';
