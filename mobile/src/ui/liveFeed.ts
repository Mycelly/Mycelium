import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { fetchContacts } from '../capture';
import { mockContacts } from '../mocks';
import type { Contact } from '../types';
import { usePrefs } from './prefs';

const EVERY_MS = 5_000;
const MAX_DELAY_MS = 60_000;
// The log can get an entry a little late; ask again for the last 30 s and drop what we already have.
const OVERLAP_MS = 30_000;
const MAX_ROWS = 200;
/** On open, show the lookups of the last 15 minutes at once; new ones then arrive on top. */
export const RECENT_MIN = 15;

export interface Feed {
  running: boolean;
  demo: boolean;
  /** Start of the window: RECENT_MIN minutes before Live opened. Counts cover startedAt..now. */
  startedAt: number | null;
  rows: Contact[];
  total: number;
  trackers: number;
  companies: number;
  checkedAt: number | null;
  error?: string;
  retryInSec?: number;
}

const IDLE: Feed = { running: false, demo: false, startedAt: null, rows: [], total: 0, trackers: 0, companies: 0, checkedAt: null };

const key = (c: Contact) => `${c.timestamp}|${c.domain}|${c.status}`;
const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong reading your lookups.');

/** Polls the live source (Mycelium server or NextDNS) every 5 s for lookups newer than the last one. Catches up when the app returns, backs off on errors. */
export function useLiveFeed() {
  const { demo, config } = usePrefs();
  const [feed, setFeed] = useState<Feed>(IDLE);
  const sourceKey = demo ? 'demo' : config ? `${config.profileId}` : '';
  const r = useRef({
    gen: 0,
    timer: null as ReturnType<typeof setTimeout> | null,
    busy: false,
    startMs: 0,
    newestMs: 0,
    seen: new Map<string, number>(),
    companies: new Set<string>(),
    fails: 0,
    demoIdx: 0,
    /** Source the current list belongs to; a different source starts a new list. */
    source: '',
  });

  const clearTimer = () => {
    if (r.current.timer) clearTimeout(r.current.timer);
    r.current.timer = null;
  };

  const nextDemo = (): Contact[] => {
    const s = r.current;
    if (s.demoIdx === 0) {
      // First demo read: a few recent rows spread over the last minutes, like a real catch-up.
      const out = mockContacts.slice(0, 12).map((c, i) => ({ ...c, timestamp: new Date(Date.now() - (i + 1) * 47_000).toISOString() }));
      s.demoIdx = 12;
      return out;
    }
    const now = new Date().toISOString();
    const n = 1 + (s.demoIdx % 2);
    const out: Contact[] = [];
    for (let i = 0; i < n; i++) out.push({ ...mockContacts[s.demoIdx++ % mockContacts.length], timestamp: now });
    return out;
  };

  const tick = useCallback(
    async (gen: number) => {
      const s = r.current;
      if (s.busy || gen !== s.gen) return;
      s.busy = true;
      clearTimer();
      let delay = EVERY_MS;
      try {
        const since = new Date(Math.max(s.startMs, s.newestMs - OVERLAP_MS)).toISOString();
        const got = demo ? nextDemo() : config ? await fetchContacts(config, since) : [];
        if (gen !== s.gen) return;

        const fresh: Contact[] = [];
        for (const c of got) {
          const ms = Date.parse(c.timestamp);
          if (!(ms >= s.startMs) || s.seen.has(key(c))) continue;
          s.seen.set(key(c), ms);
          fresh.push(c);
          if (ms > s.newestMs) s.newestMs = ms;
          if (c.company) s.companies.add(c.company);
        }
        for (const [k, ms] of s.seen) if (ms < s.newestMs - 2 * OVERLAP_MS) s.seen.delete(k);
        fresh.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));

        s.fails = 0;
        const trackers = fresh.filter((c) => c.company).length;
        setFeed((f) => ({
          ...f,
          rows: [...fresh, ...f.rows].slice(0, MAX_ROWS),
          total: f.total + fresh.length,
          trackers: f.trackers + trackers,
          companies: s.companies.size,
          checkedAt: Date.now(),
          error: undefined,
          retryInSec: undefined,
        }));
      } catch (e) {
        if (gen !== s.gen) return;
        s.fails += 1;
        delay = Math.min(EVERY_MS * 2 ** s.fails, MAX_DELAY_MS);
        setFeed((f) => ({ ...f, checkedAt: Date.now(), error: message(e), retryInSec: delay / 1000 }));
      } finally {
        s.busy = false;
      }
      if (gen === s.gen) s.timer = setTimeout(() => void tick(gen), delay);
    },
    [demo, config],
  );

  const stop = useCallback(() => {
    r.current.gen += 1;
    clearTimer();
    setFeed((f) => ({ ...f, running: false, retryInSec: undefined }));
  }, []);

  const start = useCallback(() => {
    const s = r.current;
    const gen = ++s.gen;
    clearTimer();
    s.busy = false;
    s.startMs = Date.now() - RECENT_MIN * 60_000;
    s.newestMs = 0;
    s.seen.clear();
    s.companies.clear();
    s.fails = 0;
    s.demoIdx = 0;
    s.source = sourceKey;
    setFeed({ ...IDLE, running: true, demo, startedAt: s.startMs });
    void tick(gen);
  }, [demo, tick, sourceKey]);

  /** Continue after a pause: keeps the list and counts and fetches everything since the newest entry. */
  const resume = useCallback(() => {
    const s = r.current;
    if (!s.startMs || s.source !== sourceKey) return start();
    const gen = ++s.gen;
    clearTimer();
    s.busy = false;
    s.fails = 0;
    setFeed((f) => ({ ...f, running: true, error: undefined, retryInSec: undefined }));
    void tick(gen);
  }, [start, tick, sourceKey]);

  // Back from another app: check right away; everything since the last entry comes in at once.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      const s = r.current;
      if (st === 'active' && s.timer) void tick(s.gen);
    });
    return () => sub.remove();
  }, [tick]);

  // Source changed (demo toggled, key replaced) or screen closed: stop.
  useEffect(() => stop, [demo, config, stop]);

  return { feed, start, stop, resume, canRun: demo || !!config };
}
