// Which device's lookups the app is showing, in plain words ("This phone", "MacBook", ...).
import { useEffect, useState } from 'react';

import { isMyceliumConfig } from '../capture';
import { deviceForConfig, onDevicesChanged, THIS_PHONE } from '../capture/devices';
import { usePrefs } from './prefs';

export interface ShownDevice {
  /** "This phone", a device name, "NextDNS profile", or "Demo data". */
  name: string;
  /** true when it is the phone running the app (or nothing is set up yet). */
  self: boolean;
}

export function useShownDevice(): ShownDevice {
  const { demo, config } = usePrefs();
  const [found, setFound] = useState<ShownDevice | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      if (!config || !isMyceliumConfig(config)) return setFound(null);
      deviceForConfig(config).then(
        (d) => live && setFound(d ? { name: d.self ? THIS_PHONE : d.name, self: d.self } : null),
        () => live && setFound(null),
      );
    };
    load();
    const off = onDevicesChanged(load);
    return () => { live = false; off(); };
  }, [config]);

  if (demo) return { name: 'Demo data', self: false };
  if (config && !isMyceliumConfig(config)) return { name: 'NextDNS profile', self: false };
  return found ?? { name: THIS_PHONE, self: true };
}
