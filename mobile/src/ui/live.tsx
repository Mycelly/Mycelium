import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { type CaptureSource, captureSource, fetchContacts, summarize } from '../capture';
import { mockContacts, mockSummary } from '../mocks';
import type { DataState } from './data';
import { usePrefs } from './prefs';

interface Data { state: DataState; refreshing: boolean; refresh: () => Promise<void> }

const DataContext = createContext<Data | null>(null);

export function useData(): Data {
  const d = useContext(DataContext);
  if (!d) throw new Error('useData outside DataProvider');
  return d;
}

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong reading your lookups.');

/** Where lookups come from: 'demo', 'mycelium', 'nextdns', or null before live capture is set up. */
export function useSource(): CaptureSource | null {
  const { demo, config } = usePrefs();
  if (demo) return 'demo';
  return config ? captureSource(config) : null;
}

/** One source for every design. Demo = mocks. Live = Mycelium server or NextDNS, last 24 hours, no app names. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { demo, config } = usePrefs();
  const [state, setState] = useState<DataState>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const run = useRef(0);
  const last = useRef<DataState>(state);
  last.current = state;

  const load = useCallback(async () => {
    const id = ++run.current;
    if (demo) return setState({ kind: 'ready', demo: true, summary: mockSummary, contacts: mockContacts });
    if (!config) return setState({ kind: 'needs-setup' });
    try {
      const contacts = await fetchContacts(config);
      if (id !== run.current) return;
      setState(contacts.length === 0 ? { kind: 'empty' } : { kind: 'ready', demo: false, summary: summarize(contacts), contacts });
    } catch (e) {
      if (id !== run.current) return;
      const prev = last.current;
      setState(prev.kind === 'ready' && !prev.demo ? { ...prev, error: message(e) } : { kind: 'error', message: message(e) });
    }
  }, [demo, config]);

  useEffect(() => {
    setState({ kind: 'loading' });
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const value = useMemo(() => ({ state, refreshing, refresh }), [state, refreshing, refresh]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
