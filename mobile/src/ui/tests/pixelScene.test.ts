// @ts-nocheck -- node:test types need @types/node, which the app does not install.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SCENE } from '../pixel/atlas';
import { buildScene, crc32, ORBIT_MS, orbitOf, orbitPoint, overlaps } from '../pixel/scene';

const stage = (i) => (i.sprite.endsWith('s4') ? 's4' : 's2');
const onSlot = (i) => SCENE.slots.some(([x, y]) => x === i.x && y === i.y);

test('crc32 matches java.util.zip.CRC32', () => {
  assert.equal(crc32('123456789'), 0xcbf43926);
  assert.equal(crc32(''), 0);
});

test('live data: one This phone creature on slot 0, all companies kept, parasites orbit close', () => {
  const live = Array.from({ length: 9 }, (_, i) => ({ company: `Co${i}` }));
  const { islands, hiddenApps } = buildScene(live, []);
  assert.equal(islands.length, 1);
  const [phone] = islands;
  assert.equal(phone.label, 'This phone');
  assert.deepEqual([phone.x, phone.y], [...SCENE.slots[0]]);
  assert.equal(phone.sprite, 'creature_01_s4');
  assert.equal(phone.parasites.length, 9);
  assert.equal(hiddenApps, 0);
  // s4 body 45 x 37: orbit centered 21 px above the feet, close to the body.
  const o = orbitOf(phone);
  assert.deepEqual(o, { cx: phone.x, cy: phone.y - 22, rx: 30, ry: 19 });
  assert.deepEqual(orbitPoint(o, 0, 3, 0), [phone.x + 30, phone.y - 22]);
  assert.deepEqual(orbitPoint(o, 0, 3, ORBIT_MS / 3), orbitPoint(o, 1, 3, 0));
  for (let t = 0; t < ORBIT_MS; t += 250) {
    const [x, y] = orbitPoint(o, 2, 3, t);
    assert.ok(Math.abs(x - o.cx) <= o.rx && Math.abs(y - o.cy) <= o.ry);
  }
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
