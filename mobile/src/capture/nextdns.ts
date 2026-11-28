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

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** One NextDNS API call under /profiles/:id. Errors are plain and never contain the key. */
async function request<T extends { errors?: LogsResponse['errors'] }>(
  config: CaptureConfig,
  method: Method,
  path: string,
  fetchImpl: typeof fetch,
  body?: unknown,
): Promise<T> {
  const url = `${API}/profiles/${encodeURIComponent(config.profileId.trim())}${path}`;
  const headers: Record<string, string> = { 'X-Api-Key': config.apiKey.trim() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchImpl(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl.signal });
  } catch {
    throw new Error(ctrl.signal.aborted ? 'NextDNS did not answer in time.' : 'Could not reach NextDNS. Check the internet connection.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) throw new Error('NextDNS rejected the API key.');
  if (res.status === 404) throw new Error('NextDNS profile not found. Check the profile ID.');
  const out = (await res.json().catch(() => ({}))) as T;
  // NextDNS can answer 200 with an errors array, so check both.
  if (!res.ok || out.errors?.length) {
    const detail = out.errors?.map((e) => e.source?.parameter ?? e.code ?? 'error').join(', ');
    throw new Error(`NextDNS error ${res.status}${detail ? ` (${detail})` : ''}.`);
  }
  return out;
}

const getPage = (config: CaptureConfig, params: Record<string, string>, fetchImpl: typeof fetch) =>
  request<LogsResponse>(config, 'GET', `/logs?${new URLSearchParams(params)}`, fetchImpl);

type DenylistResponse = { data?: { id?: string; active?: boolean }[]; errors?: LogsResponse['errors'] };

async function denylist(config: CaptureConfig, fetchImpl: typeof fetch) {
  return ((await request<DenylistResponse>(config, 'GET', '/denylist', fetchImpl)).data ?? []).filter((e): e is { id: string; active?: boolean } => !!e?.id);
}

/** Active denylist entries. NextDNS applies each to the domain and all its subdomains. */
export async function fetchNextDnsBlocked(config: CaptureConfig, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  return (await denylist(config, fetchImpl)).filter((e) => e.active !== false).map((e) => e.id);
}

export async function blockNextDnsDomain(config: CaptureConfig, domain: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  try {
    await request(config, 'POST', '/denylist', fetchImpl, { id: domain, active: true });
  } catch (e) {
    // Duplicate adds are not documented: if it is already there, make sure it is active.
    const entry = (await denylist(config, fetchImpl).catch(() => [])).find((x) => x.id === domain);
    if (!entry) throw e;
    if (entry.active === false) await request(config, 'PATCH', `/denylist/${encodeURIComponent(domain)}`, fetchImpl, { active: true });
  }
}

export async function unblockNextDnsDomain(config: CaptureConfig, domain: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  try {
    await request(config, 'DELETE', `/denylist/${encodeURIComponent(domain)}`, fetchImpl);
  } catch (e) {
    // 404 can mean "not on the list": fine if the profile itself is readable and the domain is gone.
    if ((await denylist(config, fetchImpl)).some((x) => x.id === domain)) throw e;
  }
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
