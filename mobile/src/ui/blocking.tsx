// "Needs blocking" for every design: one provider, one hook. Designs only draw it.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Platform } from 'react-native';

import { blockDomain, canBlock, type CaptureSource, fetchBlocked, unblockDomain } from '../capture';
import type { CaptureConfig } from '../types';
import { type BlockDomain, type BlockingView, blockingView } from './blockingView';
import { useData, useSource } from './live';
import { usePrefs } from './prefs';

/** What the UI needs from the capture layer. Never fake a block. */
export interface BlockApi {
  fetchBlocked: () => Promise<string[]>;
  block: (domain: string) => Promise<void>;
  unblock: (domain: string) => Promise<void>;
}

function blockApiFor(src: CaptureSource | null, config: CaptureConfig | null): { api: BlockApi | null; reason: string } {
  if (config && canBlock(src)) {
    return {
      api: { fetchBlocked: () => fetchBlocked(config), block: (d) => blockDomain(config, d), unblock: (d) => unblockDomain(config, d) },
      reason: '',
    };
  }
  if (src === 'demo') return { api: null, reason: 'Demo data: blocking is off. Nothing is blocked for real.' };
  return { api: null, reason: 'Start monitoring first.' };
}

/** Asks before blocking: iOS action sheet, Android alert. */
export function confirmBlock(domain: string, company: string, onConfirm: () => void) {
  const title = `Block ${domain}?`;
  const message = `Applies to new connections in about 30 seconds. This may break apps from ${company} that need this domain. You can undo it here.`;
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, message, options: ['Block', 'Cancel'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (i) => { if (i === 0) onConfirm(); },
    );
  } else {
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: onConfirm }]);
  }
}

/** Shown after a block: DNS caches mean it is not instant. */
export const BLOCK_NOTE = 'Applies to new connections in about 30 seconds. An app that is already connected may need to be closed and reopened.';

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
  // Mycelium server: blocked lookups only come from your own list, so they never mean "Blocked by DNS".
  const dnsBlocks = src !== 'mycelium';
  const view = useMemo(() => blockingView(contacts, yours, pending, dnsBlocks), [contacts, yours, pending, dnsBlocks]);

  const value = useMemo<Blocking>(() => ({
    ...view,
    available: api !== null,
    reason,
    error,
    forCompany: (company) => view.domains.filter((d) => d.company === company),
    block: (domain) => change(domain, true),
    undo: (domain) => change(domain, false),
  }), [view, api, reason, error, change]);
  return <BlockingContext.Provider value={value}>{children}</BlockingContext.Provider>;
}
