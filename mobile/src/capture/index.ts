// Owner: koiafk (since the role swap). Capture API used by the screens.
import { mockConfig, mockContacts } from '../mocks';
import type { CaptureConfig, Contact } from '../types';
import { blockNextDnsDomain, fetchNextDnsBlocked, fetchNextDnsContacts, unblockNextDnsDomain } from './nextdns';
import { parsePrivacyReport } from './privacyReport';
import { blockMyceliumDomain, fetchMyceliumBlocked, fetchMyceliumContacts, isMyceliumConfig, unblockMyceliumDomain } from './server';
import { normalizeDomain } from './trackers';

export { summarize } from './summarize';
export {
  allowDomain, checkMyceliumProfile, createMyceliumSecret, fetchShield, INSTALL_STEPS, isMyceliumConfig, MYCELIUM_SERVER, myceliumInstallUrl, myceliumProfileUrl,
  parseRecoveryKey, type ProfileCheck, setShield, type Shield, unallowDomain,
} from './server';

export type CaptureSource = 'demo' | 'mycelium' | 'nextdns';

export function captureSource(config: CaptureConfig): CaptureSource {
  if (config === mockConfig) return 'demo';
  return isMyceliumConfig(config) ? 'mycelium' : 'nextdns';
}

/** Short name for UI text: "Live from …", "Could not reach …". */
export const sourceName = (s: CaptureSource) => (s === 'mycelium' ? 'the Mycelium server' : s === 'nextdns' ? 'NextDNS' : 'demo data');

/** Who receives the lookups. Show wherever live data is shown. */
export function captureNotice(s: CaptureSource): string {
  if (s === 'mycelium')
    return 'Your domain lookups go to the Mycelium server, which runs on Cloudflare. Both see every domain your phone looks up, and Cloudflare sees your IP address when the phone connects. The server keeps only the time, the domain and whether it was blocked, deletes them after 24 hours, and does not store your IP address. Your block list is kept until you unblock the domains or reset the ID. It does not know which app made each lookup. While this DNS profile is on, lookups from devices using the phone\'s Personal Hotspot can be included, and we can\'t tell which device made them.';
  if (s === 'nextdns')
    return 'Your domain lookups go through NextDNS so we can show them here. NextDNS receives every domain your phone looks up. It does not tell us which app made each lookup.';
  return 'Demo data. Nothing leaves this phone unless you tap Analyze or Ask with a Jetson address set.';
}

/** Shown in Setup and Live (Mycelium server). Apple's DNS profile has no setting to keep hotspot devices out. */
export const HOTSPOT_NOTICE = "Devices on this iPhone's hotspot can use this DNS too. Their lookups may appear here.";

/** Route A: own server (Mycelium config) or NextDNS logs, newest first. No app names. `mockConfig` returns demo data (label it). */
export async function fetchContacts(config: CaptureConfig, since?: string): Promise<Contact[]> {
  if (config === mockConfig) return mockContacts;
  return isMyceliumConfig(config) ? fetchMyceliumContacts(config, since) : fetchNextDnsContacts(config, since);
}

/** Live sources can block. Demo cannot (never fake a block). */
export const canBlock = (source: CaptureSource | null): boolean => source === 'mycelium' || source === 'nextdns';

/** Block known trackers (Shield) and Allow exceptions exist only on the Mycelium server. */
export const canShield = (source: CaptureSource | null): boolean => source === 'mycelium';

const DOMAIN_RE = /^(?=.{1,253}$)[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)+$/;

function blockTarget(config: CaptureConfig, domain: string): string {
  if (config === mockConfig) throw new Error('Demo data: nothing can be blocked.');
  const d = normalizeDomain(domain);
  if (!DOMAIN_RE.test(d)) throw new Error('This is not a domain that can be blocked.');
  return d;
}

/** Domains on the block list (each also covers its subdomains). Errors are plain text without the key or secret. */
export async function fetchBlocked(config: CaptureConfig): Promise<string[]> {
  if (config === mockConfig) throw new Error('Demo data: nothing can be blocked.');
  return isMyceliumConfig(config) ? fetchMyceliumBlocked(config) : fetchNextDnsBlocked(config);
}

/**
 * Adds the domain (and its subdomains). Mycelium server: new lookups get a blocked answer within about 5 s, and
 * tracker answers are cached by the phone for at most 10 s. Connections an app already has open keep working.
 */
export async function blockDomain(config: CaptureConfig, domain: string): Promise<void> {
  const d = blockTarget(config, domain);
  return isMyceliumConfig(config) ? blockMyceliumDomain(config, d) : blockNextDnsDomain(config, d);
}

export async function unblockDomain(config: CaptureConfig, domain: string): Promise<void> {
  const d = blockTarget(config, domain);
  return isMyceliumConfig(config) ? unblockMyceliumDomain(config, d) : unblockNextDnsDomain(config, d);
}

/** Route B: iOS App Privacy Report (.ndjson text). Has app names (bundle IDs). Throws if not a report. */
export function importPrivacyReport(text: string): Contact[] {
  return parsePrivacyReport(text);
}
