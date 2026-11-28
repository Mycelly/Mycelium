import * as SecureStore from 'expo-secure-store';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';

import { DEFAULT_DESIGN, type DesignId, isSelectable } from '../theme';
import type { CaptureConfig } from '../types';

const K = { design: 'design', demo: 'demoMode', profile: 'nextdnsProfileId', key: 'nextdnsApiKey' };

interface Prefs {
  ready: boolean;
  design: DesignId;
  demo: boolean;
  config: CaptureConfig | null;
  setDesign: (d: DesignId) => void;
  setDemo: (on: boolean) => void;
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
  const [design, setDesignState] = useState<DesignId>(DEFAULT_DESIGN);
  const [demo, setDemoState] = useState(true);
  const [config, setConfig] = useState<CaptureConfig | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [d, m, profileId, apiKey] = await Promise.all([K.design, K.demo, K.profile, K.key].map((k) => SecureStore.getItemAsync(k)));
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
    config,
    setDesign: (d) => {
      setDesignState(d);
      void SecureStore.setItemAsync(K.design, d);
    },
    setDemo: (on) => {
      setDemoState(on);
      void SecureStore.setItemAsync(K.demo, String(on));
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
