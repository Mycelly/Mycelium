// Jetson brain client (tools/brain): build the snapshot, call /analyze, /explain and /ask, keep the address.
// No React here (tested with node --test). Web test mode stores the address in localStorage (secureStore.web.ts).
import * as SecureStore from '../secureStore';
import { currentDevice } from './deviceSelection';
import type { PermissionAccess } from '../capture/privacyReport';
import type { Contact } from '../types';

export type Severity = 'high' | 'medium' | 'low';
export interface BrainFinding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  evidence?: string[];
  fix?: string[];
  action?: { type: 'block'; domains: string[] } | null;
  [k: string]: unknown;
}
export interface BrainReply { summary: string; findings: BrainFinding[]; ai: boolean; model: string; generatedAt: string }
export type ExplainKind = 'why' | 'fix';
export interface ExplainReply { kind: ExplainKind; text: string[]; ai: boolean }
export interface AskReply { answer: string; ai: boolean }
export const ASK_CHIPS = ['What happened last night?', 'Which app tracks me most?', 'What should I block first?'] as const;
export const MAX_QUESTION = 300;

export interface Snapshot {
  device: string;
  window: string;
  lookups: { domain: string; company: string | null; category: string | null; timestamp: string; status: string; app?: string; hour?: string }[];
  apps: { app: string; domains: string[]; hits: number }[];
  access: { app: string; permission: string; timestamp: string; hour?: string }[];
  blocked: string[];
  /** Phone's offset from UTC in minutes, so the brain writes times in the phone's local time. */
  utcOffsetMinutes: number;
}

export const BRAIN_LABEL = 'Written by the local AI on your Jetson';
export const MAX_LOOKUPS = 3000;
const TIMEOUT_MS = 20_000;
const KEY = 'brainUrl';

/** "192.168.55.1:8787" -> "http://192.168.55.1:8787". Empty or not a URL -> null. */
export function normalizeUrl(raw: string): string | null {
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  try {
    const u = new URL(s);
    return u.hostname ? `${u.protocol}//${u.host}` : null;
  } catch {
    return null;
  }
}

/** Imported App Privacy Report: its network rows (with app) and permission uses. */
export interface ReportData { contacts: Contact[]; access: PermissionAccess[] }

/**
 * Live lookups (no app) + the imported report's rows (with app), newest MAX_LOOKUPS. Apps and access only from the
 * report. now sets the time zone offset (tests).
 */
export function buildSnapshot(
  contacts: Contact[],
  { demo, blocked = [], report, now = new Date() }: { demo: boolean; blocked?: string[]; report?: ReportData | null; now?: Date },
): Snapshot {
  const all = [...contacts, ...(report?.contacts ?? [])];
  const newest = [...all].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, MAX_LOOKUPS);
  const apps = new Map<string, { domains: Set<string>; hits: number }>();
  for (const c of all) {
    if (!c.app) continue;
    const a = apps.get(c.app) ?? { domains: new Set<string>(), hits: 0 };
    a.domains.add(c.domain);
    a.hits++;
    apps.set(c.app, a);
  }
  return {
    // Device shown on Home (S3). Demo data is always sent under a "Demo" name.
    device: demo && !currentDevice().name.startsWith('Demo') ? 'Demo phone' : currentDevice().name,
    window: '24h',
    lookups: newest.map((c) => ({ domain: c.domain, company: c.company, category: c.category, timestamp: c.timestamp, status: c.status, ...(c.app ? { app: c.app } : {}) })),
    apps: [...apps].map(([app, a]) => ({ app, domains: [...a.domains], hits: a.hits })),
    access: (report?.access ?? []).map((a) => ({ app: a.app, permission: a.permission, timestamp: a.timestamp })),
    blocked: demo ? [] : blocked,
    utcOffsetMinutes: -now.getTimezoneOffset(),
  };
}

const order: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
export const sortFindings = (f: BrainFinding[]) => [...f].sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));

/** Block action only for a live source that can block; demo never blocks. */
export const blockDomainsOf = (f: BrainFinding, canBlock: boolean): string[] =>
  canBlock && f.action?.type === 'block' ? f.action.domains.filter((d) => typeof d === 'string' && d) : [];

type Fetch = typeof fetch;

async function post(base: string, path: string, body: unknown, f: Fetch): Promise<Record<string, unknown>> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await f(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
  } catch (e) {
    throw new Error(
      (e as Error)?.name === 'AbortError'
        ? `The Jetson at ${base} did not answer within ${TIMEOUT_MS / 1000} s.`
        : `Could not reach the Jetson at ${base}. Check it is on, on the same network, and the brain is running.`,
    );
  } finally {
    clearTimeout(timer);
  }
  let json: Record<string, unknown>;
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error(`The Jetson at ${base} sent an answer that is not JSON (HTTP ${res.status}).`);
  }
  if (!res.ok) throw new Error(`The Jetson brain said: ${typeof json.error === 'string' ? json.error : `HTTP ${res.status}`}`);
  return json;
}

export async function analyzeSnapshot(base: string, snap: Snapshot, f: Fetch = fetch): Promise<BrainReply> {
  const j = await post(base, '/analyze', snap, f);
  if (typeof j.summary !== 'string' || !Array.isArray(j.findings)) throw new Error('The Jetson brain sent an unexpected answer.');
  return {
    summary: j.summary,
    findings: sortFindings(j.findings as BrainFinding[]),
    ai: j.ai === true,
    model: typeof j.model === 'string' ? j.model : '',
    generatedAt: typeof j.generatedAt === 'string' ? j.generatedAt : new Date().toISOString(),
  };
}

export async function explainFinding(base: string, finding: BrainFinding, kind: ExplainKind, f: Fetch = fetch): Promise<ExplainReply> {
  const j = await post(base, '/explain', { finding, kind }, f);
  const v = j[kind];
  const text = typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  if (!text.length) throw new Error('The Jetson brain sent an empty answer.');
  return { kind, text, ai: j.ai === true };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Phone local "HH:MM" of an ISO timestamp, or undefined. */
export function localHour(ts: string): string | undefined {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? undefined : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Snapshot + each lookup/access hour in phone local time, so the brain can answer night and time questions. */
export const withHours = (snap: Snapshot): Snapshot => ({
  ...snap,
  lookups: snap.lookups.map((l) => ({ ...l, hour: localHour(l.timestamp) })),
  access: snap.access.map((a) => ({ ...a, hour: localHour(a.timestamp) })),
});

export async function askBrain(base: string, question: string, snap: Snapshot, f: Fetch = fetch): Promise<AskReply> {
  const q = question.trim().slice(0, MAX_QUESTION);
  if (!q) throw new Error('Type a question first.');
  const j = await post(base, '/ask', { question: q, snapshot: withHours(snap) }, f);
  if (typeof j.answer !== 'string' || !j.answer.trim()) throw new Error('The Jetson brain sent an empty answer.');
  return { answer: j.answer, ai: j.ai === true };
}

// Saved address, shared by Settings and Home.
const listeners = new Set<(url: string | null) => void>();
export const loadBrainUrl = async (): Promise<string | null> => normalizeUrl((await SecureStore.getItemAsync(KEY).catch(() => null)) ?? '');
export async function saveBrainUrl(raw: string): Promise<string | null> {
  const url = normalizeUrl(raw);
  if (url) await SecureStore.setItemAsync(KEY, url);
  else await SecureStore.deleteItemAsync(KEY);
  listeners.forEach((l) => l(url));
  return url;
}
export function onBrainUrl(l: (url: string | null) => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}
