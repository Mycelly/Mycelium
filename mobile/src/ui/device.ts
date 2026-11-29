// Which device's lookups the app is showing, in plain words ("This phone", "MacBook", ...).
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { isMyceliumConfig } from '../capture';
import { type Device, deviceConfig, deviceForConfig, listDevices, onDevicesChanged, THIS_PHONE } from '../capture/devices';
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

/** Show a device's lookups (like "View this phone" in Setup): save its config, demo off, go to Home. */
export function useViewDevice(): (id: string) => Promise<void> {
  const prefs = usePrefs();
  return useCallback(async (id: string) => {
    const config = await deviceConfig(id);
    if (config && !prefs.demo && prefs.config?.profileId === config.profileId) return router.navigate('/'); // already shown
    if (!config) {
      Alert.alert('Could not open this device', 'Its ID is no longer on this phone. Open Manage devices to add it again.');
      return;
    }
    await prefs.saveConfig(config);
    prefs.setDemo(false);
    router.navigate('/');
  }, [prefs]);
}

/** Every device on this phone, kept up to date. */
export function useDevices(): Device[] {
  const [list, setList] = useState<Device[]>([]);
  useEffect(() => {
    let live = true;
    const load = () => void listDevices().then((d) => live && setList(d), () => live && setList([]));
    load();
    const off = onDevicesChanged(load);
    return () => { live = false; off(); };
  }, []);
  return list;
}

/** Show another device's lookups without leaving the screen (Home switch). */
export function useSwitchDevice(): (id: string) => Promise<void> {
  const prefs = usePrefs();
  return useCallback(async (id: string) => {
    const config = await deviceConfig(id);
    if (!config) {
      Alert.alert('Could not open this device', 'Its ID is no longer on this phone. Open Manage devices to add it again.');
      return;
    }
    if (prefs.config?.profileId !== config.profileId) await prefs.saveConfig(config);
    if (prefs.demo) prefs.setDemo(false);
  }, [prefs]);
}
