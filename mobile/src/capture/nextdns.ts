// Route A: NextDNS logs. https://nextdns.github.io/api — GET /profiles/:profile/logs, header X-Api-Key.
// Never put the API key in an error message.
import type { CaptureConfig, Contact } from '../types';
import { matchTracker, normalizeDomain, TRACKER_CATEGORIES } from './trackers';

const API = 'https://api.nextdns.io';
const PAGE_SIZE = 1000; // API max
const MAX_PAGES = 10;
const TIMEOUT_MS = 15_000;
const STATUSES = new Set<Contact['status']>(['default', 'allowed', 'blocked', 'error']);

export type NextDnsLogEntry = { timestamp: string; domain: string; status?: string };
type LogsResponse = {
  data?: NextDnsLogEntry[];
  meta?: { pagination?: { cursor?: string | null } };
  errors?: { code?: string; detail?: string; source?: { parameter?: string } }[];
};

export function toContact(e: NextDnsLogEntry): Contact {
  const m = matchTracker(e.domain);
  const tracker = m && TRACKER_CATEGORIES.has(m.category) ? m : null;
  const status = STATUSES.has(e.status as Contact['status']) ? (e.status as Contact['status']) : 'default';
  return { domain: normalizeDomain(e.domain), company: tracker?.company ?? null, category: tracker?.category ?? null, timestamp: e.timestamp, status };
}

async function getPage(config: CaptureConfig, params: Record<string, string>, fetchImpl: typeof fetch): Promise<LogsResponse> {
  const url = `${API}/profiles/${encodeURIComponent(config.profileId.trim())}/logs?${new URLSearchParams(params)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchImpl(url, { headers: { 'X-Api-Key': config.apiKey.trim() }, signal: ctrl.signal });
  } catch {
    throw new Error(ctrl.signal.aborted ? 'NextDNS did not answer in time.' : 'Could not reach NextDNS. Check the internet connection.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) throw new Error('NextDNS rejected the API key.');
  if (res.status === 404) throw new Error('NextDNS profile not found. Check the profile ID.');
  const body = (await res.json().catch(() => ({}))) as LogsResponse;
  if (!res.ok || body.errors?.length) {
    const detail = body.errors?.map((e) => e.source?.parameter ?? e.code ?? 'error').join(', ');
    throw new Error(`NextDNS error ${res.status}${detail ? ` (${detail})` : ''}.`);
  }
  return body;
}

/** Newest first. `since`: ISO date or relative like "-24h" (default). */
export async function fetchNextDnsContacts(config: CaptureConfig, since = '-24h', fetchImpl: typeof fetch = fetch): Promise<Contact[]> {
  if (!config.profileId.trim() || !config.apiKey.trim()) throw new Error('Enter the NextDNS profile ID and API key.');
  const base = { from: since, limit: String(PAGE_SIZE), sort: 'desc' };
  const out: Contact[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await getPage(config, cursor ? { ...base, cursor } : base, fetchImpl);
    for (const e of body.data ?? []) if (e?.domain && e.timestamp) out.push(toContact(e));
    cursor = body.meta?.pagination?.cursor;
    if (!cursor) break;
  }
  return out;
}
