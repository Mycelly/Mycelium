import type { CompanySummary, Contact, Summary } from '../types';
import { TRACKER_CATEGORIES } from './trackers';

const isTracker = (c: Contact) => c.company !== null && c.category !== null && TRACKER_CATEGORIES.has(c.category);

/** Group tracker contacts by company. Category = most frequent one; companies by hits, then name. */
export function summarize(contacts: Contact[], now: Date = new Date()): Summary {
  const hits = contacts.filter(isTracker).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const groups = new Map<string, { contacts: Contact[]; cats: Map<string, number> }>();
  for (const c of hits) {
    const g = groups.get(c.company!) ?? { contacts: [], cats: new Map<string, number>() };
    g.contacts.push(c);
    g.cats.set(c.category!, (g.cats.get(c.category!) ?? 0) + 1);
    groups.set(c.company!, g);
  }
  const companies: CompanySummary[] = [...groups].map(([company, g]) => ({
    company,
    category: [...g.cats].reduce((best, cur) => (cur[1] > best[1] ? cur : best))[0],
    hits: g.contacts.length,
    domains: [...new Set(g.contacts.map((c) => c.domain))],
    apps: [...new Set(g.contacts.flatMap((c) => (c.app ? [c.app] : [])))],
    lastSeen: g.contacts[0].timestamp,
  }));
  companies.sort((a, b) => b.hits - a.hits || a.company.localeCompare(b.company));
  return { totalRequests: contacts.length, trackerRequests: hits.length, companies, updatedAt: now.toISOString() };
}
