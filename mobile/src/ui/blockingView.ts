// Pure "needs blocking" logic, shared by every design. No React here (tested with node --test).
import type { Contact } from '../types';

/**
 * needs   = tracker domain seen, not blocked
 * blocked = the DNS service already blocked its latest lookup (e.g. a NextDNS blocklist). Only with `dnsBlocks`:
 *           on the Mycelium server a blocked lookup only comes from your own list or Shield.
 * yours   = on your own block list (`blockedBy` = the list entry, may be a parent domain)
 * shield  = refused by Block known trackers (Mycelium server); Allow lets it through
 * allowed = Shield is on, but your Allow exception (`allowedBy`) lets it through
 * pending = a change is being sent
 */
export type DomainStatus = 'needs' | 'blocked' | 'yours' | 'shield' | 'allowed' | 'pending';

export interface BlockDomain {
  domain: string;
  company: string;
  category: string;
  hits: number;
  lastSeen: string;
  status: DomainStatus;
  blockedBy: string | null;
  allowedBy: string | null;
  /** Lookups the server refused after the last one it let through: the proof a block works (0 = waiting). */
  refused: number;
}
export interface BlockCompany { company: string; category: string; needs: number; domains: number; needsHits: number }
export interface BlockingView { domains: BlockDomain[]; companies: BlockCompany[]; needsDomains: number; needsCompanies: number }
/** Block known trackers on the Mycelium server; null where it does not exist (NextDNS, demo) or is not read yet. */
export type ShieldState = { on: boolean; allow: ReadonlySet<string> } | null;

/** The entry on the list that covers the domain (itself or a parent: x.com covers a.x.com), or null. */
export function coveredBy(domain: string, list: ReadonlySet<string>): string | null {
  for (let s = domain; s; s = s.includes('.') ? s.slice(s.indexOf('.') + 1) : '') if (list.has(s)) return s;
  return null;
}
export const onList = (domain: string, list: ReadonlySet<string>): boolean => coveredBy(domain, list) !== null;

/** Refused lookups after the last allowed one (same rule as the website's "Confirmed: N lookups refused"). */
function refusedSince(lookups: Contact[]): number {
  let allowedAt = '';
  for (const c of lookups) if (c.status !== 'blocked' && c.timestamp > allowedAt) allowedAt = c.timestamp;
  return lookups.filter((c) => c.status === 'blocked' && c.timestamp > allowedAt).length;
}

export function blockingView(
  contacts: Contact[],
  yours: ReadonlySet<string>,
  pending: ReadonlySet<string>,
  dnsBlocks = true,
  shield: ShieldState = null,
): BlockingView {
  const byDomain = new Map<string, { c: Contact; latest: Contact; lookups: Contact[] }>();
  for (const c of contacts) {
    if (!c.company || !c.category) continue;
    const d = byDomain.get(c.domain);
    if (!d) byDomain.set(c.domain, { c, latest: c, lookups: [c] });
    else {
      d.lookups.push(c);
      if (c.timestamp > d.latest.timestamp) d.latest = c;
    }
  }

  const domains: BlockDomain[] = [...byDomain.values()].map(({ c, latest, lookups }) => {
    const blockedBy = coveredBy(c.domain, yours);
    const allowedBy = shield?.on ? coveredBy(c.domain, shield.allow) : null;
    const status: DomainStatus = [c.domain, blockedBy, allowedBy].some((x) => x && pending.has(x)) ? 'pending'
      : blockedBy ? 'yours'
      : allowedBy ? 'allowed'
      : shield?.on ? 'shield'
      : dnsBlocks && latest.status === 'blocked' ? 'blocked'
      : 'needs';
    return { domain: c.domain, company: c.company!, category: c.category!, hits: lookups.length, lastSeen: latest.timestamp, status, blockedBy, allowedBy, refused: refusedSince(lookups) };
  });
  domains.sort((a, b) => b.hits - a.hits || a.domain.localeCompare(b.domain));

  const companies = new Map<string, BlockCompany>();
  for (const d of domains) {
    const co = companies.get(d.company) ?? { company: d.company, category: d.category, needs: 0, domains: 0, needsHits: 0 };
    co.domains++;
    if (d.status === 'needs') {
      co.needs++;
      co.needsHits += d.hits;
    }
    companies.set(d.company, co);
  }
  const list = [...companies.values()].sort((a, b) => b.needsHits - a.needsHits || a.company.localeCompare(b.company));

  return {
    domains,
    companies: list,
    needsDomains: domains.filter((d) => d.status === 'needs').length,
    needsCompanies: list.filter((c) => c.needs > 0).length,
  };
}

/** Proof line for a blocked domain, or null. Only lookups the server answered as blocked count. */
export function proofText(d: BlockDomain): string | null {
  if (d.status !== 'yours' && d.status !== 'shield') return null;
  return d.refused > 0 ? `Confirmed: ${d.refused} ${d.refused === 1 ? 'lookup' : 'lookups'} refused` : 'Waiting for next lookup';
}

/**
 * Error shown by the blocking UI. A failed change (Block, Undo, Allow, Shield) stays until the next change starts;
 * the list read that follows every change only clears its own read error, so it can't hide the failure.
 */
export interface BlockErrors { change?: string; read?: string }
export type BlockErrorEvent =
  | { type: 'change-start' }
  | { type: 'change-failed'; message: string }
  | { type: 'read-ok' }
  | { type: 'read-failed'; message: string }
  | { type: 'reset' };

export function blockErrors(s: BlockErrors, e: BlockErrorEvent): BlockErrors {
  switch (e.type) {
    case 'change-start': return { read: s.read };
    case 'change-failed': return { ...s, change: e.message };
    case 'read-ok': return { change: s.change };
    case 'read-failed': return { ...s, read: e.message };
    default: return {};
  }
}
export const shownBlockError = (s: BlockErrors): string | undefined => s.change ?? s.read;
