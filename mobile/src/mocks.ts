// DEMO DATA. Fake, hand-written. Always label it as demo data in the UI.
import type { CaptureConfig, Contact, Summary } from './types';

export const DEMO_LABEL = 'Demo data: not from your phone';

export const mockConfig: CaptureConfig = { profileId: 'abc123', apiKey: 'demo-not-a-real-key' };

const t = (minutesAgo: number) => new Date(Date.UTC(2026, 10, 28, 12, 0) - minutesAgo * 60_000).toISOString();

// Live capture (NextDNS) has no app names: no `app` field.
export const mockContacts: Contact[] = [
  { domain: 'graph.facebook.com', company: 'Meta', category: 'social', timestamp: t(1), status: 'default' },
  { domain: 'app-measurement.com', company: 'Google', category: 'analytics', timestamp: t(2), status: 'default' },
  { domain: 'api.weather.com', company: null, category: null, timestamp: t(3), status: 'default' },
  { domain: 'googleads.g.doubleclick.net', company: 'Google', category: 'ads', timestamp: t(4), status: 'blocked' },
  { domain: 'firebaselogging-pa.googleapis.com', company: 'Google', category: 'analytics', timestamp: t(6), status: 'default' },
  { domain: 'api2.branch.io', company: 'Branch', category: 'analytics', timestamp: t(7), status: 'default' },
  { domain: 'www.apple.com', company: null, category: null, timestamp: t(9), status: 'default' },
  { domain: 'sdk.iad-01.braze.com', company: 'Braze', category: 'analytics', timestamp: t(11), status: 'default' },
  { domain: 'app.adjust.com', company: 'Adjust', category: 'analytics', timestamp: t(12), status: 'blocked' },
  { domain: 'i.instagram.com', company: null, category: null, timestamp: t(14), status: 'default' },
  { domain: 'analytics.tiktok.com', company: 'ByteDance', category: 'analytics', timestamp: t(16), status: 'default' },
  { domain: 'cdn.jsdelivr.net', company: null, category: null, timestamp: t(20), status: 'default' },
  { domain: 'settings.crashlytics.com', company: 'Google', category: 'analytics', timestamp: t(23), status: 'default' },
  { domain: 'connect.facebook.net', company: 'Meta', category: 'social', timestamp: t(31), status: 'default' },
  { domain: 'api.mixpanel.com', company: 'Mixpanel', category: 'analytics', timestamp: t(40), status: 'error' },
];

// App Privacy Report import (Route B) does have app names.
export const mockReportContacts: Contact[] = [
  { domain: 'graph.facebook.com', company: 'Meta', category: 'social', timestamp: t(60), status: 'default', app: 'com.burbn.instagram' },
  { domain: 'app-measurement.com', company: 'Google', category: 'analytics', timestamp: t(75), status: 'default', app: 'com.example.weather' },
  { domain: 'api2.branch.io', company: 'Branch', category: 'analytics', timestamp: t(90), status: 'default', app: 'com.example.shop' },
  { domain: 'analytics.tiktok.com', company: 'ByteDance', category: 'analytics', timestamp: t(120), status: 'default', app: 'com.zhiliaoapp.musically' },
  { domain: 'api.weather.com', company: null, category: null, timestamp: t(130), status: 'default', app: 'com.example.weather' },
];

// Sample report permission uses. Weather uses location 20 s before it looks up app-measurement.com (Google).
const ts = (minutesAgo: number, secondsEarlier = 0) => new Date(Date.parse(t(minutesAgo)) - secondsEarlier * 1000).toISOString();
export const mockReportAccess: { app: string; permission: string; timestamp: string }[] = [
  { app: 'com.burbn.instagram', permission: 'camera', timestamp: t(180) },
  { app: 'com.example.weather', permission: 'location', timestamp: ts(75, 20) },
  { app: 'com.example.shop', permission: 'location', timestamp: t(95) },
  { app: 'com.burbn.instagram', permission: 'photos', timestamp: t(240) },
];

export const mockSummary: Summary = {
  totalRequests: 15,
  trackerRequests: 11,
  updatedAt: t(0),
  companies: [
    { company: 'Google', category: 'analytics', hits: 4, domains: ['app-measurement.com', 'googleads.g.doubleclick.net', 'firebaselogging-pa.googleapis.com', 'settings.crashlytics.com'], apps: [], lastSeen: t(2) },
    { company: 'Meta', category: 'social', hits: 2, domains: ['graph.facebook.com', 'connect.facebook.net'], apps: [], lastSeen: t(1) },
    { company: 'Adjust', category: 'analytics', hits: 1, domains: ['app.adjust.com'], apps: [], lastSeen: t(12) },
    { company: 'Branch', category: 'analytics', hits: 1, domains: ['api2.branch.io'], apps: [], lastSeen: t(7) },
    { company: 'Braze', category: 'analytics', hits: 1, domains: ['sdk.iad-01.braze.com'], apps: [], lastSeen: t(11) },
    { company: 'ByteDance', category: 'analytics', hits: 1, domains: ['analytics.tiktok.com'], apps: [], lastSeen: t(16) },
    { company: 'Mixpanel', category: 'analytics', hits: 1, domains: ['api.mixpanel.com'], apps: [], lastSeen: t(40) },
  ],
};
