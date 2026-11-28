// @ts-nocheck -- node:test types need @types/node, which the app does not install.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildScene, freeSlots } from '../pixel/scene';

test('free slots keep creatures apart and start with slot 0', () => {
  const s = freeSlots();
  assert.deepEqual(s[0], [124, 434]);
  for (const [i, a] of s.entries()) for (const b of s.slice(i + 1)) assert.ok(Math.abs(a[0] - b[0]) >= 30 || Math.abs(a[1] - b[1]) >= 24);
});

test('live data makes one This phone island, capped at 6 parasites', () => {
  const live = Array.from({ length: 9 }, (_, i) => ({ company: `Co${i}` }));
  const { islands, hiddenApps } = buildScene(live, []);
  assert.equal(islands.length, 1);
  assert.equal(islands[0].label, 'This phone');
  assert.equal(islands[0].parasites.length, 6);
  assert.equal(hiddenApps, 0);
  for (const p of islands[0].parasites) assert.ok(p.x >= 34 && p.x <= 286 && Number.isInteger(p.y));
});

test('report apps get their own islands; extra apps are counted, not drawn', () => {
  const apps = Array.from({ length: 40 }, (_, i) => ({ app: `com.a${i}`, label: `A${i}`, companies: ['G', 'M', 'T', 'X'] }));
  const { islands, hiddenApps } = buildScene(null, apps);
  assert.equal(islands.length + hiddenApps, 40);
  assert.ok(islands.every((i) => i.parasites.length === 3 && i.id !== 'this-phone'));
  assert.equal(new Set(islands.map((i) => `${i.x},${i.y}`)).size, islands.length);
});

test('no data, no islands', () => {
  assert.deepEqual(buildScene(null, []), { islands: [], hiddenApps: 0 });
});
