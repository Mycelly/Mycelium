// Pure Pixel scene layout (no React; tested with node --test). Art pixels, world 320 x 600.
// Placement follows the Android garden (Pets.kt placePets, Terrarium.kt drawPet).
import { PRESETS, SCENE, SPRITES, type SpriteName } from './atlas';

export interface ParasiteIn { company: string; category?: string }
export interface AppIn { app: string; label: string; companies: string[] }
export interface Parasite { company: string; sprite: SpriteName }
/** x, y = where the creature's feet stand (a layout slot, on a surface). */
export interface Island { id: string; label: string; sprite: SpriteName; x: number; y: number; parasites: Parasite[] }
export interface Scene { islands: Island[]; hiddenApps: number }

export const MAX_PETS = 16;
/** Android draws at most 3 parasites on a creature. */
export const DRAWN_PARASITES = 3;
// Visible body (opaque pixels) of each stage, measured from the PNGs, for the no-overlap check.
const BODY = { s2: [24, 31], s4: [45, 37] } as const;

export function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** CRC-32, same as java.util.zip.CRC32 on the UTF-8 bytes (Android picks slots with it). */
export function crc32(s: string): number {
  let c = 0xffffffff;
  for (const b of new TextEncoder().encode(s)) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Plan rule: >= 3 companies = infection 3, 2 = 2, else 1; s4 for 2-3, s2 for 0-1. */
const stageFor = (companies: number) => (companies >= 2 ? 's4' : 's2');

interface Body { x: number; y: number; stage: 's2' | 's4' }
/** Two creatures overlap when their bodies share columns and the upper one's feet reach into the lower one. */
export function overlaps(a: Body, b: Body): boolean {
  const [wa] = BODY[a.stage];
  const [wb] = BODY[b.stage];
  const lower = a.y >= b.y ? a : b;
  return Math.abs(a.x - b.x) * 2 < wa + wb && Math.abs(a.y - b.y) < BODY[lower.stage][1];
}

/** One lap of a parasite around its pet, in ms. */
export const ORBIT_MS = 9000;
export interface Orbit { cx: number; cy: number; rx: number; ry: number }

/** Ellipse close around the pet's visible body (center above the feet), in art px. */
export function orbitOf(island: Island): Orbit {
  const [bw, bh] = BODY[island.sprite.endsWith('_s4') ? 's4' : 's2'];
  return { cx: island.x, cy: island.y - Math.round(bh / 2) - 3, rx: Math.round(bw / 2) + 7, ry: Math.round(bh / 2) };
}

/** Center of parasite n (of count) at time t: evenly spaced on the orbit, whole art pixels. */
export function orbitPoint(o: Orbit, n: number, count: number, t: number): [number, number] {
  'worklet';
  const a = 2 * Math.PI * (t / ORBIT_MS + n / Math.max(1, count));
  return [Math.round(o.cx + Math.cos(a) * o.rx), Math.round(o.cy + Math.sin(a) * o.ry)];
}

const parasites = (companies: string[]): Parasite[] =>
  companies.map((company) => ({ company, sprite: `snoop_${(hash(company) % 3) + 1}` as SpriteName }));

/**
 * Live data -> one "This phone" creature on slot 0 (the nicest spot; no per-app claims).
 * An imported report -> one creature per app (max 16), placed like Android: crc(app) picks a preferred slot,
 * taken or overlapping slots move on to the next one. Same apps, same places. Apps that do not fit = `hiddenApps`.
 * Every island keeps all its companies (for the lists); the scene draws only DRAWN_PARASITES of them.
 */
export function buildScene(live: ParasiteIn[] | null, apps: AppIn[]): Scene {
  const slots = SCENE.slots;
  const used = new Set<number>();
  const bodies: Body[] = [];
  const islands: Island[] = [];
  const fits = (k: number, stage: Body['stage']) =>
    !used.has(k) && bodies.every((b) => !overlaps(b, { x: slots[k][0], y: slots[k][1], stage }));
  const take = (k: number, stage: Body['stage']) => {
    used.add(k);
    bodies.push({ x: slots[k][0], y: slots[k][1], stage });
    return slots[k];
  };

  if (live) {
    const companies = live.map((c) => c.company);
    const stage = stageFor(companies.length);
    const [x, y] = take(0, stage);
    islands.push({ id: 'this-phone', label: 'This phone', sprite: `creature_01_${stage}`, x, y, parasites: parasites(companies) });
  }
  const shown = apps.slice(0, MAX_PETS).sort((a, b) => (a.app < b.app ? -1 : a.app > b.app ? 1 : 0));
  const placed: Island[] = [];
  for (const a of shown) {
    const stage = stageFor(a.companies.length);
    let k = crc32(a.app) % Math.min(slots.length, shown.length + 1);
    let tries = 0;
    while (!fits(k, stage) && tries < slots.length) {
      k = (k + 1) % slots.length;
      tries++;
    }
    if (!fits(k, stage)) continue;
    const [x, y] = take(k, stage);
    const sprite = `creature_${PRESETS[hash(a.app) % PRESETS.length]}_${stage}` as SpriteName;
    placed.push({ id: a.app, label: a.label, sprite, x, y, parasites: parasites(a.companies) });
  }
  // Keep the caller's order (most trackers first) for the lists.
  const order = new Map(apps.map((a, i) => [a.app, i]));
  islands.push(...placed.sort((p, q) => order.get(p.id)! - order.get(q.id)!));
  return { islands, hiddenApps: apps.length - placed.length };
}
