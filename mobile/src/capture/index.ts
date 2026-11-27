// Owner: Luka. STUBS: return demo data until the real implementations land.
import { mockContacts, mockReportContacts, mockSummary } from '../mocks';
import type { CaptureConfig, Contact, Summary } from '../types';

/** Route A: NextDNS logs (GET https://api.nextdns.io/profiles/:profile/logs, header X-Api-Key). No app names. */
export async function fetchContacts(config: CaptureConfig, since?: string): Promise<Contact[]> {
  void config; void since;
  return mockContacts;
}

/** Group contacts by tracker company (matching as in engine Trackers.kt). */
export function summarize(contacts: Contact[]): Summary {
  void contacts;
  return mockSummary;
}

/** Route B: iOS App Privacy Report (.ndjson text). Has app names. */
export function importPrivacyReport(text: string): Contact[] {
  void text;
  return mockReportContacts;
}
