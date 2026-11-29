// Devices monitored through the Mycelium server: this phone + other devices (iPhone, iPad, Mac) with their own profile.
// Each device has its own ID and secret. Secrets stay in this phone's secure store; only profile links are shared.
//
// For UI (e.g. one tab per device):
//   const devices = await listDevices();                 // this phone first, then others by date
//   const config = await deviceConfig(devices[i].id);    // -> fetchContacts(config, since)
//   const off = onDevicesChanged(reload);                // call off() on unmount
import * as SecureStore from '../secureStore';
import { Share } from 'react-native';

import type { CaptureConfig } from '../types';
import { mergeTimeline, type TaggedContact } from '../ui/deviceSelection';
import { fetchContacts } from './index';
import { clearShield, createMyceliumSecret, fetchMyceliumBlocked, idForRecoveryKey, keyHasData, MYCELIUM_SERVER, myceliumInstallUrl, parseRecoveryKey, unblockMyceliumDomain } from './server';

export interface Device {
  id: string;
  name: string;
  /** true for the phone running the app. */
  self: boolean;
  createdAt: string;
  /** This phone uses the website's recovery key: same ID, profile, Shield and block list as the website. */
  fromWebsite?: boolean;
}

export const MAX_DEVICES = 10;
export const THIS_PHONE = 'This phone';

// Self keeps the keys used since task 3, so saved setups survive.
const K = { selfId: 'myceliumId', selfSecret: 'myceliumSecret', selfCreated: 'myceliumCreated', selfWebsite: 'myceliumFromWebsite', list: 'myceliumDevices' };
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
  const fromWebsite = (await SecureStore.getItemAsync(K.selfWebsite)) === '1';
  return { id, name: THIS_PHONE, self: true, createdAt: (await SecureStore.getItemAsync(K.selfCreated)) ?? '', ...(fromWebsite ? { fromWebsite } : {}) };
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
 * Best effort: turns Block known trackers off and empties a device's block list on the server before its secret is
 * deleted, so nothing is left that nobody can change. false if that failed (e.g. offline); the caller still goes on.
 */
async function clearBlockList(config: CaptureConfig | null): Promise<boolean> {
  if (!config) return true;
  try {
    await clearShield(config).catch((e: unknown) => {
      // An older server without Shield has nothing to clear.
      if (!(e instanceof Error && /does not offer/.test(e.message))) throw e;
    });
    const list = await fetchMyceliumBlocked(config);
    for (let i = 0; i < list.length; i += 10) await Promise.all(list.slice(i, i + 10).map((d) => unblockMyceliumDomain(config, d)));
    return true;
  } catch {
    return false;
  }
}

async function forgetSelf() {
  for (const k of [K.selfSecret, K.selfId, K.selfCreated, K.selfWebsite]) await SecureStore.deleteItemAsync(k);
}

/**
 * Own ID: turns Shield off, empties the block list on the server, then deletes the secret. Website key: only deletes
 * it from this phone, the website keeps its Shield and list. Old lookups can no longer be read here and are deleted
 * by the server after 24 hours. Returns false if the server could not be cleared.
 */
export async function resetThisDevice(): Promise<boolean> {
  const me = await self();
  const cleared = me && !me.fromWebsite ? await clearBlockList(await deviceConfig(me.id)) : true;
  await forgetSelf();
  changed();
  return cleared;
}

/**
 * Uses the website's recovery key on this phone: one ID, profile, Shield and block list for both. The key is kept
 * only in the secure store. An own ID that this replaces is cleared on the server first (best effort, see
 * `cleared`). Throws a plain error (never the key) if the key is not valid.
 */
const NOT_A_KEY = 'That is not a Mycelium recovery key. It has 43 letters, digits, - and _. Copy it again on the website.';

/** Before using a pasted key: its ID, and whether the server has anything for it (a wrong key has nothing). */
export async function inspectRecoveryKey(text: string): Promise<{ id: string; known: boolean }> {
  const secret = parseRecoveryKey(text);
  if (!secret) throw new Error(NOT_A_KEY);
  const id = await idForRecoveryKey(secret);
  return { id, known: await keyHasData({ profileId: id, apiKey: secret }) };
}

export async function adoptRecoveryKey(text: string): Promise<{ device: Device; config: CaptureConfig; replaced: string | null; cleared: boolean }> {
  const secret = parseRecoveryKey(text);
  if (!secret) throw new Error(NOT_A_KEY);
  const id = await idForRecoveryKey(secret);
  const old = await self();
  const replaced = old && old.id !== id ? old.id : null;
  const cleared = old && replaced && !old.fromWebsite ? await clearBlockList(await deviceConfig(old.id)) : true;
  const createdAt = old?.id === id ? old.createdAt : new Date().toISOString();
  await forgetSelf();
  await SecureStore.setItemAsync(K.selfSecret, secret);
  await SecureStore.setItemAsync(K.selfId, id);
  await SecureStore.setItemAsync(K.selfCreated, createdAt);
  await SecureStore.setItemAsync(K.selfWebsite, '1');
  changed();
  return { device: { id, name: THIS_PHONE, self: true, createdAt, fromWebsite: true }, config: { profileId: id, apiKey: secret }, replaced, cleared };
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

/** DNS-over-HTTPS link for a browser's "secure DNS" setting. Only the ID, never the secret. */
export const deviceDohUrl = (id: string) => `${MYCELIUM_SERVER}/dns-query/${id}`;

export const LAPTOP = 'Laptop';
const LAPTOP_RE = /laptop|macbook|\bmac\b|\bpc\b|computer|notebook/i;

/** The first other device that is a laptop by its name, or null. */
export function findLaptop(list: Device[]): Device | null {
  return list.find((d) => !d.self && LAPTOP_RE.test(d.name)) ?? null;
}

/** The saved laptop, or a new device named "Laptop". */
export async function ensureLaptop(): Promise<Device> {
  return findLaptop(await listDevices()) ?? addDevice(LAPTOP);
}

/** This phone + laptop lookups of the last 24 hours, merged and tagged with `phoneLabel` / the laptop's name. */
export async function fetchAllDevices(phoneLabel: string): Promise<TaggedContact[]> {
  const list = await listDevices();
  const parts = [list.find((d) => d.self), findLaptop(list)].filter((d): d is Device => !!d);
  return mergeTimeline(
    await Promise.all(
      parts.map(async (d) => {
        const config = await deviceConfig(d.id);
        if (!config) throw new Error(`${d.self ? phoneLabel : d.name} is no longer on this phone. Open Manage devices.`);
        return { device: d.self ? phoneLabel : d.name, contacts: await fetchContacts(config) };
      }),
    ),
  );
}
