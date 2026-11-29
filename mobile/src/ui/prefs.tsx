import * as SecureStore from 'expo-secure-store';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { Appearance } from 'react-native';

import { DEFAULT_DESIGN, DEFAULT_VIEW, type DesignId, isSelectable, isView, type ViewId } from '../theme';
import type { CaptureConfig } from '../types';

const K = { design: 'design', demo: 'demoMode', profile: 'nextdnsProfileId', key: 'nextdnsApiKey', appearance: 'appearance', view: 'uiView' };

/** Light / dark for the whole app (also switches, alerts and the status bar). 'system' follows the iPhone. */
export type AppearanceChoice = 'system' | 'light' | 'dark';
export const APPEARANCES: { id: AppearanceChoice; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];
const isAppearance = (v: string | null): v is AppearanceChoice => v === 'system' || v === 'light' || v === 'dark';
const applyAppearance = (a: AppearanceChoice) => Appearance.setColorScheme(a === 'system' ? 'auto' : a);

/** Synchronous first read, so the loading screen already has the saved design and light/dark. */
function readNow(key: string): string | null {
  try {
    return SecureStore.getItem(key);
  } catch {
    return null;
  }
}

interface Prefs {
  ready: boolean;
  design: DesignId;
  demo: boolean;
  appearance: AppearanceChoice;
  /** Simple / Detailed / Pro. Presentation only: changing it never touches data. */
  view: ViewId;
  /** false until the person picks a view once (the chooser shows on first open, also for existing users). */
  viewChosen: boolean;
  config: CaptureConfig | null;
  setDesign: (d: DesignId) => void;
  setDemo: (on: boolean) => void;
  setAppearance: (a: AppearanceChoice) => void;
  setView: (v: ViewId) => void;
  saveConfig: (c: CaptureConfig) => Promise<void>;
  clearConfig: () => Promise<void>;
}

const PrefsContext = createContext<Prefs | null>(null);

export function usePrefs(): Prefs {
  const p = useContext(PrefsContext);
  if (!p) throw new Error('usePrefs outside PrefsProvider');
  return p;
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [design, setDesignState] = useState<DesignId>(() => {
    const d = readNow(K.design);
    return isSelectable(d) ? d : DEFAULT_DESIGN;
  });
  const [demo, setDemoState] = useState(true);
  const [appearance, setAppearanceState] = useState<AppearanceChoice>(() => {
    const a = readNow(K.appearance);
    if (!isAppearance(a)) return 'system';
    if (a !== 'system') applyAppearance(a);
    return a;
  });
  const [view, setViewState] = useState<ViewId>(() => {
    const v = readNow(K.view);
    return isView(v) ? v : DEFAULT_VIEW;
  });
  const [viewChosen, setViewChosen] = useState(() => isView(readNow(K.view)));
  const [config, setConfig] = useState<CaptureConfig | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [d, m, profileId, apiKey, a, v] = await Promise.all([K.design, K.demo, K.profile, K.key, K.appearance, K.view].map((k) => SecureStore.getItemAsync(k)));
        if (isView(v)) {
          setViewState(v);
          setViewChosen(true);
        }
        if (isAppearance(a) && a !== 'system') {
          setAppearanceState(a);
          applyAppearance(a);
        }
        if (isSelectable(d)) setDesignState(d);
        else if (d) void SecureStore.setItemAsync(K.design, DEFAULT_DESIGN); // old Native/Report/Console or unknown -> Soft
        if (m === 'false') setDemoState(false);
        if (profileId && apiKey) setConfig({ profileId, apiKey });
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const value: Prefs = {
    ready,
    design,
    demo,
    appearance,
    view,
    viewChosen,
    config,
    setDesign: (d) => {
      setDesignState(d);
      void SecureStore.setItemAsync(K.design, d);
    },
    setDemo: (on) => {
      setDemoState(on);
      void SecureStore.setItemAsync(K.demo, String(on));
    },
    setAppearance: (a) => {
      setAppearanceState(a);
      applyAppearance(a);
      void SecureStore.setItemAsync(K.appearance, a);
    },
    setView: (v) => {
      setViewState(v);
      setViewChosen(true);
      void SecureStore.setItemAsync(K.view, v);
    },
    saveConfig: async (c) => {
      await SecureStore.setItemAsync(K.profile, c.profileId);
      await SecureStore.setItemAsync(K.key, c.apiKey);
      setConfig(c);
    },
    clearConfig: async () => {
      await SecureStore.deleteItemAsync(K.profile);
      await SecureStore.deleteItemAsync(K.key);
      setConfig(null);
    },
  };

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}
