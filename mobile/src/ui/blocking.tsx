// "Needs blocking" for every design: one provider, one hook. Designs only draw it.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type { CaptureSource } from '../capture';
import type { CaptureConfig } from '../types';
import { type BlockDomain, type BlockingView, blockingView } from './blockingView';
import { useData, useSource } from './live';
import { usePrefs } from './prefs';

/**
 * What the UI needs from the capture layer (owner: koiafk). capture/index.ts does not export it yet, so
 * `blockApiFor` returns null and the UI says blocking is unavailable. Never fake a block.
 */
export interface BlockApi {
  fetchBlocked: () => Promise<string[]>;
  block: (domain: string) => Promise<void>;
  unblock: (domain: string) => Promise<void>;
}

function blockApiFor(src: CaptureSource | null, config: CaptureConfig | null): { api: BlockApi | null; reason: string } {
  void config; // wire here: e.g. canBlock(src) ? { fetchBlocked: () => fetchBlocked(config), ... } : null
  if (src === 'demo') return { api: null, reason: 'Demo data: blocking is off. Nothing is blocked for real.' };
  if (src === 'nextdns') return { api: null, reason: 'Blocking is not available yet. This version cannot add domains to your NextDNS denylist.' };
  if (src === 'mycelium') return { api: null, reason: 'Blocking is not available yet. The Mycelium server cannot block domains yet.' };
  return { api: null, reason: 'Set up live capture first.' };
}

export interface Blocking extends BlockingView {
  available: boolean;
  /** Why blocking is unavailable (shown in the UI). */
  reason: string;
  error?: string;
  forCompany: (company: string) => BlockDomain[];
  block: (domain: string) => Promise<void>;
  undo: (domain: string) => Promise<void>;
}

const BlockingContext = createContext<Blocking | null>(null);

export function useBlocking(): Blocking {
  const b = useContext(BlockingContext);
  if (!b) throw new Error('useBlocking outside BlockingProvider');
  return b;
}

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Could not change the block list.');

export function BlockingProvider({ children }: { children: ReactNode }) {
  const { state } = useData();
  const src = useSource();
  const { config } = usePrefs();
  const { api, reason } = useMemo(() => blockApiFor(src, config), [src, config]);
  const [yours, setYours] = useState<ReadonlySet<string>>(new Set());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string>();

  useEffect(() => {
    setYours(new Set());
    setError(undefined);
    if (!api) return;
    let live = true;
    api.fetchBlocked().then((list) => live && setYours(new Set(list)), (e) => live && setError(message(e)));
    return () => { live = false; };
  }, [api]);

  const change = useCallback(async (domain: string, add: boolean) => {
    if (!api) return;
    setError(undefined);
    setPending((p) => new Set(p).add(domain));
    try {
      await (add ? api.block(domain) : api.unblock(domain));
      setYours((y) => {
        const next = new Set(y);
        if (add) next.add(domain);
        else next.delete(domain);
        return next;
      });
    } catch (e) {
      setError(message(e));
    } finally {
      setPending((p) => {
        const next = new Set(p);
        next.delete(domain);
        return next;
      });
    }
  }, [api]);

  const contacts = state.kind === 'ready' ? state.contacts : [];
  const view = useMemo(() => blockingView(contacts, yours, pending), [contacts, yours, pending]);

  const value: Blocking = {
    ...view,
    available: api !== null,
    reason,
    error,
    forCompany: (company) => view.domains.filter((d) => d.company === company),
    block: (domain) => change(domain, true),
    undo: (domain) => change(domain, false),
  };
  return <BlockingContext.Provider value={value}>{children}</BlockingContext.Provider>;
}
