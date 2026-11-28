// Mycelium website. The secret stays in this browser's localStorage and is only sent in the Authorization header.
import { appsWithTrackers, deriveId, mergeLogs, parsePrivacyReport, parseTrackers, SECRET_RE, summarize } from './lib.js';

const KEY = { secret: 'mycelium.secret', id: 'mycelium.id', stage: 'mycelium.stage' };
const EVERY_MS = 10_000;
const MAX_DELAY_MS = 60_000;
const LATE_MS = 5_000;
const DAY_MS = 24 * 3600_000;
const MAX_PAGES = 20;

const $ = (id) => document.getElementById(id);
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};
const CATEGORY = { ads: 'Advertising', analytics: 'Analytics', fingerprinting: 'Fingerprinting', social: 'Social' };
export const profileName = (id) => `Mycelium DNS · ${id.slice(0, 4)}`;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
function show(id, text) {
  const e = $(id);
  if (text !== undefined) e.textContent = text;
  e.hidden = false;
}
const hide = (id) => ($(id).hidden = true);

let trackers = null;
async function loadTrackers() {
  if (!trackers) trackers = parseTrackers(await (await fetch('/trackers.json')).json());
  return trackers;
}

// ---- Screens ----

function render() {
  const id = store.get(KEY.id);
  const secret = store.get(KEY.secret);
  const ok = id && secret && SECRET_RE.test(secret);
  const stage = ok ? store.get(KEY.stage) || 'install' : 'intro';
  for (const s of ['intro', 'install', 'dash']) $(s).hidden = s !== stage;
  if (stage !== 'dash') live.stop();
  if (stage === 'intro') {
    const ios = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
    $('not-iphone').hidden = ios;
  }
  if (stage === 'install') {
    $('profile-link').href = `/profile/${id}`;
    $('profile-name').textContent = profileName(id);
  }
  if (stage === 'dash') {
    $('my-id').textContent = id;
    $('remove-name').textContent = profileName(id);
    live.start(secret);
  }
}

function go(stage) {
  store.set(KEY.stage, stage);
  render();
  window.scrollTo(0, 0);
}

async function save(secret, id) {
  if (!store.set(KEY.secret, secret) || !store.set(KEY.id, id)) throw new Error('Safari did not let this page save data. Private Browsing is not supported.');
}

$('create').addEventListener('click', async () => {
  const btn = $('create');
  hide('create-error');
  if (store.get(KEY.secret)) return render(); // never replace a saved secret
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Creating your ID…';
  try {
    const res = await fetch('/new', { method: 'POST' });
    const body = await res.json();
    if (!res.ok || !SECRET_RE.test(body.secret) || (await deriveId(body.secret)) !== body.id) throw new Error('The server could not create an ID. Try again.');
    await save(body.secret, body.id);
    go('install');
  } catch (e) {
    show('create-error', e instanceof TypeError ? 'Could not reach the Mycelium server. Check the internet connection.' : e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
});

$('restore').addEventListener('click', async () => {
  hide('restore-error');
  const secret = $('restore-input').value.trim();
  if (!SECRET_RE.test(secret)) return show('restore-error', 'That is not a Mycelium secret. It has 43 letters, digits, - and _.');
  try {
    await save(secret, await deriveId(secret));
    $('restore-input').value = '';
    go('dash');
  } catch (e) {
    show('restore-error', e.message);
  }
});

$('to-dash').addEventListener('click', () => go('dash'));
$('show-install').addEventListener('click', () => go('install'));

$('copy-secret').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(store.get(KEY.secret) ?? '');
    show('copy-note', 'Copied. Keep it private: anyone with it can read your lookups for 24 hours.');
  } catch {
    show('copy-note', 'Copying was blocked by the browser.');
  }
});

$('forget').addEventListener('click', () => {
  const ok = confirm('Forget your ID on this browser? Without the secret you cannot read these lookups again; the server deletes them after 24 hours. The profile keeps sending lookups until you remove it in Settings > General > VPN & Device Management.');
  if (!ok) return;
  for (const k of Object.values(KEY)) store.del(k);
  render();
});

// ---- Live data ----

const live = (() => {
  let secret = null;
  let timer = null;
  let gen = 0;
  let fails = 0;
  let checkedAt = 0;
  let seen = new Map();
  let firstSince = '-24h';

  async function readLogs(since) {
    const rows = [];
    let cursor = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const q = new URLSearchParams({ since, limit: '1000' });
      if (cursor) q.set('cursor', cursor);
      let res;
      try {
        res = await fetch(`/logs?${q}`, { headers: { Authorization: `Bearer ${secret}` }, cache: 'no-store' });
      } catch {
        throw new Error('Could not reach the Mycelium server.');
      }
      if (res.status === 401) throw new Error('The server did not accept the saved secret. Use Forget, then create a new ID.');
      if (!res.ok) throw new Error(res.status === 503 ? 'The server cannot read its storage right now.' : `Server error ${res.status}.`);
      const body = await res.json();
      rows.push(...(body.data ?? []));
      cursor = body.meta?.cursor;
      if (!cursor) break;
    }
    return rows;
  }

  async function tick(g) {
    if (g !== gen) return;
    clearTimeout(timer);
    let delay = EVERY_MS;
    try {
      const list = await loadTrackers();
      let newest = 0;
      for (const c of seen.values()) newest = Math.max(newest, Date.parse(c.timestamp));
      // Only the newest second we have and later (rows in that second are deduped). Full day only on first load.
      const since = newest ? new Date(newest).toISOString() : firstSince;
      const asked = Date.now();
      const rows = await readLogs(since);
      if (g !== gen) return;
      // Nothing yet: next time ask only from now on (minus a little for slow writes), not the whole day again.
      if (!rows.length && !seen.size) firstSince = new Date(asked - LATE_MS).toISOString();
      mergeLogs(seen, rows, list);
      const cutoff = new Date(Date.now() - DAY_MS).toISOString();
      for (const [k, c] of seen) if (c.timestamp < cutoff) seen.delete(k);
      fails = 0;
      checkedAt = Date.now();
      hide('dash-error');
      draw();
    } catch (e) {
      if (g !== gen) return;
      fails++;
      delay = Math.min(EVERY_MS * 2 ** fails, MAX_DELAY_MS);
      show('dash-error', `${e.message} Trying again in ${delay / 1000} s.`);
    }
    if (g === gen && document.visibilityState === 'visible') timer = setTimeout(() => tick(g), delay);
  }

  function draw() {
    const contacts = [...seen.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    $('empty').hidden = contacts.length > 0;
    $('results').hidden = contacts.length === 0;
    status();
    if (!contacts.length) return;
    const s = summarize(contacts);
    const pct = Math.round((100 * s.trackerHits) / s.total);
    const blocked = contacts.filter((c) => c.blocked).length;
    $('headline').textContent = `${s.trackerHits} of ${s.total} lookups went to trackers`;
    $('subline').textContent = `${pct}% · ${s.companies.length} ${s.companies.length === 1 ? 'company' : 'companies'}${blocked ? ` · ${blocked} blocked` : ''}`;
    $('bar').style.width = `${pct}%`;

    const companies = $('companies');
    const open = new Set([...companies.querySelectorAll('details[open]')].map((d) => d.dataset.company));
    companies.replaceChildren();
    if (!s.companies.length) companies.append(rowText('No trackers from our list so far.'));
    for (const c of s.companies) {
      const d = el('details', 'row');
      d.dataset.company = c.company;
      d.open = open.has(c.company);
      const sum = el('summary');
      const line = el('div', 'company');
      line.append(el('span', '', c.company), el('span', 'count', String(c.hits)));
      sum.append(line, el('div', 'sub', CATEGORY[c.category] ?? c.category));
      d.append(sum, el('div', 'domains', c.domains.join('\n')));
      d.querySelector('.domains').style.whiteSpace = 'pre-line';
      companies.append(d);
    }

    const lookups = $('lookups');
    lookups.replaceChildren();
    for (const c of contacts.slice(0, 30)) {
      const r = el('div', c.company ? 'lookup t' : 'lookup');
      const d = el('span', 'd', c.domain);
      if (c.blocked) d.append(el('span', 'tag ok', 'blocked'));
      r.append(d, el('span', 'who', c.company ? `${c.company} · ${time(c.timestamp)}` : time(c.timestamp)));
      lookups.append(r);
    }
  }

  const rowText = (t) => {
    const r = el('div', 'row');
    r.append(el('p', 'small', t));
    return r;
  };
  const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  function status() {
    const running = timer !== null && document.visibilityState === 'visible';
    $('live-dot').className = running ? 'dot' : 'dot off';
    if (!checkedAt) return ($('status').textContent = 'Loading…');
    const ago = Math.max(0, Math.round((Date.now() - checkedAt) / 1000));
    $('status').textContent = `Live · checks every 10 s · updated ${ago < 5 ? 'just now' : `${ago} s ago`}`;
  }
  setInterval(() => !$('dash').hidden && status(), 1000);

  return {
    start(s) {
      if (secret === s && timer !== null) return;
      if (secret !== s) {
        seen = new Map();
        firstSince = '-24h';
      }
      secret = s;
      fails = 0;
      gen++;
      timer = 0;
      tick(gen);
    },
    stop() {
      gen++;
      clearTimeout(timer);
      timer = null;
    },
    wake() {
      if (secret && !$('dash').hidden) {
        gen++;
        tick(gen);
      }
    },
  };
})();

// ---- App Privacy Report (read here, never uploaded) ----

$('report-pick').addEventListener('click', () => $('report-file').click());

$('report-file').addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  ev.target.value = '';
  if (!file) return;
  hide('report-error');
  try {
    if (file.size > 100 * 1024 * 1024) throw new Error('This file is too large for a report.');
    const contacts = parsePrivacyReport(await file.text(), await loadTrackers());
    drawReport(contacts);
  } catch (e) {
    $('report-results').hidden = true;
    show('report-error', e instanceof Error && e.message ? e.message : 'Could not read this file.');
  }
});

$('report-clear').addEventListener('click', () => {
  $('report-results').hidden = true;
  $('report-clear').hidden = true;
  $('report-apps').replaceChildren();
  $('report-companies').replaceChildren();
});

function drawReport(contacts) {
  const s = summarize(contacts);
  const apps = appsWithTrackers(contacts);
  const allApps = new Set(contacts.filter((c) => c.app).map((c) => c.app));
  $('report-headline').textContent = `${apps.length} of ${allApps.size} apps contacted trackers`;
  $('report-subline').textContent = `${s.trackerHits} of ${s.total} connections · ${s.companies.length} ${s.companies.length === 1 ? 'company' : 'companies'}`;

  const appsEl = $('report-apps');
  appsEl.replaceChildren();
  if (!apps.length) appsEl.append(note('No app in this report contacted a tracker from our list.'));
  for (const a of apps) {
    const r = el('div', 'row');
    const line = el('div', 'company');
    line.append(el('span', 'mono', a.app), el('span', 'count', String(a.trackerHits)));
    r.append(line, el('div', 'sub', a.companies.join(', ')));
    appsEl.append(r);
  }

  const compEl = $('report-companies');
  compEl.replaceChildren();
  for (const c of s.companies) {
    const r = el('div', 'row');
    const line = el('div', 'company');
    line.append(el('span', '', c.company), el('span', 'count', String(c.hits)));
    r.append(line, el('div', 'sub', `${CATEGORY[c.category] ?? c.category} · ${c.apps.length} ${c.apps.length === 1 ? 'app' : 'apps'}`));
    compEl.append(r);
  }
  $('report-results').hidden = false;
  $('report-clear').hidden = false;
}

function note(t) {
  const r = el('div', 'row');
  r.append(el('p', 'small', t));
  return r;
}

// Paused while Safari is in the background; catches up on return.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') live.wake();
});

render();
