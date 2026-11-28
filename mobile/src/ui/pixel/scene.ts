// Pure Pixel scene layout (no React; tested with node --test). Art pixels, world 320 x 600.
import { PRESETS, SCENE, SPRITES, type SpriteName } from './atlas';

export interface ParasiteIn { company: string; category?: string }
export interface AppIn { app: string; label: string; companies: string[] }
export interface Parasite { company: string; sprite: SpriteName; x: number; y: number }
export interface Island { id: string; label: string; sprite: SpriteName; x: number; y: number; parasites: Parasite[] }
export interface Scene { islands: Island[]; hiddenApps: number }

const PHONE_PARASITES = 6;
const APP_PARASITES = 3;
// Where parasites sit around a creature, as fractions of its size (x from the centre, y from the top).
const RING: [number, number][] = [[-0.8, 0.55], [0.8, 0.5], [-0.9, 0.95], [0.9, 0.9], [-0.35, 0.1], [0.35, 0.05]];
const JAR_X: [number, number] = [34, 286];

export function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Slots far enough apart that two creatures do not cover each other. Slot 0 comes first. */
export function freeSlots(slots: readonly (readonly [number, number])[] = SCENE.slots, minDx = 30, minDy = 24): [number, number][] {
  const out: [number, number][] = [];
  for (const [x, y] of slots) if (out.every(([ox, oy]) => Math.abs(ox - x) >= minDx || Math.abs(oy - y) >= minDy)) out.push([x, y]);
  return out;
}

function parasitesFor(companies: string[], sprite: SpriteName, x: number, y: number, max: number): Parasite[] {
  const { w, h } = SPRITES[sprite];
  return companies.slice(0, Math.min(max, RING.length)).map((company, i) => {
    const [fx, fy] = RING[i];
    const px = Math.round(Math.min(JAR_X[1], Math.max(JAR_X[0], x + fx * w)));
    return { company, sprite: `snoop_${(hash(company) % 3) + 1}` as SpriteName, x: px, y: Math.round(y - h + fy * h) };
  });
}

/**
 * Live data -> one "This phone" island (no per-app claims). An imported report -> one island per app.
 * Parasites are tracker companies. Apps that do not fit count as `hiddenApps`.
 */
export function buildScene(live: ParasiteIn[] | null, apps: AppIn[]): Scene {
  const slots = freeSlots();
  const islands: Island[] = [];
  if (live) {
    const [x, y] = slots.shift()!;
    const sprite: SpriteName = 'creature_01_s4';
    islands.push({ id: 'this-phone', label: 'This phone', sprite, x, y, parasites: parasitesFor(live.map((c) => c.company), sprite, x, y, PHONE_PARASITES) });
  }
  const shown = apps.slice(0, slots.length);
  shown.forEach((a, i) => {
    const [x, y] = slots[i];
    const sprite = `creature_${PRESETS[hash(a.app) % PRESETS.length]}_s2` as SpriteName;
    islands.push({ id: a.app, label: a.label, sprite, x, y, parasites: parasitesFor(a.companies, sprite, x, y, APP_PARASITES) });
  });
  return { islands, hiddenApps: apps.length - shown.length };
}
