// Route A, own server (server/ in this repo): DNS-over-HTTPS on Cloudflare Workers, logs read with a secret.
// Never put the secret in an error message.
import type { CaptureConfig, Contact } from '../types';
import { toContact } from './nextdns';

/** Set after `wrangler deploy`. Public URL, not a secret. */
export const MYCELIUM_SERVER = 'https://mycelium-dns.mycelium-server.workers.dev';

const ID_RE = /^[a-z2-7]{24}$/;
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;
const TIMEOUT_MS = 15_000;

/** A Mycelium config has the server id (24 chars) as profileId and the secret as apiKey. NextDNS IDs are 6 chars. */
export const isMyceliumConfig = (c: CaptureConfig) => ID_RE.test(c.profileId.trim());
export const myceliumProfileUrl = (id: string) => `${MYCELIUM_SERVER}/profile/${id}`;
/** Install page: Download profile button + the steps below. Open and share this one. */
export const myceliumInstallUrl = (id: string) => `${MYCELIUM_SERVER}/install/${id}`;

/** Same steps as the server's /install/<id> page (a test keeps them equal). */
export const INSTALL_STEPS = [
  'Tap Download profile, then Allow.',
  'Tap Close.',
  'Open the Settings app.',
  'Tap Profile Downloaded, near the top.',
  'Tap Install, enter your passcode, then tap Install again. "Not Signed" in red is expected: this profile is not signed.',
  'Return to Mycelium.',
];

type LogsResponse = { id?: string; data?: { timestamp: string; domain: string; status?: string }[]; meta?: { cursor?: string | null }; error?: string };
type BlocksResponse = { id?: string; data?: string[]; error?: string };

type Opts = { fetchImpl?: typeof fetch; base?: string };

async function call(path: string, init: RequestInit, { fetchImpl = fetch, base = MYCELIUM_SERVER }: Opts): Promise<Response> {
  if (!base) throw new Error('The Mycelium server is not set up in this version of the app. Use NextDNS for now.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetchImpl(`${base}${path}`, { ...init, signal: ctrl.signal });
  } catch {
    throw new Error(ctrl.signal.aborted ? 'The Mycelium server did not answer in time.' : 'Could not reach the Mycelium server. Check the internet connection.');
  } finally {
    clearTimeout(timer);
  }
}

/** New secret + id. The server derives the id from the secret and keeps neither. */
export async function createMyceliumSecret(opts: Opts = {}): Promise<{ id: string; secret: string }> {
  const res = await call('/new', { method: 'POST' }, opts);
  const body = (await res.json().catch(() => ({}))) as { id?: string; secret?: string };
  if (!res.ok || !body.id || !body.secret || !ID_RE.test(body.id)) throw new Error(`The Mycelium server could not create a new ID (error ${res.status}).`);
  return { id: body.id, secret: body.secret };
}

/** Newest first. `since`: ISO date or relative like "-24h" (default). Same shape as NextDNS contacts. */
export async function fetchMyceliumContacts(config: CaptureConfig, since = '-24h', opts: Opts = {}): Promise<Contact[]> {
  const id = config.profileId.trim();
  const secret = config.apiKey.trim();
  if (!id || !secret) throw new Error('Create your Mycelium ID in Setup first.');
  const out: Contact[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = new URLSearchParams({ since, limit: String(PAGE_SIZE), ...(cursor ? { cursor } : {}) });
    const res = await call(`/logs?${q}`, { headers: { Authorization: `Bearer ${secret}` } }, opts);
    if (res.status === 401) throw new Error('The Mycelium server rejected the saved secret. Open Setup and reset.');
    const body = (await res.json().catch(() => ({}))) as LogsResponse;
    if (!res.ok) throw new Error(res.status === 503 ? 'The Mycelium server cannot read its storage right now. Try again later.' : `Mycelium server error ${res.status}.`);
    if (body.id !== id) throw new Error('The saved secret does not match the saved ID. Open Setup and reset.');
    for (const e of body.data ?? []) if (e?.domain && e.timestamp) out.push(toContact(e));
    cursor = body.meta?.cursor;
    if (!cursor) break;
  }
  return out;
}

/** Block list call with the secret. Plain errors, never the secret. */
async function blocksCall(config: CaptureConfig, method: 'GET' | 'POST' | 'DELETE', path: string, opts: Opts, body?: unknown): Promise<BlocksResponse> {
  const secret = config.apiKey.trim();
  if (!config.profileId.trim() || !secret) throw new Error('Create your Mycelium ID in Setup first.');
  const headers: Record<string, string> = { Authorization: `Bearer ${secret}` };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await call(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, opts);
  if (res.status === 401) throw new Error('The Mycelium server rejected the saved secret. Open Setup and reset.');
  const out = (await res.json().catch(() => ({}))) as BlocksResponse & { limit?: number };
  if (res.ok) {
    if (out.id !== config.profileId.trim()) throw new Error('The saved secret does not match the saved ID. Open Setup and reset.');
    return out;
  }
  if (out.error === 'own server') throw new Error('This domain runs the Mycelium server, so it cannot be blocked.');
  if (out.error === 'list full') throw new Error(`Your block list is full (${out.limit ?? 500} domains). Unblock some first.`);
  if (out.error === 'bad domain') throw new Error('This is not a domain that can be blocked.');
  if (res.status === 503) throw new Error('The Mycelium server cannot read its storage right now. Try again later.');
  throw new Error(`Mycelium server error ${res.status}.`);
}

/** Domains on this ID's block list. Each covers its subdomains. */
export async function fetchMyceliumBlocked(config: CaptureConfig, opts: Opts = {}): Promise<string[]> {
  return (await blocksCall(config, 'GET', '/blocks', opts)).data ?? [];
}

export async function blockMyceliumDomain(config: CaptureConfig, domain: string, opts: Opts = {}): Promise<void> {
  await blocksCall(config, 'POST', '/blocks', opts, { domain });
}

export async function unblockMyceliumDomain(config: CaptureConfig, domain: string, opts: Opts = {}): Promise<void> {
  await blocksCall(config, 'DELETE', `/blocks/${encodeURIComponent(domain)}`, opts);
}
