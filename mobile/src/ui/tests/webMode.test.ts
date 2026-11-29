// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// Web test mode fallbacks: secure store and saved checks in localStorage, Alert mapped to browser dialogs.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const store = await import('../../secureStore.web.ts');
const checks = await import('../../capture/appCheckFile.web.ts');
const { runWebAlert } = await import('../webAlert.web.ts');

test('web secure store: set, read async, sync read stays null (hydration), delete, strings only', async () => {
  assert.equal(await store.getItemAsync('demoMode'), null);
  await store.setItemAsync('demoMode', 'true');
  assert.equal(store.getItem('demoMode'), null);
  assert.equal(await store.getItemAsync('demoMode'), 'true');
  assert.equal(mem.get('mycelium.demoMode'), 'true');
  await store.deleteItemAsync('demoMode');
  assert.equal(await store.getItemAsync('demoMode'), null);
  await assert.rejects(store.setItemAsync('x', 1));
});

test('web saved checks: missing is null, write then read', async () => {
  assert.equal(await checks.readChecksText(), null);
  checks.writeChecksText('[]');
  assert.equal(await checks.readChecksText(), '[]');
});

const dialogs = (answers) => {
  const seen = [];
  return { seen, alert: (t) => seen.push(['alert', t]), confirm: (t) => (seen.push(['confirm', t]), answers.shift() ?? false) };
};

test('web alert: plain message and single button', () => {
  const d = dialogs([]);
  let ok = 0;
  runWebAlert('Nothing to export', 'No lookups.', undefined, d);
  runWebAlert('Hi', undefined, [{ text: 'OK', onPress: () => ok++ }], d);
  assert.deepEqual(d.seen, [['alert', 'Nothing to export\n\nNo lookups.'], ['alert', 'Hi']]);
  assert.equal(ok, 1);
});

test('web alert: confirm runs the action, no runs cancel', () => {
  let r = '';
  const btns = [{ text: 'Cancel', style: 'cancel', onPress: () => (r = 'cancel') }, { text: 'Block', style: 'destructive', onPress: () => (r = 'block') }];
  runWebAlert('Block?', 'msg', btns, dialogs([true]));
  assert.equal(r, 'block');
  runWebAlert('Block?', 'msg', btns, dialogs([false]));
  assert.equal(r, 'cancel');
});

test('web alert: several choices are offered in turn', () => {
  let r = '';
  const d = dialogs([false, true]);
  runWebAlert('Export domains', undefined, [{ text: 'CSV', onPress: () => (r = 'csv') }, { text: 'Text', onPress: () => (r = 'text') }, { text: 'Cancel', style: 'cancel' }], d);
  assert.equal(r, 'text');
  assert.deepEqual(d.seen.map((s) => s[1]), ['Export domains\n\nCSV?', 'Export domains\n\nText?']);
});
