// Which device Home shows: This phone, the laptop, or all devices. No React Native imports, so brain.ts and node
// tests can read it. device.ts publishes the current choice; `currentDevice()` reads it anywhere.
import { mockContacts } from '../mocks';
import type { Contact } from '../types';

export type DeviceView = 'phone' | 'laptop' | 'all';

export interface SelectedDevice {
  view: DeviceView;
  /** Mycelium ID of the shown device; null for "all", demo data, or before setup. */
  id: string | null;
  /** Plain name, e.g. for the Jetson: "This phone", "Laptop", "All devices", "Demo phone", "Demo laptop", "Demo devices". */
  name: string;
}

export interface TaggedContact extends Contact {
  device: string;
}

/** One timeline from several devices: every row tagged with its device name, newest first. */
export function mergeTimeline(parts: { device: string; contacts: Contact[] }[], max = Infinity): TaggedContact[] {
  return parts
    .flatMap((p) => p.contacts.map((c) => ({ ...c, device: p.device })))
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, max);
}

// --- the user's choice (phone / laptop / all) -------------------------------------------------------------------
let view: DeviceView = 'phone';
const viewListeners = new Set<() => void>();
export const getDeviceView = () => view;
export function setDeviceView(v: DeviceView) {
  if (v === view) return;
  view = v;
  viewListeners.forEach((l) => l());
}
export function onDeviceView(l: () => void): () => void {
  viewListeners.add(l);
  return () => void viewListeners.delete(l);
}

/** What is shown, from prefs + saved devices + the choice. Live phone/laptop follow the saved config. */
export function selectionFor(o: {
  demo: boolean;
  configId: string | null;
  selfId: string | null;
  laptop: { id: string; name: string } | null;
  view: DeviceView;
}): SelectedDevice {
  if (o.demo) {
    if (o.view === 'laptop') return { view: 'laptop', id: null, name: 'Demo laptop' };
    if (o.view === 'all') return { view: 'all', id: null, name: 'Demo devices' };
    return { view: 'phone', id: null, name: 'Demo phone' };
  }
  if (o.laptop && o.selfId && o.view === 'all') return { view: 'all', id: null, name: 'All devices' };
  if (o.laptop && o.configId === o.laptop.id) return { view: 'laptop', id: o.laptop.id, name: o.laptop.name };
  return { view: 'phone', id: o.configId, name: 'This phone' };
}

// --- the published selection --------------------------------------------------------------------------------
let current: SelectedDevice = { view: 'phone', id: null, name: 'This phone' };
/** The device the app shows right now (Home, Jetson). */
export const currentDevice = (): SelectedDevice => current;
export function publishDevice(d: SelectedDevice) {
  current = d;
}

// --- demo data for a second device ----------------------------------------------------------------------------
// Same clock as mocks.ts (Nov 28 2026, 12:00 UTC), so the charts line up.
const t = (minutesAgo: number) => new Date(Date.UTC(2026, 10, 28, 12, 0) - minutesAgo * 60_000).toISOString();

export const demoLaptopContacts: Contact[] = [
  { domain: 'www.google-analytics.com', company: 'Google', category: 'analytics', timestamp: t(2), status: 'default' },
  { domain: 'github.com', company: null, category: null, timestamp: t(3), status: 'default' },
  { domain: 'static.doubleclick.net', company: 'Google', category: 'ads', timestamp: t(5), status: 'default' },
  { domain: 'connect.facebook.net', company: 'Meta', category: 'social', timestamp: t(8), status: 'default' },
  { domain: 'www.youtube.com', company: null, category: null, timestamp: t(10), status: 'default' },
  { domain: 'bat.bing.com', company: 'Microsoft', category: 'ads', timestamp: t(13), status: 'default' },
  { domain: 'cdn.segment.com', company: 'Segment', category: 'analytics', timestamp: t(18), status: 'default' },
  { domain: 'fonts.googleapis.com', company: null, category: null, timestamp: t(21), status: 'default' },
  { domain: 'script.hotjar.com', company: 'Hotjar', category: 'analytics', timestamp: t(27), status: 'default' },
  { domain: 'stackoverflow.com', company: null, category: null, timestamp: t(35), status: 'default' },
];
export const DEMO_UPDATED_AT = t(0);

/** Demo contacts for a view. "all" rows are tagged with their device. */
export function demoContactsFor(v: DeviceView, phoneLabel: string, laptopLabel = 'Laptop'): Contact[] {
  if (v === 'laptop') return demoLaptopContacts;
  if (v === 'all') return mergeTimeline([{ device: phoneLabel, contacts: mockContacts }, { device: laptopLabel, contacts: demoLaptopContacts }]);
  return mockContacts;
}
