// Route B: iOS App Privacy Report (Settings > Privacy & Security > App Privacy Report > Save App Activity).
// One JSON object per line. We use `networkActivity` rows: domain, bundleID, hits, timeStamp (last seen),
// and `access` rows: accessor.identifier (bundle ID), category (permission), kind, timeStamp.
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

/** One permission use from an `access` row. timestamp is ISO UTC. */
export interface PermissionAccess { app: string; permission: string; timestamp: string }

type AccessRow = { type: 'access'; accessor?: { identifier?: unknown }; category?: unknown; kind?: unknown; identifier?: unknown; timeStamp?: unknown };

/** Access rows -> one entry per use (intervalBegin, or intervalEnd without its begin), newest first. Throws like parsePrivacyReport. */
export function parsePrivacyAccess(text: string): PermissionAccess[] {
  const out: PermissionAccess[] = [];
  const begun = new Set<string>();
  const ends: { id: string; row: PermissionAccess }[] = [];
  let recognized = 0;
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row: { type?: unknown };
    try { row = JSON.parse(line); } catch { continue; }
    if (row?.type === 'networkActivity') { recognized++; continue; }
    if (row?.type !== 'access') continue;
    recognized++;
    const r = row as AccessRow;
    const app = r.accessor?.identifier;
    if (typeof app !== 'string' || !app || typeof r.category !== 'string' || !r.category || typeof r.timeStamp !== 'string') continue;
    const time = new Date(r.timeStamp);
    if (Number.isNaN(time.getTime())) continue;
    const entry = { app, permission: r.category, timestamp: time.toISOString() };
    const id = typeof r.identifier === 'string' ? r.identifier : '';
    if (r.kind === 'intervalEnd') ends.push({ id, row: entry });
    else { out.push(entry); if (id) begun.add(id); }
  }
  if (recognized === 0) throw new Error('This file does not look like an App Privacy Report (.ndjson).');
  for (const e of ends) if (!e.id || !begun.has(e.id)) out.push(e.row);
  return out.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export interface PermissionRow { permission: string; uses: number; last: string; apps: { app: string; uses: number }[] }

/** Permission uses grouped by permission (most uses first); apps by uses; last = newest timestamp. */
export function byPermission(access: PermissionAccess[]): PermissionRow[] {
  const m = new Map<string, { uses: number; last: string; apps: Map<string, number> }>();
  for (const a of access) {
    const r = m.get(a.permission) ?? { uses: 0, last: a.timestamp, apps: new Map<string, number>() };
    r.uses++;
    if (a.timestamp > r.last) r.last = a.timestamp;
    r.apps.set(a.app, (r.apps.get(a.app) ?? 0) + 1);
    m.set(a.permission, r);
  }
  return [...m].map(([permission, r]) => ({
    permission, uses: r.uses, last: r.last,
    apps: [...r.apps].map(([app, uses]) => ({ app, uses })).sort((a, b) => b.uses - a.uses || a.app.localeCompare(b.app)),
  })).sort((a, b) => b.uses - a.uses || a.permission.localeCompare(b.permission));
}
