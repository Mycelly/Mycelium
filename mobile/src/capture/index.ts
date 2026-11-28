// Owner: koiafk (since the role swap). Capture API used by the screens.
import { mockConfig, mockContacts } from '../mocks';
import type { CaptureConfig, Contact } from '../types';
import { fetchNextDnsContacts } from './nextdns';
import { parsePrivacyReport } from './privacyReport';
import { fetchMyceliumContacts, isMyceliumConfig } from './server';

export { summarize } from './summarize';
export { createMyceliumSecret, isMyceliumConfig, MYCELIUM_SERVER, myceliumProfileUrl } from './server';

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
    return 'Your domain lookups go to the Mycelium server, which runs on Cloudflare. Both see every domain your phone looks up, and Cloudflare sees your IP address when the phone connects. The server keeps only the time and the domain, for 24 hours, and does not store your IP address. It does not know which app made each lookup. While this DNS profile is on, lookups from devices using the phone\'s Personal Hotspot can be included, and we can\'t tell which device made them.';
  if (s === 'nextdns')
    return 'Your domain lookups go through NextDNS so we can show them here. NextDNS receives every domain your phone looks up. It does not tell us which app made each lookup.';
  return 'Demo data. Nothing leaves this phone.';
}

/** Route A: own server (Mycelium config) or NextDNS logs, newest first. No app names. `mockConfig` returns demo data (label it). */
export async function fetchContacts(config: CaptureConfig, since?: string): Promise<Contact[]> {
  if (config === mockConfig) return mockContacts;
  return isMyceliumConfig(config) ? fetchMyceliumContacts(config, since) : fetchNextDnsContacts(config, since);
}

/** Route B: iOS App Privacy Report (.ndjson text). Has app names (bundle IDs). Throws if not a report. */
export function importPrivacyReport(text: string): Contact[] {
  return parsePrivacyReport(text);
}
