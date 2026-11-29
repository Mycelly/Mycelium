// Brain rules (B2): findings from the snapshot data only. No LLM here. Node 20+, no deps.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TRACKERS_FILE = process.env.TRACKERS ?? path.join(HERE, '../../engine/src/main/assets/trackers.json');
export const BADLIST_DIR = process.env.BADLISTS ?? path.join(HERE, 'badlists');
export const APPS_FILE = process.env.APPS_FILE ?? path.join(HERE, '../../mobile/src/ui/apps.ts');
export const STATE_FILE = process.env.STATE_FILE ?? path.join(HERE, 'out/state.json');

const SEV = { high: 0, medium: 1, low: 2 };
const MAX_EVIDENCE = 10;
const MAX_ACTION = 50;
export const PERMISSION_WINDOW_MS = 60_000;

export const norm = (d) => String(d).trim().toLowerCase().replace(/\.+$/, '');

/** Same walk as Trackers.kt: a.b.x.com, b.x.com, x.com, com; first hit wins. */
export function matchSuffix(domain, table) {
  const parts = norm(domain).split('.');
  for (let i = 0; i < parts.length; i++) {
    const key = parts.slice(i).join('.');
    if (key && Object.hasOwn(table, key)) return { key, value: table[key] };
  }
  return null;
}

export function loadTrackers(file = TRACKERS_FILE) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

/** badlists/*.txt: one domain per line, '#' comments. List name = file name. */
export function loadBadlists(dir = BADLIST_DIR) {
  const lists = {};
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith('.txt'));
  } catch {
    return lists;
  }
  for (const n of names) {
    const table = {};
    for (const line of fs.readFileSync(path.join(dir, n), 'utf8').split(/\r?\n/)) {
      const d = norm(line.replace(/#.*/, ''));
      if (d) table[d] = true;
    }
    lists[n.replace(/\.txt$/, '')] = table;
  }
  return lists;
}

/** Bundle ID -> readable name, read from the app's list (mobile/src/ui/apps.ts). */
export function loadAppNames(file = APPS_FILE) {
  try {
    const t = fs.readFileSync(file, 'utf8');
    return Object.fromEntries([...t.matchAll(/^\s*'([^']+)':\s*'([^']+)',/gm)].map((m) => [m[1], m[2]]));
  } catch {
    return {};
  }
}
const APP_NAMES = loadAppNames();

/** Known name, else the last part of a bundle ID ("com.example.notes" -> "Notes"), else as given. */
export function appLabel(id, names = APP_NAMES) {
  const s = String(id).trim();
  if (Object.hasOwn(names, s)) return names[s];
  if (!/^[\w-]+(\.[\w-]+)+$/.test(s)) return s;
  const last = s.split('.').at(-1);
  return last[0].toUpperCase() + last.slice(1);
}

export function loadState(file = STATE_FILE) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Keeps only the last snapshot's domain names (no timestamps, no apps). */
export function saveState(state, file = STATE_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state));
}

/** Seconds or ms numbers, or date strings -> ms; null when unknown. */
export function toMs(ts) {
  if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
  if (typeof ts === 'string') {
    const t = Date.parse(ts);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

const localHour = (ms) => new Date(ms).getHours();
const pad = (n) => String(n).padStart(2, '0');
/** Local "YYYY-MM-DD HH:MM". */
export const localClock = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const offsetDate = (ms, min) => new Date(ms + min * 60_000);
/** "YYYY-MM-DD HH:MM" at a fixed offset from UTC (minutes). */
export const offsetClock = (ms, min) => offsetDate(ms, min).toISOString().slice(0, 16).replace('T', ' ');
const isNight = (ms, hourOf) => ms !== null && hourOf(ms) < 6;
const groupBy = (xs, f) => {
  const m = new Map();
  for (const x of xs) m.set(f(x), [...(m.get(f(x)) ?? []), x]);
  return m;
};
const uniq = (xs) => [...new Set(xs)];
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function capEvidence(lines) {
  if (lines.length <= MAX_EVIDENCE) return lines;
  return [...lines.slice(0, MAX_EVIDENCE), `and ${lines.length - MAX_EVIDENCE} more`];
}

// Permission -> words in app names / bundle IDs that usually need it. Unknown permissions are not judged.
const FITS = {
  location: ['map', 'weather', 'uber', 'bolt', 'lyft', 'taxi', 'ride', 'deliver', 'food', 'wolt', 'glovo', 'fit',
    'run', 'strava', 'bike', 'travel', 'booking', 'airbnb', 'find', 'navig', 'transit', 'gps', 'camera', 'photo',
    'tinder', 'bumble', 'snapchat', 'instagram', 'whatsapp', 'telegram', 'facebook', 'google', 'apple'],
  camera: ['camera', 'photo', 'scan', 'video', 'snap', 'instagram', 'facebook', 'whatsapp', 'telegram', 'viber',
    'messag', 'chat', 'zoom', 'meet', 'teams', 'skype', 'facetime', 'bank', 'pay', 'tiktok', 'qr', 'doc', 'notes'],
  microphone: ['voice', 'call', 'phone', 'record', 'music', 'shazam', 'zoom', 'meet', 'teams', 'skype', 'facetime',
    'whatsapp', 'telegram', 'viber', 'signal', 'discord', 'messag', 'chat', 'snap', 'instagram', 'tiktok', 'video',
    'camera', 'translate', 'siri', 'assistant', 'google', 'notes'],
  contacts: ['contact', 'phone', 'messag', 'chat', 'mail', 'whatsapp', 'telegram', 'viber', 'signal', 'facetime',
    'skype', 'calendar', 'linkedin', 'facebook', 'outlook', 'gmail'],
  photos: ['photo', 'camera', 'gallery', 'edit', 'instagram', 'facebook', 'snap', 'whatsapp', 'telegram', 'messag',
    'chat', 'tiktok', 'pinterest', 'drive', 'dropbox', 'icloud', 'cloud', 'notes', 'mail'],
};
const PERM_ALIAS = { photo: 'photos', photolibrary: 'photos', medialibrary: 'photos', mic: 'microphone',
  audio: 'microphone', gps: 'location', locationservices: 'location', addressbook: 'contacts' };
const PERM_WORD = { camera: 'the camera', microphone: 'the microphone' };
// What a permission or a tracker category can reveal (stated as "can", never as "did").
export const REVEALS = {
  location: 'Location shows where you are and where you go.',
  camera: 'The camera can show where you are and who is with you.',
  microphone: 'The microphone can pick up what is said near the phone.',
  contacts: 'Contacts show who you know and their phone numbers.',
  photos: 'Photos can show faces and places, and often where and when they were taken.',
  ads: 'which apps you use and when, to build an ad profile',
  analytics: 'how and when you use your apps',
  social: 'your app use, which it can link to your social account',
  fingerprinting: 'details of your device that can recognise it across apps',
};
const SETTINGS_NAME = { location: 'Location Services', camera: 'Camera', microphone: 'Microphone',
  contacts: 'Contacts', photos: 'Photos' };

export const normPermission = (p) => {
  const k = String(p).toLowerCase().replace(/[^a-z]/g, '');
  return PERM_ALIAS[k] ?? k;
};

const permFix = (app, perm) => [
  `On the iPhone: Settings > Privacy & Security > ${SETTINGS_NAME[perm] ?? perm} > ${app}: turn it off or choose "Never" / "While Using".`,
  'On Android: Settings > Apps > ' + app + ' > Permissions.',
  'If you do not use the app, delete it.',
];

// Safety notes an AI rewrite must never drop (see mustKeepOf).
export const SAFETY_NOTES = ['blocks for every app and website, not one app', 'check your apps still work'];
const blockFix = (what) => [
  `Tap Block to stop ${what} on this network list (${SAFETY_NOTES[0]}).`,
  `Check your apps still work afterwards; undo the block if one breaks.`,
];

/** "Settings > A > B" paths in a text as written (spaces tidied). */
export function rawPaths(text) {
  return [...String(text).matchAll(/Settings(?:\s*>\s*[^>:,.;"\n]+)+/g)].map((m) =>
    m[0].split('>').map((s) => s.trim()).join(' > '));
}

/** What every fix text must keep: its Settings paths and the safety notes it has. */
export function mustKeepOf(fix = []) {
  const all = fix.join('\n').toLowerCase();
  return [...new Set(fix.flatMap(rawPaths)), ...SAFETY_NOTES.filter((n) => all.includes(n))];
}

/**
 * Runs every rule. Pure apart from the options: returns {summary, findings, state}.
 * opts: trackers, badlists, prev (last state or null), hourOf(ms) -> 0..23, now (ms).
 */
export function analyze(snap, opts = {}) {
  const trackers = opts.trackers ?? {};
  const badlists = opts.badlists ?? {};
  // Phone's offset from UTC (minutes) when sent, so times read as on the phone; else the brain's own zone.
  const off = Number.isFinite(snap.utcOffsetMinutes) ? snap.utcOffsetMinutes : null;
  const hourOf = opts.hourOf ?? (off === null ? localHour : (ms) => offsetDate(ms, off).getUTCHours());
  const prev = opts.prev ?? null;
  const clockOf = opts.clockOf ?? (off === null ? localClock : (ms) => offsetClock(ms, off));
  const timeOf = (ms) => clockOf(ms).slice(-5);
  const names = opts.appNames ?? APP_NAMES;
  const label = (id) => appLabel(id, names);
  const withId = (id) => (label(id) === String(id) ? String(id) : `${label(id)} (${id})`);
  const blockedTable = Object.fromEntries((snap.blocked ?? []).map((d) => [norm(d), true]));
  const isBlocked = (d) => matchSuffix(d, blockedTable) !== null;
  const blockable = (ds) => uniq(ds.map(norm)).filter((d) => !isBlocked(d)).slice(0, MAX_ACTION);
  const blockAction = (ds) => {
    const domains = blockable(ds);
    return domains.length ? { type: 'block', domains } : null;
  };

  const lookups = (snap.lookups ?? []).map((l) => {
    const domain = norm(l.domain);
    const hit = l.company ? null : matchSuffix(domain, trackers);
    const company = l.company ?? hit?.value.company ?? null;
    const category = l.category ?? hit?.value.category ?? null;
    const blocked = l.status === 'blocked' || isBlocked(domain);
    return { domain, company, category, ms: toMs(l.timestamp), blocked, app: typeof l.app === 'string' && l.app ? l.app : null };
  });
  const trackerLookups = lookups.filter((l) => l.company);
  const findings = [];

  // 1) Top companies.
  const byCompany = new Map();
  for (const l of trackerLookups) {
    const c = byCompany.get(l.company) ?? { company: l.company, hits: 0, domains: new Set(), open: new Set(), category: null };
    c.hits++;
    c.category ??= l.category;
    c.domains.add(l.domain);
    if (!l.blocked) c.open.add(l.domain);
    byCompany.set(l.company, c);
  }
  const top = [...byCompany.values()].sort((a, b) => b.hits - a.hits || a.company.localeCompare(b.company)).slice(0, 5);
  if (top.length) {
    const share = Math.round((trackerLookups.length / Math.max(lookups.length, 1)) * 100);
    findings.push({
      id: 'top-companies',
      severity: share >= 30 ? 'medium' : 'low',
      title: `${top[0].company} got the most tracker lookups`,
      detail: `${plural(trackerLookups.length, 'tracker lookup')} (${share}% of all lookups) went to ` +
        `${plural(byCompany.size, 'company', 'companies')}. These are the top ${top.length}.` +
        (REVEALS[top[0].category] ? ` ${top[0].company} (${top[0].category}) can see ${REVEALS[top[0].category]}.` : ''),
      about: top.map((c) => c.company),
      evidence: top.map((c) => `${c.company}: ${plural(c.hits, 'lookup')} (${[...c.domains].slice(0, 3).join(', ')})`),
      fix: blockFix('these companies\' tracker domains'),
      action: blockAction(top.flatMap((c) => [...c.open])),
    });
  }

  // 2) New domains vs last run (same device only).
  const domainsNow = uniq(lookups.map((l) => l.domain)).sort();
  if (prev && Array.isArray(prev.domains) && (prev.device ?? null) === (snap.device ?? null)) {
    const before = new Set(prev.domains);
    const fresh = domainsNow.filter((d) => !before.has(d));
    const freshTrackers = fresh.filter((d) => lookups.some((l) => l.domain === d && l.company));
    if (fresh.length) {
      const co = (d) => lookups.find((l) => l.domain === d)?.company;
      findings.push({
        id: 'new-domains',
        severity: freshTrackers.length ? 'medium' : 'low',
        title: freshTrackers.length
          ? `${plural(freshTrackers.length, 'new tracker domain')} since the last check`
          : `${plural(fresh.length, 'new domain')} since the last check`,
        detail: `${plural(fresh.length, 'domain')} showed up that were not in the last snapshot` +
          (freshTrackers.length ? `, ${freshTrackers.length} of them known trackers.` : ', none of them known trackers.') +
          ' A new app or an app update often explains this.',
        about: [...uniq(freshTrackers.map(co)), ...fresh.slice(0, 3)],
        evidence: capEvidence([...freshTrackers.map((d) => `${d} (${co(d)})`), ...fresh.filter((d) => !freshTrackers.includes(d))]),
        fix: freshTrackers.length
          ? ['Think about which app you installed or updated recently.', ...blockFix('the new tracker domains')]
          : ['Think about which app you installed or updated recently. Nothing to block from our list.'],
        action: blockAction(freshTrackers),
      });
    }
  }

  // 3) Night activity 00-06.
  const night = lookups.filter((l) => isNight(l.ms, hourOf));
  if (night.length) {
    const nightTrackers = night.filter((l) => l.company);
    const companies = uniq(nightTrackers.map((l) => l.company));
    findings.push({
      id: 'night-activity',
      severity: nightTrackers.length >= 10 ? 'medium' : 'low',
      title: `${plural(night.length, 'lookup')} between 00:00 and 06:00`,
      detail: `The phone made ${plural(night.length, 'lookup')} at night` +
        (nightTrackers.length
          ? `, ${nightTrackers.length} of them to ${plural(companies.length, 'tracker company', 'tracker companies')} ` +
            `(${companies.join(', ')}), first at ${timeOf(Math.min(...nightTrackers.map((l) => l.ms)))}.`
          : ', none to known trackers.') +
        ' Some is normal (backups, updates, mail); tracker lookups at night show apps were running in the background.',
      about: companies.length ? companies : uniq(night.map((l) => l.domain)).slice(0, 3),
      evidence: capEvidence(
        [...groupBy(night, (l) => l.domain)].sort((a, b) => b[1].length - a[1].length)
          .map(([d, ls]) => `${d}${ls[0].company ? ` (${ls[0].company})` : ''}: ${plural(ls.length, 'lookup')}`),
      ),
      fix: [
        'iPhone: Settings > General > Background App Refresh, turn it off for apps that do not need it.',
        'Android: Settings > Apps > (app) > Battery, set "Restricted".',
        ...(nightTrackers.length ? blockFix('the night tracker domains') : []),
      ],
      action: blockAction(nightTrackers.map((l) => l.domain)),
    });
  }

  // 4) Permission use at night, 5) permission that doesn't fit the app.
  const access = (snap.access ?? []).map((a) => ({ app: a.app, perm: normPermission(a.permission), ms: toMs(a.timestamp) }));
  const word = (perm) => PERM_WORD[perm] ?? perm;
  const reveal = (perm) => (REVEALS[perm] && !['ads', 'analytics', 'social', 'fingerprinting'].includes(perm) ? ` ${REVEALS[perm]}` : '');
  const permEvidence = (rows) => capEvidence(rows.map((r) => `${withId(r.app)}, ${r.perm}${r.ms !== null ? `, ${clockOf(r.ms)}` : ''}`));
  for (const rows of groupBy(access.filter((a) => isNight(a.ms, hourOf)), (a) => `${a.app}\u0000${a.perm}`).values()) {
    const { app, perm } = rows[0];
    const times = rows.map((r) => r.ms).sort((a, b) => a - b).map(timeOf);
    findings.push({
      id: `night-permission-${slug(app)}-${slug(perm)}`,
      severity: perm === 'camera' || perm === 'microphone' ? 'high' : 'medium',
      title: `${label(app)} used ${word(perm)} at ${times[0]}` + (times.length > 1 ? ` and ${plural(times.length - 1, 'more time')}` : ''),
      detail: `${label(app)} used ${word(perm)} at ${times.join(', ')} (between 00:00 and 06:00).${reveal(perm)} ` +
        'If you were not using the app then, check this permission.',
      about: [label(app), perm, ...times],
      evidence: permEvidence(rows),
      fix: permFix(label(app), perm),
      action: null,
    });
  }
  for (const rows of groupBy(access, (a) => `${a.app}\u0000${a.perm}`).values()) {
    const { app, perm } = rows[0];
    const words = FITS[perm];
    if (!words) continue;
    const name = `${app} ${label(app)}`.toLowerCase();
    if (words.some((w) => name.includes(w))) continue;
    const times = rows.filter((r) => r.ms !== null).map((r) => r.ms).sort((a, b) => a - b).map(timeOf);
    findings.push({
      id: `odd-permission-${slug(app)}-${slug(perm)}`,
      severity: 'medium',
      title: `${label(app)} used ${word(perm)}, which may not fit what the app does`,
      detail: `${label(app)} used ${word(perm)} ${times.length ? `at ${times.join(', ')}` : plural(rows.length, 'time')}.` +
        `${reveal(perm)} From its name, this kind of app may not need it. This is a guess from the name only; ` +
        'you know what you use the app for.',
      about: [label(app), perm, ...times],
      evidence: permEvidence(rows),
      fix: permFix(label(app), perm),
      action: null,
    });
  }

  // 5b) Permission then trackers: same app looked up tracker domains within 60 s after using a permission.
  // Needs lookups with an app (Route B report data); live lookups have no app and never match.
  const appTrackers = trackerLookups.filter((l) => l.app && l.ms !== null);
  for (const rows of groupBy(access.filter((a) => SETTINGS_NAME[a.perm] && a.ms !== null), (a) => `${a.app}\u0000${a.perm}`).values()) {
    const { app, perm } = rows[0];
    const pairs = rows.sort((a, b) => a.ms - b.ms).map((r) => ({
      ms: r.ms,
      hits: appTrackers.filter((l) => l.app === app && l.ms >= r.ms && l.ms - r.ms <= PERMISSION_WINDOW_MS),
    })).filter((p) => p.hits.length);
    if (!pairs.length) continue;
    const companies = uniq(pairs.flatMap((p) => p.hits.map((l) => l.company)));
    const first = pairs[0];
    findings.push({
      id: `permission-then-trackers-${slug(app)}-${slug(perm)}`,
      severity: 'medium',
      title: `${label(app)} looked up ${plural(companies.length, 'tracker company', 'tracker companies')} right after using ${word(perm)}`,
      detail: `${label(app)} used ${word(perm)} at ${timeOf(first.ms)}` +
        (pairs.length > 1 ? ` (and ${plural(pairs.length - 1, 'more time')})` : '') +
        ` and within 60 seconds looked up domains of ${companies.join(', ')}.${reveal(perm)} ` +
        'This shows the timing only; the report does not show what was sent.',
      about: [label(app), perm, timeOf(first.ms), ...companies],
      evidence: capEvidence(pairs.flatMap((p) => [
        `${withId(app)}, ${perm}, ${clockOf(p.ms)}`,
        ...[...groupBy(p.hits, (l) => l.company)].map(([c, ls]) =>
          `then ${c}: ${uniq(ls.map((l) => l.domain)).join(', ')} (+${Math.round((Math.min(...ls.map((l) => l.ms)) - p.ms) / 1000)} s)`),
      ])),
      fix: permFix(label(app), perm),
      action: null,
    });
  }

  // 6) Apps with most companies (Route B report data only).
  const appRows = (snap.apps ?? []).map((a) => {
    const hits = uniq((a.domains ?? []).map(norm)).map((d) => ({ d, t: matchSuffix(d, trackers) })).filter((x) => x.t);
    return { app: a.app, companies: uniq(hits.map((x) => x.t.value.company)), domains: hits.map((x) => x.d), category: hits[0]?.t.value.category ?? null };
  }).filter((a) => a.companies.length).sort((a, b) => b.companies.length - a.companies.length || a.app.localeCompare(b.app));
  for (const a of appRows.slice(0, 3)) {
    findings.push({
      id: `app-companies-${slug(a.app)}`,
      severity: a.companies.length >= 5 ? 'medium' : 'low',
      title: `${label(a.app)} contacts ${plural(a.companies.length, 'tracker company', 'tracker companies')}`,
      detail: `In the imported report ${withId(a.app)} looked up domains of ` +
        `${plural(a.companies.length, 'tracker company', 'tracker companies')}: ${a.companies.join(', ')}.` +
        (REVEALS[a.category] ? ` ${a.companies[0]} (${a.category}) can see ${REVEALS[a.category]}.` : ''),
      about: [label(a.app), ...a.companies],
      evidence: capEvidence(a.companies.map((c) => `${c}: ${a.domains.filter((d) => matchSuffix(d, trackers).value.company === c).join(', ')}`)),
      fix: [
        `iPhone: Settings > Privacy & Security > Tracking, turn off "Allow Apps to Request to Track" or turn it off for ${label(a.app)}.`,
        ...blockFix(`${label(a.app)}'s tracker domains`),
      ],
      action: blockAction(a.domains),
    });
  }

  // 7) Bad-list matches.
  const allDomains = uniq([...domainsNow, ...(snap.apps ?? []).flatMap((a) => (a.domains ?? []).map(norm))]);
  for (const [list, table] of Object.entries(badlists)) {
    const hits = allDomains.map((d) => ({ d, m: matchSuffix(d, table) })).filter((x) => x.m);
    if (!hits.length) continue;
    const apps = (d) => (snap.apps ?? []).filter((a) => (a.domains ?? []).map(norm).includes(d)).map((a) => a.app);
    findings.push({
      id: `badlist-${slug(list)}`,
      severity: 'high',
      title: `${plural(hits.length, 'domain')} on the "${list}" list`,
      detail: `The phone looked up ${hits.slice(0, 3).map(({ d }) => d + (apps(d).length ? ` (from ${apps(d).map(label).join(', ')})` : '')).join(', ')}` +
        `${hits.length > 3 ? ` and ${hits.length - 3} more` : ''}, which the "${list}" list marks as bad. ` +
        'A match is a sign to check, not proof.',
      about: hits.map((x) => x.d).slice(0, 3),
      evidence: capEvidence(hits.map(({ d, m }) => `${d} (matches ${m.key}${apps(d).length ? `, from ${apps(d).map(withId).join(', ')}` : ''})`)),
      fix: [
        'Look for apps you do not recognise and delete them.',
        'iPhone: Settings > General > VPN & Device Management, remove profiles you did not install.',
        ...blockFix('these domains'),
      ],
      action: blockAction(hits.map((x) => x.d)),
    });
  }

  findings.sort((a, b) => SEV[a.severity] - SEV[b.severity] || a.id.localeCompare(b.id));
  const counts = ['high', 'medium', 'low'].map((s) => [s, findings.filter((f) => f.severity === s).length]).filter(([, n]) => n);
  const summary =
    `${plural(lookups.length, 'lookup')}, ${plural(trackerLookups.length, 'tracker lookup')} to ` +
    `${plural(byCompany.size, 'company', 'companies')}. ` +
    (findings.length
      ? `${plural(findings.length, 'finding')} (${counts.map(([s, n]) => `${n} ${s}`).join(', ')}).`
      : 'No known signs found.') +
    (Object.keys(badlists).length && !findings.some((f) => f.id.startsWith('badlist-')) ? ' No bad-list matches.' : '');

  return {
    summary,
    findings: findings.map((f) => ({ ...f, mustKeep: mustKeepOf(f.fix) })),
    state: { device: snap.device ?? null, savedAt: new Date(opts.now ?? Date.now()).toISOString(), domains: domainsNow },
  };
}
