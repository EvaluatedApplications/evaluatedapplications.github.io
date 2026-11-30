// Release activity (/release-activity/).
// What this script fetches: for each package id in PACKAGE_IDS, the NuGet registration index
//   https://api.nuget.org/v3/registration5-gz-semver2/<id in lower case>/index.json
// and, where that index links to further pages of versions, each page's @id. From every catalog entry it reads
// two fields only: version and published (the time nuget.org recorded the version). Nothing else is sent, and
// nothing is stored. Every count, grid cell, weekly bar and table row is computed here from that feed.
// Versions published before the year 2000 are skipped: nuget.org uses 1900 for unlisted versions.

const REGISTRATION = 'https://api.nuget.org/v3/registration5-gz-semver2/';
const PREFIX = 'EvaluatedApplications.';
const PACKAGE_IDS = [
  'EvaluatedApplications.AlgFormer',
  'EvaluatedApplications.AlgFormer.Gpu',
  'EvaluatedApplications.Blazier',
  'EvaluatedApplications.EvalApp',
  'EvaluatedApplications.EvalApp.Neural',
  'EvaluatedApplications.HoloDb',
  'EvaluatedApplications.HoloDb.Client',
  'EvaluatedApplications.HoloDb.Protocol',
  'EvaluatedApplications.HoloGenome',
  'EvaluatedApplications.HoloVoxel',
  'EvaluatedApplications.Phasor',
  'EvaluatedApplications.PleromaMind',
  'EvaluatedApplications.Prism',
  'EvaluatedApplications.Prose',
  'EvaluatedApplications.Tracer',
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ZONE_NAMES = { 'Europe/London': 'UK local time', UTC: 'UTC' };
const DAY_MS = 86400000;

const state = {
  releases: [],      // { id, version, utc: Date }, oldest first
  perId: new Map(),  // id -> release count
  colour: new Map(), // id -> CSS colour
  zone: 'Europe/London',
  fetchedAt: null,
  tableRows: [],     // { tr, text } for the search filter
};

// ---- small helpers ----

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function shortName(id) {
  return id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id;
}

function plural(n) {
  return n === 1 ? '1 release' : n + ' releases';
}

function zoneName() {
  return ZONE_NAMES[state.zone];
}

function setStatus(text) {
  document.getElementById('ra-status').textContent = text;
}

function showError(text) {
  const box = document.getElementById('ra-error');
  box.hidden = !text;
  document.getElementById('ra-error-text').textContent = text || '';
}

// ---- colour: each package takes its designated colour from the site palette ----
// SiteKit/tokens/brand-ea.css gives every non-foundation package its own token (--c-tracer, --c-holodb and so on).
// The foundation packages (Phasor and EvalApp) are the undispersed beam, the whole --spectrum gradient. Prose is the
// hard-edged chord of HoloDb and AlgFormer, as on the rest of the site. A package with no token on the site
// (HoloGenome, Blazier, and any package not listed here) uses the neutral ink colour.

const TOKEN_OF = {
  'EvaluatedApplications.Tracer': '--c-tracer',
  'EvaluatedApplications.HoloVoxel': '--c-holovoxel',
  'EvaluatedApplications.HoloDb.Client': '--c-holodb-client',
  'EvaluatedApplications.HoloDb.Protocol': '--c-holodb-protocol',
  'EvaluatedApplications.HoloDb': '--c-holodb',
  'EvaluatedApplications.AlgFormer': '--c-algformer',
  'EvaluatedApplications.AlgFormer.Gpu': '--c-algformer-gpu',
  'EvaluatedApplications.EvalApp.Neural': '--c-evalapp-neural',
};
const FOUNDATION = ['EvaluatedApplications.Phasor', 'EvaluatedApplications.EvalApp'];

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function assignColours() {
  PACKAGE_IDS.forEach((id) => {
    let colour;
    if (FOUNDATION.includes(id)) colour = cssVar('--spectrum');
    else if (id === 'EvaluatedApplications.Prose') {
      colour = 'linear-gradient(180deg, ' + cssVar('--c-holodb') + ' 0 50%, ' + cssVar('--c-algformer') + ' 50% 100%)';
    } else if (TOKEN_OF[id]) colour = cssVar(TOKEN_OF[id]);
    else colour = cssVar('--ink-faint');
    state.colour.set(id, colour || '#8b7dff');
  });
}
// ---- fetch: the registration index, following paged results ----

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(url + ' returned ' + response.status);
  return response.json();
}

async function fetchPackage(id) {
  const index = await getJson(REGISTRATION + id.toLowerCase() + '/index.json');
  const releases = [];
  for (const page of index.items) {
    const items = page.items ? page.items : (await getJson(page['@id'])).items;
    for (const item of items) {
      const entry = item.catalogEntry;
      const utc = new Date(entry.published);
      if (Number.isNaN(utc.getTime()) || utc.getUTCFullYear() < 2000) continue;
      releases.push({ id, version: entry.version, utc });
    }
  }
  return releases;
}

async function load() {
  document.getElementById('ra-csv').disabled = true;
  showError('');
  setStatus('Loading from nuget.org...');
  const results = await Promise.allSettled(PACKAGE_IDS.map(fetchPackage));
  const releases = [];
  const failed = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') releases.push(...r.value);
    else failed.push(PACKAGE_IDS[i]);
  });

  if (releases.length === 0) {
    document.getElementById('ra-body').hidden = true;
    setStatus('');
    showError('Could not reach nuget.org. Check your connection, then retry.');
    return;
  }

  releases.sort((a, b) => a.utc - b.utc);
  state.releases = releases;
  state.perId = new Map();
  for (const r of releases) state.perId.set(r.id, (state.perId.get(r.id) || 0) + 1);
  state.fetchedAt = new Date();

  setStatus('');
  if (failed.length) {
    showError('Could not load ' + failed.length + ' of ' + PACKAGE_IDS.length + ' packages: ' + failed.map(shortName).join(', ') + '. The others are shown.');
  }
  document.getElementById('ra-fetched').textContent =
    'Fetched ' + state.fetchedAt.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  document.getElementById('ra-body').hidden = false;
  document.getElementById('ra-csv').disabled = false;
  draw();
}

// ---- time: the weekday, hour and week of a release in the selected zone ----

function zoneParts(date, zone) {
  const parts = {};
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  for (const p of format.formatToParts(date)) parts[p.type] = p.value;
  return parts;
}

function locate(release, zone) {
  const p = zoneParts(release.utc, zone);
  const day = DAYS.indexOf(p.weekday);
  const localDay = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day));
  const weekStart = new Date(localDay - day * DAY_MS);
  return {
    day,
    hour: Number(p.hour),
    weekKey: weekStart.toISOString().slice(0, 10),
    text: p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute,
  };
}

function weekKeysBetween(first, last) {
  const keys = [];
  for (let t = Date.parse(first + 'T00:00:00Z'); t <= Date.parse(last + 'T00:00:00Z'); t += 7 * DAY_MS) {
    keys.push(new Date(t).toISOString().slice(0, 10));
  }
  return keys;
}

function weekLabel(key) {
  return new Date(key + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// ---- drawing ----

// Stacked bands: one band per package in the cell, height in proportion to its share of the cell's releases.
function addBands(container, byId) {
  const stack = el('span', 'ra-stack');
  for (const id of PACKAGE_IDS) {
    const n = byId.get(id);
    if (!n) continue;
    const band = el('span', 'ra-band');
    band.style.flexGrow = String(n);
    band.style.background = state.colour.get(id);
    stack.append(band);
  }
  container.append(stack);
}

function cellNode(day, hour, cell) {
  const td = el('td', 'ra-cell');
  const when = DAYS[day] + ' ' + pad(hour) + ':00 ' + zoneName();
  const listed = PACKAGE_IDS.filter((id) => cell.byId.has(id)).map((id) => shortName(id) + ' ' + cell.byId.get(id));
  const text = cell.total ? when + ': ' + plural(cell.total) + '. ' + listed.join(', ') + '.' : when + ': no releases.';
  td.title = text;
  td.setAttribute('aria-label', text);
  td.tabIndex = 0;
  if (cell.total) {
    addBands(td, cell.byId);
    td.append(el('span', 'ra-n', String(cell.total)));
  }
  return td;
}

function renderGrid(cells) {
  const table = document.getElementById('ra-grid');
  table.replaceChildren();
  table.append(el('caption', 'sr-only', 'Releases by weekday and hour, ' + zoneName()));

  const head = el('tr');
  const corner = el('th', 'sr-only', 'Day');
  corner.scope = 'col';
  head.append(corner);
  for (let h = 0; h < 24; h++) {
    const th = el('th', null, pad(h));
    th.scope = 'col';
    head.append(th);
  }
  const thead = el('thead');
  thead.append(head);
  table.append(thead);

  const body = el('tbody');
  DAYS.forEach((day, d) => {
    const tr = el('tr');
    const rowHead = el('th', null, day);
    rowHead.scope = 'row';
    tr.append(rowHead);
    for (let h = 0; h < 24; h++) tr.append(cellNode(d, h, cells[d * 24 + h]));
    body.append(tr);
  });
  table.append(body);
}

function renderLegend() {
  const list = document.getElementById('ra-legend');
  list.replaceChildren();
  for (const id of PACKAGE_IDS) {
    const item = el('li');
    item.title = id;
    const swatch = el('span', 'ra-swatch');
    swatch.style.background = state.colour.get(id);
    item.append(swatch, document.createTextNode(shortName(id) + ' ' + (state.perId.get(id) || 0)));
    list.append(item);
  }
}

function renderWeeks(weeks) {
  const box = document.getElementById('ra-weeks');
  box.replaceChildren();
  const keys = [...weeks.keys()].sort();
  if (!keys.length) return;
  const all = weekKeysBetween(keys[0], keys[keys.length - 1]);
  const totalOf = (key) => [...(weeks.get(key) || new Map()).values()].reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...all.map(totalOf));
  document.getElementById('ra-ymax').textContent = String(max);

  for (const key of all) {
    const byId = weeks.get(key) || new Map();
    const total = totalOf(key);
    const listed = PACKAGE_IDS.filter((id) => byId.has(id)).map((id) => shortName(id) + ' ' + byId.get(id));
    const text = 'Week starting ' + key + ': ' + (total ? plural(total) + '. ' + listed.join(', ') + '.' : 'no releases.');

    const col = el('div', 'ra-wk');
    col.tabIndex = 0;
    col.title = text;
    col.setAttribute('role', 'img');
    col.setAttribute('aria-label', text);
    const track = el('div', 'ra-wk-track');
    const bar = el('div', 'ra-wk-bar');
    bar.style.height = (total / max) * 100 + '%';
    if (total) addBands(bar, byId);
    track.append(bar);
    col.append(el('span', 'ra-wk-n', total ? String(total) : ''), track, el('span', 'ra-wk-lbl', weekLabel(key)));
    box.append(col);
  }
}

function renderTable(rows) {
  const tbody = document.getElementById('ra-rows');
  tbody.replaceChildren();
  state.tableRows = [];
  for (const r of rows) {
    const utcText = r.utc.toISOString().replace('T', ' ').slice(0, 19);
    const tr = el('tr');
    tr.append(el('td', null, utcText), el('td', null, r.zoneText), el('td', null, r.id), el('td', null, r.version));
    tbody.append(tr);
    state.tableRows.push({ tr, text: (utcText + ' ' + r.zoneText + ' ' + r.id + ' ' + r.version).toLowerCase() });
  }
  applyFilter();
}

function applyFilter() {
  const query = document.getElementById('ra-filter').value.trim().toLowerCase();
  let shown = 0;
  for (const row of state.tableRows) {
    const hit = !query || row.text.includes(query);
    row.tr.hidden = !hit;
    if (hit) shown++;
  }
  document.getElementById('ra-count').textContent = 'Showing ' + shown + ' of ' + state.tableRows.length;
}

function draw() {
  const zone = state.zone;
  const cells = Array.from({ length: 7 * 24 }, () => ({ total: 0, byId: new Map() }));
  const weeks = new Map();
  const rows = [];
  for (const r of state.releases) {
    const loc = locate(r, zone);
    const cell = cells[loc.day * 24 + loc.hour];
    cell.total += 1;
    cell.byId.set(r.id, (cell.byId.get(r.id) || 0) + 1);
    if (!weeks.has(loc.weekKey)) weeks.set(loc.weekKey, new Map());
    const week = weeks.get(loc.weekKey);
    week.set(r.id, (week.get(r.id) || 0) + 1);
    rows.push({ id: r.id, version: r.version, utc: r.utc, zoneText: loc.text });
  }

  document.getElementById('ra-zone-col').textContent = 'Published (' + zoneName() + ')';
  renderGrid(cells);
  renderLegend();
  renderWeeks(weeks);
  renderTable(rows.reverse());
  document.getElementById('ra-fetched').textContent =
    'Fetched ' + state.fetchedAt.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

// ---- CSV: every release, as fetched ----

function downloadCsv() {
  const lines = ['published_utc,package,version'];
  for (const r of state.releases) lines.push(r.utc.toISOString() + ',' + r.id + ',' + r.version);
  const url = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'nuget-releases.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- wiring ----

document.getElementById('ra-zone').addEventListener('change', (e) => {
  state.zone = e.target.value;
  if (state.releases.length) draw();
});
document.getElementById('ra-filter').addEventListener('input', applyFilter);
document.getElementById('ra-csv').addEventListener('click', downloadCsv);
document.getElementById('ra-retry').addEventListener('click', () => load());

assignColours();
load().catch((e) => {
  document.getElementById('ra-body').hidden = true;
  setStatus('');
  showError('Could not show the releases: ' + e.message);
});
