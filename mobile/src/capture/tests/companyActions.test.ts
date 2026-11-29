// @ts-nocheck -- node:test types need @types/node, which the app does not install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionsFor, APP_CHOICES, COMPANY_ACTIONS, IPHONE_TRACKING } from '../companyActions';
import { matchTracker, trackers } from '../trackers';

const all = () => [...Object.values(COMPANY_ACTIONS).flat(), APP_CHOICES, IPHONE_TRACKING];

test('every company with actions is a company on the tracker list', () => {
  const companies = new Set([...trackers.values()].map((t) => t.company));
  for (const name of Object.keys(COMPANY_ACTIONS)) assert.ok(companies.has(name), name);
});

test('links are https and never on a tracker domain (Block known trackers would refuse the page)', () => {
  assert.notEqual(matchTracker('www.appsflyer.com'), null); // the check itself works: such an opt-out page would be refused
  for (const a of all()) {
    assert.ok(a.url || a.steps, a.label);
    if (!a.url) continue;
    const u = new URL(a.url);
    assert.equal(u.protocol, 'https:', a.url);
    assert.equal(matchTracker(u.hostname), null, `${a.url} is on the tracker list`);
  }
});

test('labels fit one row (36 characters)', () => {
  for (const a of all()) assert.ok(a.label.length <= 36, a.label);
});

test('order: own actions, AppChoices only for ad companies, the iPhone setting always last', () => {
  const g = actionsFor('Google', 'analytics');
  assert.deepEqual(g, [...COMPANY_ACTIONS.Google, IPHONE_TRACKING]);
  assert.deepEqual(actionsFor('Criteo', 'ads'), [APP_CHOICES, IPHONE_TRACKING]);
  assert.deepEqual(actionsFor('Unknown Co'), [IPHONE_TRACKING]);
  assert.ok(!/stops? (all )?tracking|blocks? all/i.test(all().map((a) => `${a.label} ${a.steps ?? ''}`).join(' ')));
});
