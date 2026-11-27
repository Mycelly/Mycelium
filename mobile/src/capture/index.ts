// Owner: Luka. Capture API used by the screens.
import { mockConfig, mockContacts } from '../mocks';
import type { CaptureConfig, Contact } from '../types';
import { fetchNextDnsContacts } from './nextdns';
import { parsePrivacyReport } from './privacyReport';

export { summarize } from './summarize';

/** Route A: NextDNS logs, newest first. No app names. Passing `mockConfig` returns demo data (label it). */
export async function fetchContacts(config: CaptureConfig, since?: string): Promise<Contact[]> {
  if (config === mockConfig) return mockContacts;
  return fetchNextDnsContacts(config, since);
}

/** Route B: iOS App Privacy Report (.ndjson text). Has app names (bundle IDs). Throws if not a report. */
export function importPrivacyReport(text: string): Contact[] {
  return parsePrivacyReport(text);
}
