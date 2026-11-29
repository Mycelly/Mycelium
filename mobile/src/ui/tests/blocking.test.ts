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

test('Shield: refused trackers are not "needs"; Allow exceptions and your list win; Undo targets the list entry', async () => {
  const { proofText } = await import('../blockingView');
  const at = (s) => `2026-11-28T10:00:0${s}.000Z`;
  const c = (domain, s, status = 'default', company = 'Mixpanel') => ({ domain, company, category: 'analytics', timestamp: at(s), status });
  const contacts = [c('api.mixpanel.com', 1, 'blocked'), c('cdn.mxpnl.com', 1), c('graph.facebook.com', 2, 'blocked', 'Meta'), c('ad.doubleclick.net', 3, 'blocked', 'Google')];
  const shield = { on: true, allow: new Set(['mxpnl.com']) };
  const v = blockingView(contacts, new Set(['facebook.com']), none, false, shield);
  const by = Object.fromEntries(v.domains.map((d) => [d.domain, d]));
  assert.equal(by['api.mixpanel.com'].status, 'shield');
  assert.equal(by['cdn.mxpnl.com'].status, 'allowed');
  assert.equal(by['cdn.mxpnl.com'].allowedBy, 'mxpnl.com');
  assert.equal(by['graph.facebook.com'].status, 'yours');
  assert.equal(by['graph.facebook.com'].blockedBy, 'facebook.com'); // Undo removes facebook.com, not the subdomain
  assert.equal(v.needsDomains, 0);
  assert.equal(proofText(by['api.mixpanel.com']), 'Confirmed: 1 lookup refused');
  assert.equal(proofText(by['cdn.mxpnl.com']), null);
  // Shield off: the same refused lookups need blocking again; pending on the list entry shows the spinner.
  const off = blockingView(contacts, none, new Set(['facebook.com']), false, { on: false, allow: new Set() });
  assert.equal(off.domains.find((d) => d.domain === 'api.mixpanel.com').status, 'needs');
  assert.equal(blockingView(contacts, new Set(['facebook.com']), new Set(['facebook.com']), false).domains.find((d) => d.domain === 'graph.facebook.com').status, 'pending');
});

test('proof: "Waiting for next lookup" until a refusal comes after the last allowed lookup', async () => {
  const { proofText } = await import('../blockingView');
  const c = (s, status) => ({ domain: 'x.ads.test', company: 'T', category: 'ads', timestamp: `2026-11-28T10:00:0${s}.000Z`, status });
  const yours = new Set(['ads.test']);
  const one = (rows) => proofText(blockingView(rows, yours, none, false).domains[0]);
  assert.equal(one([c(1, 'default')]), 'Waiting for next lookup');
  assert.equal(one([c(1, 'default'), c(2, 'blocked'), c(3, 'blocked')]), 'Confirmed: 2 lookups refused');
  assert.equal(one([c(1, 'blocked'), c(2, 'default')]), 'Waiting for next lookup'); // let through after: not proven
});

test('a failed change keeps its error after the follow-up list read succeeds; the next change clears it', async () => {
  const { blockErrors, shownBlockError } = await import('../blockingView');
  const run = (events) => events.reduce(blockErrors, {});
  const failed = run([{ type: 'change-start' }, { type: 'change-failed', message: 'Could not reach the Mycelium server.' }, { type: 'read-ok' }]);
  assert.equal(shownBlockError(failed), 'Could not reach the Mycelium server.');
  assert.equal(shownBlockError(blockErrors(failed, { type: 'change-start' })), undefined);
  // A read error shows until a read succeeds; a change error wins over it.
  const readFail = run([{ type: 'read-failed', message: 'read' }]);
  assert.equal(shownBlockError(readFail), 'read');
  assert.equal(shownBlockError(blockErrors(readFail, { type: 'read-ok' })), undefined);
  assert.equal(shownBlockError(blockErrors(readFail, { type: 'change-failed', message: 'change' })), 'change');
  assert.equal(shownBlockError(blockErrors(failed, { type: 'reset' })), undefined);
});
