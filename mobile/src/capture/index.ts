// Owner: Luka. Capture API used by the screens.
import { mockConfig, mockContacts, mockReportContacts } from '../mocks';
import type { CaptureConfig, Contact } from '../types';
import { fetchNextDnsContacts } from './nextdns';

export { summarize } from './summarize';

/** Route A: NextDNS logs, newest first. No app names. Passing `mockConfig` returns demo data (label it). */
export async function fetchContacts(config: CaptureConfig, since?: string): Promise<Contact[]> {
  if (config === mockConfig) return mockContacts;
  return fetchNextDnsContacts(config, since);
}

/** Route B: iOS App Privacy Report (.ndjson text). Has app names. STUB until task 4. */
export function importPrivacyReport(text: string): Contact[] {
  void text;
  return mockReportContacts;
}
