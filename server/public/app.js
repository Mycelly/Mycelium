// Mycelium website. The secret stays in this browser's localStorage and is only sent in the Authorization header.
import {
  appsWithTrackers, batchSummary, BLOCK_MAX, blockAllPlan, blocksApi, deriveId, mergeLogs, parsePrivacyReport, parseTrackers,
  runBatch, SECRET_RE, summarize, trackerDomains,
} from './lib.js';

const KEY = { secret: 'mycelium.secret', id: 'mycelium.id', stage: 'mycelium.stage' };
const EVERY_MS = 10_000;
const MAX_DELAY_MS = 60_000;
const LATE_MS = 5_000;
const DAY_MS = 24 * 3600_000;
const MAX_PAGES = 20;
const BLOCK_NOTE = 'Applies to new connections in about 30 seconds. If a page still loads, turn mobile data or Airplane Mode off and on.';
const UNBLOCK_NOTE = 'Applies to new connections in about 30 seconds. If something still does not load, turn mobile data or Airplane Mode off and on.';
const STOP_PATH = 'Settings > General > VPN & Device Management';

const $ = (id) => document.getElementById(id);
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};
const CATEGORY = { ads: 'Advertising', analytics: 'Analytics', fingerprinting: 'Fingerprinting', social: 'Social' };
export const profileName = (id) => `Mycelium DNS · ${id.slice(0, 4)}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const since24h = () => new Date(Date.now() - DAY_MS).toISOString();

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

// ---- Confirm sheet (falls back to confirm() without <dialog>) ----

function ask({ title, text, ok }) {
  const d = $('sheet');
  if (typeof d.showModal !== 'function') return Promise.resolve(confirm(`${title}\n\n${text}`));
  if (d.open) return Promise.resolve(false);
  const back = document.activeElement;
  $('sheet-title').textContent = title;
  $('sheet-text').textContent = text;
  $('sheet-ok').textContent = ok;
  return new Promise((resolve) => {
    const done = (v) => {
      $('sheet-ok').onclick = $('sheet-cancel').onclick = d.oncancel = null;
      d.close();
      if (back instanceof HTMLElement && back.isConnected) back.focus();
      resolve(v);
    };
    $('sheet-ok').onclick = () => done(true);
    $('sheet-cancel').onclick = () => done(false);
    d.oncancel = (e) => {
      e.preventDefault();
      done(false);
    };
    d.showModal();
    $('sheet-cancel').focus();
  });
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
    blocks.start(secret);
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
    show('copy-note', 'Copied. Keep it private: anyone with it can read your lookups and change your block list.');
  } catch {
    show('copy-note', 'Copying was blocked by the browser.');
  }
});

// Forget: the block list goes first, or the profile keeps blocking with nobody able to change the list.
$('forget').addEventListener('click', async () => {
  hide('forget-error');
  hide('forget-anyway');
  const ok = await ask({
    title: 'Forget on this browser?',
    text: `First your block list is removed from the server, so the profile stops blocking. Then your ID and secret are deleted from this browser. Without the secret you cannot read these lookups again; the server deletes them after 24 hours. The profile keeps sending lookups until you remove it in ${STOP_PATH}.`,
    ok: 'Remove block list and forget',
  });
  if (!ok) return;
  const btn = $('forget');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Removing block list…';
  try {
    let list;
    try {
      list = await blocks.api.list();
    } catch (e) {
      return forgetFailed(`Could not read your block list (${e.message}).`);
    }
    const r = await runBatch(list, (d) => blocks.api.remove(d));
    const left = r.failed.length + r.notSent.length;
    if (left) return forgetFailed(`Could not remove ${left} of ${plural(list.length, 'domain')} from your block list (${r.failed[0]?.error?.message ?? 'not sent'}).`);
    forgetNow();
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
});

function forgetFailed(why) {
  show('forget-error', `${why} Nothing was forgotten, so you can try again. If you forget anyway, the profile keeps blocking those domains until you remove it in ${STOP_PATH}.`);
  show('forget-anyway');
}

$('forget-anyway').addEventListener('click', async () => {
  const ok = await ask({
    title: 'Forget anyway?',
    text: `Your block list stays on the server and the profile keeps blocking it until you remove the profile in ${STOP_PATH}. Without the secret nobody can change the list.`,
    ok: 'Forget anyway',
  });
  if (ok) forgetNow();
});

function forgetNow() {
  for (const k of Object.values(KEY)) store.del(k);
  hide('forget-error');
  hide('forget-anyway');
  blocks.stop();
  render();
}

// ---- Block list (Mycelium server: only your own list counts as blocked) ----

const blocks = {
  api: null,
  secret: null,
  gen: 0,
  list: new Set(),
  ready: false,
  error: '',
  pending: new Set(),
  busy: false,
  /** Last result: { where: company name or 'all', text, error }. */
  note: null,
  start(secret) {
    if (this.secret === secret && this.api) return;
    this.stop();
    this.secret = secret;
    this.api = blocksApi(secret);
    this.load();
  },
  stop() {
    this.gen++;
    Object.assign(this, { api: null, secret: null, list: new Set(), ready: false, error: '', pending: new Set(), busy: false, note: null });
  },
  async load() {
    const g = this.gen;
    if (!this.api) return;
    try {
      const list = await this.api.list();
      if (g !== this.gen) return;
      Object.assign(this, { list: new Set(list), ready: true, error: '' });
    } catch (e) {
      if (g !== this.gen) return;
      if (!this.ready) this.error = e.message;
    }
    draw();
  },
};

const say = (where, text, error = false) => (blocks.note = { where, text, error });

async function changeOne(domain, add, company) {
  const g = blocks.gen;
  blocks.note = null;
  blocks.pending.add(domain);
  draw();
  try {
    await (add ? blocks.api.add(domain) : blocks.api.remove(domain));
    if (g !== blocks.gen) return;
    if (add) blocks.list.add(domain);
    else blocks.list.delete(domain);
    say(company, add ? `Blocked ${domain}. ${BLOCK_NOTE}` : `Unblocked ${domain}. ${UNBLOCK_NOTE}`);
  } catch (e) {
    if (g === blocks.gen) say(company, e.message, true);
  } finally {
    blocks.pending.delete(domain);
    draw();
  }
}

$('companies').addEventListener('click', async (ev) => {
  const b = ev.target.closest('button[data-act]');
  if (!b || blocks.busy) return;
  const { domain, company } = b.dataset;
  if (b.dataset.act === 'undo') return changeOne(domain, false, company);
  const ok = await ask({
    title: `Block ${domain}?`,
    text: `Apps and sites that need this ${company} domain may stop working. ${BLOCK_NOTE} You can undo it here.`,
    ok: 'Block',
  });
  if (ok) changeOne(domain, true, company);
});

/** Runs a whole-list change: fresh list first, then confirm, then the calls, then the list again. */
async function batch(kind) {
  if (blocks.busy || !blocks.api) return;
  const g = blocks.gen;
  blocks.busy = true;
  blocks.note = null;
  draw();
  try {
    try {
      blocks.list = new Set(await blocks.api.list());
    } catch (e) {
      return say('all', `Could not read your block list. ${e.message}`, true);
    }
    let items;
    let verb;
    let note;
    if (kind === 'block') {
      const plan = blockAllPlan(trackerDomains(live.contacts(), blocks.list, since24h()), blocks.list.size);
      if (!plan.want) return say('all', 'Every tracker domain seen in the last 24 hours is already blocked.');
      if (!plan.send.length) return say('all', `Your block list is full (${BLOCK_MAX} domains). Unblock some first.`, true);
      const n = plan.send.length;
      const ok = await ask({
        title: `Block ${plural(n, 'tracker domain')}?`,
        text: [
          `Blocks the ${plural(n, 'tracker domain')} seen in the last 24 hours that are not blocked yet.`,
          plan.left ? `Your block list has room for only ${n} more (limit ${BLOCK_MAX}), so the ${plan.left} seen least often stay unblocked.` : '',
          'Apps and sites that need them may stop working, for example logins, payments, maps or videos.',
          BLOCK_NOTE,
          'You can undo it per domain or with Unblock all.',
        ].filter(Boolean).join(' '),
        ok: `Block ${n}`,
      });
      if (!ok || g !== blocks.gen) return;
      [items, verb, note] = [plan.send, 'Blocked', BLOCK_NOTE];
    } else {
      const n = blocks.list.size;
      if (!n) return say('all', 'Your block list is empty.');
      const ok = await ask({
        title: `Unblock all ${plural(n, 'domain')}?`,
        text: `Removes every domain on your block list, also ones not seen in the last 24 hours. Trackers can reach this phone again. ${UNBLOCK_NOTE}`,
        ok: `Unblock ${n}`,
      });
      if (!ok || g !== blocks.gen) return;
      [items, verb, note] = [[...blocks.list], 'Unblocked', UNBLOCK_NOTE];
    }
    const add = kind === 'block';
    const r = await runBatch(items, async (d) => {
      await (add ? blocks.api.add(d) : blocks.api.remove(d));
      if (g !== blocks.gen) return;
      if (add) blocks.list.add(d);
      else blocks.list.delete(d);
    }, { onProgress: (i, n) => g === blocks.gen && show('block-progress', `${add ? 'Blocking' : 'Unblocking'}… ${i} of ${n}`) });
    if (g !== blocks.gen) return;
    try {
      blocks.list = new Set(await blocks.api.list());
    } catch {
      // keep the list as changed above
    }
    const partial = r.failed.length + r.notSent.length > 0;
    say('all', [batchSummary(verb, r), r.done.length ? note : '', partial ? `Tap ${add ? 'Block all trackers' : 'Unblock all'} again to try the rest.` : ''].filter(Boolean).join(' '), partial);
  } finally {
    if (g === blocks.gen) {
      blocks.busy = false;
      hide('block-progress');
      draw();
    }
  }
}

$('block-all').addEventListener('click', () => batch('block'));
$('unblock-all').addEventListener('click', () => batch('unblock'));
$('block-retry').addEventListener('click', () => blocks.load());

// ---- Drawing ----

let companiesSig = '';

function draw() {
  if (!live.checked()) return;
  const contacts = live.contacts();
  $('empty').hidden = contacts.length > 0;
  $('results').hidden = contacts.length === 0;
  if (!contacts.length) return;
  const s = summarize(contacts);
  const pct = Math.round((100 * s.trackerHits) / s.total);
  const blockedLookups = contacts.filter((c) => c.blocked).length;
  $('headline').textContent = `${s.trackerHits} of ${s.total} lookups went to trackers`;
  $('subline').textContent = `${pct}% · ${plural(s.companies.length, 'company', 'companies')}${blockedLookups ? ` · ${blockedLookups} blocked` : ''}`;
  $('bar').style.width = `${pct}%`;
  const domains = trackerDomains(contacts, blocks.list, since24h());
  drawBlocking(domains);
  drawCompanies(s, domains);
  drawLookups(contacts);
}

function pill(cls, text) {
  return el('span', `pill ${cls}`, text);
}

function drawBlocking(domains) {
  const b = blocks;
  const needs = domains.filter((d) => !d.blockedBy).length;
  $('block-head').textContent = !b.ready
    ? b.error ? `Could not read your block list. ${b.error}` : 'Reading your block list…'
    : !domains.length ? 'No tracker domains in the last 24 hours.'
    : needs ? `${plural(needs, 'tracker domain')} not blocked` : 'All tracker domains blocked';
  $('block-sub').textContent = b.ready ? `Seen in the last 24 hours · ${plural(b.list.size, 'domain')} on your block list` : '';
  $('block-pill').replaceChildren(b.ready && domains.length ? (needs ? pill('bad', 'Needs blocking') : pill('ok', 'Blocked')) : '');
  $('block-retry').hidden = b.ready || !b.error;
  $('block-all').hidden = !b.ready;
  $('block-all').disabled = b.busy || needs === 0;
  $('unblock-all').hidden = !b.ready || b.list.size === 0;
  $('unblock-all').disabled = b.busy;
  const n = b.note?.where === 'all' ? b.note : null;
  $('block-note').hidden = !n;
  if (n) {
    $('block-note').textContent = n.text;
    $('block-note').className = n.error ? 'error' : 'small';
  }
}

function drawCompanies(s, domains) {
  const b = blocks;
  const sig = JSON.stringify([b.ready, b.busy, [...b.pending], b.note, s.companies.map((c) => [c.company, c.hits, c.category]), domains.map((d) => [d.domain, d.hits, d.blockedBy])]);
  if (sig === companiesSig) return;
  companiesSig = sig;
  const box = $('companies');
  const focusKey = box.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  const open = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.company));
  const byCompany = new Map();
  for (const d of domains) {
    if (!byCompany.has(d.company)) byCompany.set(d.company, []);
    byCompany.get(d.company).push(d);
  }
  box.replaceChildren();
  if (!s.companies.length) box.append(rowText('No trackers from our list so far.'));
  for (const c of s.companies) {
    const ds = byCompany.get(c.company) ?? [];
    const needs = ds.filter((d) => !d.blockedBy).length;
    const det = el('details', 'row company-row');
    det.dataset.company = c.company;
    det.open = open.has(c.company);
    const sum = el('summary');
    sum.dataset.key = `c:${c.company}`;
    const line = el('div', 'company');
    line.append(el('span', 'name', c.company), el('span', 'count', String(c.hits)));
    const sub = el('div', 'sub', `${CATEGORY[c.category] ?? c.category} · ${plural(ds.length, 'domain')}`);
    if (b.ready && ds.length) sub.append(needs ? pill('bad', `${needs} not blocked`) : pill('ok', 'Blocked'));
    sum.append(line, sub);
    const list = el('ul', 'domains');
    for (const d of ds) list.append(domainRow(d, c.company));
    det.append(sum, list);
    if (b.note && b.note.where === c.company) det.append(el('p', b.note.error ? 'error' : 'small', b.note.text));
    box.append(det);
  }
  if (focusKey) box.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus();
}

function domainRow(d, company) {
  const b = blocks;
  const li = el('li', 'domain');
  const info = el('div', 'dinfo');
  info.append(el('span', 'mono', d.domain), el('span', 'sub', `${plural(d.hits, 'lookup')}${d.blockedBy && d.blockedBy !== d.domain ? ` · blocked with ${d.blockedBy}` : ''}`));
  li.append(info);
  if (!b.ready) return li;
  const act = el('div', 'dact');
  const button = (act2, text, label, cls) => {
    const btn = el('button', cls, text);
    btn.type = 'button';
    Object.assign(btn.dataset, { act: act2, domain: act2 === 'undo' ? d.blockedBy : d.domain, company, key: `a:${d.domain}` });
    btn.setAttribute('aria-label', label);
    btn.disabled = b.busy;
    return btn;
  };
  if (b.pending.has(d.domain) || (d.blockedBy && b.pending.has(d.blockedBy))) {
    act.append(el('span', 'small', 'Updating…'));
  } else if (d.blockedBy) {
    act.append(pill('ok', 'Blocked'), button('undo', 'Undo', `Unblock ${d.blockedBy}`, 'small-btn'));
  } else {
    act.append(button('block', 'Block', `Block ${d.domain}`, 'small-btn danger'));
  }
  li.append(act);
  return li;
}

function drawLookups(contacts) {
  const box = $('lookups');
  box.replaceChildren();
  for (const c of contacts.slice(0, 30)) {
    const r = el('div', c.company ? 'lookup t' : 'lookup');
    const d = el('span', 'd', c.domain);
    if (c.blocked) d.append(pill('ok', 'Blocked'));
    r.append(d, el('span', 'who', c.company ? `${c.company} · ${time(c.timestamp)}` : time(c.timestamp)));
    box.append(r);
  }
}

const rowText = (t) => {
  const r = el('div', 'row');
  r.append(el('p', 'small', t));
  return r;
};
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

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
      const cutoff = since24h();
      for (const [k, c] of seen) if (c.timestamp < cutoff) seen.delete(k);
      fails = 0;
      checkedAt = Date.now();
      hide('dash-error');
      status();
      draw();
    } catch (e) {
      if (g !== gen) return;
      fails++;
      delay = Math.min(EVERY_MS * 2 ** fails, MAX_DELAY_MS);
      show('dash-error', `${e.message} Trying again in ${delay / 1000} s.`);
    }
    if (g === gen && document.visibilityState === 'visible') timer = setTimeout(() => tick(g), delay);
  }

  function status() {
    const running = timer !== null && document.visibilityState === 'visible';
    $('live-dot').className = running ? 'dot' : 'dot off';
    if (!checkedAt) return ($('status').textContent = 'Loading…');
    const ago = Math.max(0, Math.round((Date.now() - checkedAt) / 1000));
    $('status').textContent = `Live · checks every 10 s · updated ${ago < 5 ? 'just now' : `${ago} s ago`}`;
  }
  setInterval(() => !$('dash').hidden && status(), 1000);

  return {
    contacts: () => [...seen.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    checked: () => checkedAt > 0,
    start(s) {
      if (secret === s && timer !== null) return;
      if (secret !== s) {
        seen = new Map();
        firstSince = '-24h';
        checkedAt = 0;
        companiesSig = '';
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
        blocks.load();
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
  $('report-subline').textContent = `${s.trackerHits} of ${s.total} connections · ${plural(s.companies.length, 'company', 'companies')}`;

  const appsEl = $('report-apps');
  appsEl.replaceChildren();
  if (!apps.length) appsEl.append(rowText('No app in this report contacted a tracker from our list.'));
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
    r.append(line, el('div', 'sub', `${CATEGORY[c.category] ?? c.category} · ${plural(c.apps.length, 'app')}`));
    compEl.append(r);
  }
  $('report-results').hidden = false;
  $('report-clear').hidden = false;
}

// Paused while Safari is in the background; catches up on return.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') live.wake();
});

render();
