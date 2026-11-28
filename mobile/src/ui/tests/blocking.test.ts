// @ts-nocheck -- node:test types need @types/node, which the app does not install.
// Run from mobile/: node --import ./src/capture/tests/register.mjs --test "src/ui/tests/*.test.ts"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mockContacts } from '../../mocks';
import { blockingView, onList } from '../blockingView';

const none = new Set<string>();

test('demo data: tracker domains not blocked need blocking; blocked ones do not', () => {
  const v = blockingView(mockContacts, none, none);
  const status = Object.fromEntries(v.domains.map((d) => [d.domain, d.status]));
  assert.equal(status['googleads.g.doubleclick.net'], 'blocked');
  assert.equal(status['app.adjust.com'], 'blocked');
  assert.equal(status['graph.facebook.com'], 'needs');
  assert.equal(status['api.weather.com'], undefined); // not a tracker
  assert.equal(v.needsDomains, 9);
  assert.equal(v.needsCompanies, 6); // Adjust is fully blocked
  assert.deepEqual(v.companies[0], { company: 'Google', category: 'analytics', needs: 3, domains: 4, needsHits: 3 });
});

test('your block list covers subdomains; pending wins', () => {
  const v = blockingView(mockContacts, new Set(['facebook.com']), new Set(['connect.facebook.net']));
  const s = Object.fromEntries(v.domains.map((d) => [d.domain, d.status]));
  assert.equal(s['graph.facebook.com'], 'yours');
  assert.equal(s['connect.facebook.net'], 'pending');
  assert.equal(v.companies.find((c) => c.company === 'Meta')?.needs, 0);
});

test('latest lookup decides "blocked"', () => {
  const c = (status, ts) => ({ domain: 'x.tracker.example', company: 'T', category: 'ads', timestamp: ts, status });
  assert.equal(blockingView([c('blocked', '2026-01-01T00:00:01Z'), c('default', '2026-01-01T00:00:02Z')], none, none).domains[0].status, 'needs');
  assert.equal(blockingView([c('default', '2026-01-01T00:00:01Z'), c('blocked', '2026-01-01T00:00:02Z')], none, none).domains[0].status, 'blocked');
});

test('onList walks parents', () => {
  assert.equal(onList('a.b.x.com', new Set(['x.com'])), true);
  assert.equal(onList('notx.com', new Set(['x.com'])), false);
});

test('Mycelium server: a blocked lookup not on your list shows Block again (after Undo); NextDNS keeps "Blocked by DNS"', () => {
  const at = '2026-11-28T10:00:00.000Z';
  const contacts = [{ timestamp: at, domain: 'graph.facebook.com', company: 'Meta', category: 'social', status: 'blocked' }];
  const mycelium = blockingView(contacts, none, none, false);
  assert.equal(mycelium.domains[0].status, 'needs');
  assert.equal(mycelium.needsDomains, 1);
  assert.equal(blockingView(contacts, new Set(['facebook.com']), none, false).domains[0].status, 'yours');
  assert.equal(blockingView(contacts, none, none, true).domains[0].status, 'blocked');
  assert.equal(blockingView(contacts, none, none).domains[0].status, 'blocked'); // default = NextDNS / demo
});
