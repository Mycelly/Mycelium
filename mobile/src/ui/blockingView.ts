// Pure "needs blocking" logic, shared by every design. No React here (tested with node --test).
import type { Contact } from '../types';

/**
 * needs   = tracker domain seen, not blocked
 * blocked = the DNS service already blocked its latest lookup (e.g. a NextDNS blocklist). Only with `dnsBlocks`:
 *           on the Mycelium server a blocked lookup only comes from your own list, so after Undo it must show Block again.
 * yours   = on your own block list (added from this app)
 * pending = a block or undo is being sent
 */
export type DomainStatus = 'needs' | 'blocked' | 'yours' | 'pending';

export interface BlockDomain { domain: string; company: string; category: string; hits: number; lastSeen: string; status: DomainStatus }
export interface BlockCompany { company: string; category: string; needs: number; domains: number; needsHits: number }
export interface BlockingView { domains: BlockDomain[]; companies: BlockCompany[]; needsDomains: number; needsCompanies: number }

/** True if the domain or one of its parents is on the list (a block on x.com covers a.x.com). */
export function onList(domain: string, list: ReadonlySet<string>): boolean {
  for (let s = domain; s; s = s.includes('.') ? s.slice(s.indexOf('.') + 1) : '') if (list.has(s)) return true;
  return false;
}

export function blockingView(contacts: Contact[], yours: ReadonlySet<string>, pending: ReadonlySet<string>, dnsBlocks = true): BlockingView {
  const byDomain = new Map<string, { c: Contact; hits: number; latest: Contact }>();
  for (const c of contacts) {
    if (!c.company || !c.category) continue;
    const d = byDomain.get(c.domain);
    if (!d) byDomain.set(c.domain, { c, hits: 1, latest: c });
    else {
      d.hits++;
      if (c.timestamp > d.latest.timestamp) d.latest = c;
    }
  }

  const domains: BlockDomain[] = [...byDomain.values()].map(({ c, hits, latest }) => {
    const status: DomainStatus = pending.has(c.domain) ? 'pending'
      : onList(c.domain, yours) ? 'yours'
      : dnsBlocks && latest.status === 'blocked' ? 'blocked'
      : 'needs';
    return { domain: c.domain, company: c.company!, category: c.category!, hits, lastSeen: latest.timestamp, status };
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
