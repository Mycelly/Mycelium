// App check: the lookups made while the user uses one app. DNS does not say which app asked, so this is a time
// window, not proof. Domains already looked up in the 2 minutes before Start are marked "seen before".
import { mockConfig } from '../mocks';
import type { CaptureConfig, Contact } from '../types';
import { fetchContacts } from './index';

/** Look-back before Start: what the phone looks up anyway. Read from the same log, so nobody has to wait. */
export const BASELINE_MS = 2 * 60_000;

export interface AppCheckDomain {
  domain: string;
  hits: number;
  refused: number;
  /** Also looked up in the 2 minutes before Start, so probably not (only) this app. */
  before: boolean;
}

export interface AppCheckCompany {
  company: string;
  category: string;
  hits: number;
  refused: number;
  /** At least one of its domains was not looked up in the 2 minutes before Start. */
  fresh: boolean;
  domains: AppCheckDomain[];
}

export interface AppCheckResult {
  id: string;
  app: string;
  startedAt: string;
  endedAt: string;
  lookups: number;
  trackerLookups: number;
  refused: number;
  /** Companies with at least one domain not seen before Start. */
  freshCompanies: number;
  companies: AppCheckCompany[];
}

/** Pure: groups the tracker lookups between start and end (inclusive), marking those also seen in the look-back. */
export function summarizeAppCheck(app: string, startedAt: string, endedAt: string, contacts: Contact[]): AppCheckResult {
  const start = Date.parse(startedAt);
  const end = Date.parse(endedAt);
  const during: Contact[] = [];
  const beforeSet = new Set<string>();
  for (const c of contacts) {
    const t = Date.parse(c.timestamp);
    if (Number.isNaN(t)) continue;
    if (t >= start && t <= end) during.push(c);
    else if (t >= start - BASELINE_MS && t < start) beforeSet.add(c.domain.toLowerCase());
  }
  const byCompany = new Map<string, { category: string; domains: Map<string, AppCheckDomain> }>();
  let trackerLookups = 0;
  let refused = 0;
  for (const c of during) {
    if (!c.company) continue;
    trackerLookups++;
    const blocked = c.status === 'blocked' ? 1 : 0;
    refused += blocked;
    const domain = c.domain.toLowerCase();
    const entry = byCompany.get(c.company) ?? { category: c.category ?? 'unknown', domains: new Map() };
    byCompany.set(c.company, entry);
    const d = entry.domains.get(domain) ?? { domain, hits: 0, refused: 0, before: beforeSet.has(domain) };
    d.hits++;
    d.refused += blocked;
    entry.domains.set(domain, d);
  }
  const companies: AppCheckCompany[] = [...byCompany].map(([company, { category, domains }]) => {
    const list = [...domains.values()].sort((a, b) => Number(a.before) - Number(b.before) || b.hits - a.hits || a.domain.localeCompare(b.domain));
    return {
      company,
      category,
      hits: list.reduce((n, d) => n + d.hits, 0),
      refused: list.reduce((n, d) => n + d.refused, 0),
      fresh: list.some((d) => !d.before),
      domains: list,
    };
  });
  companies.sort((a, b) => Number(b.fresh) - Number(a.fresh) || b.hits - a.hits || a.company.localeCompare(b.company));
  return {
    id: `${start}`,
    app: app.trim() || 'App',
    startedAt: new Date(start).toISOString(),
    endedAt: new Date(end).toISOString(),
    lookups: during.length,
    trackerLookups,
    refused,
    freshCompanies: companies.filter((c) => c.fresh).length,
    companies,
  };
}

/** Reads the window plus the look-back from the live source and summarizes it. Demo data has no time window. */
export async function runAppCheck(config: CaptureConfig, app: string, startedAt: string, endedAt: string): Promise<AppCheckResult> {
  if (config === mockConfig) throw new Error('App check needs monitoring on this phone. Demo data has no real lookups.');
  if (!(Date.parse(endedAt) > Date.parse(startedAt))) throw new Error('Stop the check after you started it.');
  const since = new Date(Date.parse(startedAt) - BASELINE_MS).toISOString();
  return summarizeAppCheck(app, startedAt, endedAt, await fetchContacts(config, since));
}

/** The plain-language limit shown with every result. */
export const APP_CHECK_NOTICE =
  'This shows lookups made while you used the app. DNS does not say which app made a lookup, so other apps, the system and devices on your Personal Hotspot can be mixed in. Domains also looked up in the 2 minutes before you started are marked "seen before".';
