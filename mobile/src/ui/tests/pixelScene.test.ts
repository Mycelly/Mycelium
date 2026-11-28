// @ts-nocheck -- node:test types need @types/node, which the app does not install.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SCENE } from '../pixel/atlas';
import { buildScene, crc32, overlaps, parasiteSpot } from '../pixel/scene';

const stage = (i) => (i.sprite.endsWith('s4') ? 's4' : 's2');
const onSlot = (i) => SCENE.slots.some(([x, y]) => x === i.x && y === i.y);

test('crc32 matches java.util.zip.CRC32', () => {
  assert.equal(crc32('123456789'), 0xcbf43926);
  assert.equal(crc32(''), 0);
});

test('live data: one This phone creature on slot 0, all companies kept, 3 drawn spots', () => {
  const live = Array.from({ length: 9 }, (_, i) => ({ company: `Co${i}` }));
  const { islands, hiddenApps } = buildScene(live, []);
  assert.equal(islands.length, 1);
  const [phone] = islands;
  assert.equal(phone.label, 'This phone');
  assert.deepEqual([phone.x, phone.y], [...SCENE.slots[0]]);
  assert.equal(phone.sprite, 'creature_01_s4');
  assert.equal(phone.parasites.length, 9);
  assert.equal(hiddenApps, 0);
  // Android offsets for a 52 x 60 sprite: (-23, -30), (23, -20), (2, -56), then +8 for the snoop anchor.
  assert.deepEqual([0, 1, 2].map((n) => parasiteSpot(phone, n)), [[101, 412], [147, 422], [126, 386]]);
});

test('report apps stand on slots, never overlap, and get the same places every time', () => {
  const apps = Array.from({ length: 40 }, (_, i) => ({ app: `com.a${i}`, label: `A${i}`, companies: i % 2 ? ['G'] : ['G', 'M', 'T'] }));
  const a = buildScene([{ company: 'G' }], apps);
  const b = buildScene([{ company: 'G' }], [...apps].reverse());
  assert.equal(a.islands.length + a.hiddenApps, 41);
  assert.ok(a.islands.length <= 17 && a.islands.every(onSlot));
  for (const [n, p] of a.islands.entries())
    for (const q of a.islands.slice(n + 1)) assert.ok(!overlaps({ ...p, stage: stage(p) }, { ...q, stage: stage(q) }), `${p.id} / ${q.id}`);
  const spot = (s) => new Map(s.islands.map((i) => [i.id, `${i.x},${i.y}`]));
  for (const [id, at] of spot(b)) if (spot(a).has(id)) assert.equal(spot(a).get(id), at);
});

test('stage follows companies: 1 = s2, 2+ = s4', () => {
  const { islands } = buildScene(null, [{ app: 'x.one', label: 'One', companies: ['G'] }, { app: 'x.two', label: 'Two', companies: ['G', 'M'] }]);
  assert.deepEqual(islands.map(stage), ['s2', 's4']);
});

test('no data, no islands', () => {
  assert.deepEqual(buildScene(null, []), { islands: [], hiddenApps: 0 });
});
