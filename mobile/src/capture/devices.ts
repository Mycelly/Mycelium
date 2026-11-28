// Devices monitored through the Mycelium server: this phone + other devices (iPhone, iPad, Mac) with their own profile.
// Each device has its own ID and secret. Secrets stay in this phone's secure store; only profile links are shared.
//
// For UI (e.g. one tab per device):
//   const devices = await listDevices();                 // this phone first, then others by date
//   const config = await deviceConfig(devices[i].id);    // -> fetchContacts(config, since)
//   const off = onDevicesChanged(reload);                // call off() on unmount
import * as SecureStore from 'expo-secure-store';
import { Share } from 'react-native';

import type { CaptureConfig } from '../types';
import { createMyceliumSecret, fetchMyceliumBlocked, myceliumInstallUrl, unblockMyceliumDomain } from './server';

export interface Device {
  id: string;
  name: string;
  /** true for the phone running the app. */
  self: boolean;
  createdAt: string;
}

export const MAX_DEVICES = 10;
export const THIS_PHONE = 'This phone';

// Self keeps the keys used since task 3, so saved setups survive.
const K = { selfId: 'myceliumId', selfSecret: 'myceliumSecret', selfCreated: 'myceliumCreated', list: 'myceliumDevices' };
const secretKey = (id: string) => `myceliumSecret.${id}`;

type Stored = { id: string; name: string; createdAt: string };
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export function onDevicesChanged(cb: () => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

async function readList(): Promise<Stored[]> {
  try {
    const v = JSON.parse((await SecureStore.getItemAsync(K.list)) ?? '[]');
    return Array.isArray(v) ? v.filter((d) => d && typeof d.id === 'string' && typeof d.name === 'string') : [];
  } catch {
    return [];
  }
}
const writeList = (l: Stored[]) => SecureStore.setItemAsync(K.list, JSON.stringify(l));

function cleanName(name: string): string {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!n) throw new Error('Give the device a name, like MacBook.');
  return n;
}

async function self(): Promise<Device | null> {
  const id = await SecureStore.getItemAsync(K.selfId);
  const secret = await SecureStore.getItemAsync(K.selfSecret);
  if (!id || !secret) return null;
  return { id, name: THIS_PHONE, self: true, createdAt: (await SecureStore.getItemAsync(K.selfCreated)) ?? '' };
}

export async function listDevices(): Promise<Device[]> {
  const me = await self();
  const others = (await readList()).map((d) => ({ ...d, self: false }));
  return me ? [me, ...others] : others;
}

/** This phone's device, created on first use. Never replaces a saved secret. */
export async function ensureThisDevice(): Promise<{ device: Device; config: CaptureConfig }> {
  const existing = await self();
  if (existing) return { device: existing, config: (await deviceConfig(existing.id))! };
  const { id, secret } = await createMyceliumSecret();
  const createdAt = new Date().toISOString();
  await SecureStore.setItemAsync(K.selfSecret, secret);
  await SecureStore.setItemAsync(K.selfId, id);
  await SecureStore.setItemAsync(K.selfCreated, createdAt);
  changed();
  return { device: { id, name: THIS_PHONE, self: true, createdAt }, config: { profileId: id, apiKey: secret } };
}

/**
 * Best effort: empties a device's block list on the server before its secret is deleted, so no list is left that
 * nobody can change. false if that failed (e.g. offline); the caller still goes on.
 */
async function clearBlockList(config: CaptureConfig | null): Promise<boolean> {
  if (!config) return true;
  try {
    const list = await fetchMyceliumBlocked(config);
    for (let i = 0; i < list.length; i += 10) await Promise.all(list.slice(i, i + 10).map((d) => unblockMyceliumDomain(config, d)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Empties this phone's block list on the server, then deletes its secret. Its old lookups can no longer be read and
 * are deleted by the server after 24 hours. Returns false if the block list could not be emptied.
 */
export async function resetThisDevice(): Promise<boolean> {
  const me = await self();
  const cleared = await clearBlockList(me ? await deviceConfig(me.id) : null);
  await SecureStore.deleteItemAsync(K.selfSecret);
  await SecureStore.deleteItemAsync(K.selfId);
  await SecureStore.deleteItemAsync(K.selfCreated);
  changed();
  return cleared;
}

/** New ID + secret for another device. Then share its profile link with `shareDeviceProfile`. */
export async function addDevice(name: string): Promise<Device> {
  const n = cleanName(name);
  const list = await readList();
  if (list.length >= MAX_DEVICES) throw new Error(`You can add up to ${MAX_DEVICES} devices. Remove one first.`);
  const { id, secret } = await createMyceliumSecret();
  const d: Stored = { id, name: n, createdAt: new Date().toISOString() };
  await SecureStore.setItemAsync(secretKey(id), secret);
  await writeList([...list, d]);
  changed();
  return { ...d, self: false };
}

export async function renameDevice(id: string, name: string): Promise<void> {
  const n = cleanName(name);
  await writeList((await readList()).map((d) => (d.id === id ? { ...d, name: n } : d)));
  changed();
}

/**
 * Forgets another device: empties its block list on the server, deletes its secret. Its profile keeps sending
 * lookups until removed on that device. Returns false if the block list could not be emptied.
 */
export async function removeDevice(id: string): Promise<boolean> {
  const secret = await SecureStore.getItemAsync(secretKey(id));
  const cleared = await clearBlockList(secret ? { profileId: id, apiKey: secret } : null);
  await writeList((await readList()).filter((d) => d.id !== id));
  await SecureStore.deleteItemAsync(secretKey(id));
  changed();
  return cleared;
}

/** Config for fetchContacts. null if the device is unknown. */
export async function deviceConfig(id: string): Promise<CaptureConfig | null> {
  const me = await self();
  const secret = me?.id === id ? await SecureStore.getItemAsync(K.selfSecret) : await SecureStore.getItemAsync(secretKey(id));
  return secret ? { profileId: id, apiKey: secret } : null;
}

/** The device a config belongs to (e.g. the one the app is showing). */
export async function deviceForConfig(config: CaptureConfig | null): Promise<Device | null> {
  if (!config) return null;
  return (await listDevices()).find((d) => d.id === config.profileId.trim()) ?? null;
}

/** Share sheet with the install page link only. The secret never leaves this phone. */
export async function shareDeviceProfile(device: Device): Promise<void> {
  const url = myceliumInstallUrl(device.id);
  await Share.share({
    message: `Mycelium DNS profile for ${device.name}. Open this link in Safari on that device and follow the steps: ${url}`,
  });
}
