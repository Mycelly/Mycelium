// Route B: iOS App Privacy Report (Settings > Privacy & Security > App Privacy Report > Save App Activity).
// One JSON object per line. We use `networkActivity` rows: domain, bundleID, hits, timeStamp (last seen).
import type { Contact } from '../types';
import { matchTracker, normalizeDomain, TRACKER_CATEGORIES } from './trackers';

type NetworkActivity = { type: 'networkActivity'; domain?: unknown; bundleID?: unknown; hits?: unknown; timeStamp?: unknown };

export const MAX_HITS_PER_ROW = 10_000;

/** One Contact per hit (a row with hits: 3 gives 3 contacts), newest first. Throws if the text is not a report. */
export function parsePrivacyReport(text: string): Contact[] {
  const out: Contact[] = [];
  let recognized = 0;
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row: { type?: unknown };
    try { row = JSON.parse(line); } catch { continue; }
    if (row?.type === 'access') { recognized++; continue; }
    if (row?.type !== 'networkActivity') continue;
    recognized++;
    const r = row as NetworkActivity;
    if (typeof r.domain !== 'string' || typeof r.timeStamp !== 'string') continue;
    const time = new Date(r.timeStamp);
    if (Number.isNaN(time.getTime())) continue;
    const domain = normalizeDomain(r.domain);
    if (!domain) continue;
    const m = matchTracker(domain);
    const tracker = m && TRACKER_CATEGORIES.has(m.category) ? m : null;
    const contact: Contact = { domain, company: tracker?.company ?? null, category: tracker?.category ?? null, timestamp: time.toISOString(), status: 'default' };
    if (typeof r.bundleID === 'string' && r.bundleID) contact.app = r.bundleID;
    // A damaged file can claim billions of hits; cap one row so the app never hangs building contacts.
    const hits = typeof r.hits === 'number' && Number.isFinite(r.hits) && r.hits >= 1 ? Math.min(MAX_HITS_PER_ROW, Math.floor(r.hits)) : 1;
    for (let i = 0; i < hits; i++) out.push({ ...contact });
  }
  if (recognized === 0) throw new Error('This file does not look like an App Privacy Report (.ndjson).');
  return out.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}
