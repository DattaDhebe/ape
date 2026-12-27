'use strict';

const periods = { session: 'This session', week: 'This week', month: 'This month' };
const measures = {
  skipped: 'Calls skipped', compared: 'Matched skips', unpriced: 'Skips without a baseline',
  calls: 'Metered turns', unknown: 'Usage gaps', tokens: 'Known model tokens',
  spend: 'Known model spend', cacheSavings: 'Cache pricing benefit',
};

// A fresh synthetic prompt in each of two local CLI sessions, approved
// and reused once per client. Only totals from the CLI report are public.
const example = {
  version: 1, enabled: true, updated: '2026-12-27T11:18:15.078Z',
  rates: { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 },
  periods: {
    session: { from: '2026-12-27', to: '2026-12-27', events: 2, calls: 1, tokens: 1671, spend: 0.001677,
      unknown: 0, cacheSavings: 0, skipped: 1, compared: 1, tokenSavings: 1671, apeSavings: 0.001677 },
    week: { from: '2026-12-21', to: '2026-12-27', events: 4, calls: 2, tokens: 7118, spend: 0.00713,
      unknown: 0, cacheSavings: 0, skipped: 2, compared: 2, tokenSavings: 7118, apeSavings: 0.00713 },
    month: { from: '2026-12-01', to: '2026-12-27', events: 4, calls: 2, tokens: 7118, spend: 0.00713,
      unknown: 0, cacheSavings: 0, skipped: 2, compared: 2, tokenSavings: 7118, apeSavings: 0.00713 },
  },
};
const local = url => url.protocol === 'http:' && url.hostname === '127.0.0.1' && !!url.port &&
  /^\/[a-f0-9]{48}\/$/.test(url.pathname);
const count = n => Number.isSafeInteger(n) && n >= 0;
const amount = n => Number.isFinite(n) && n >= 0;
const date = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s));

function valid(data) {
  if (data?.version !== 1 || typeof data.enabled !== 'boolean' || !Number.isFinite(Date.parse(data.updated)) ||
      !['input', 'output', 'cacheRead', 'cacheWrite'].every(key => amount(data.rates?.[key]))) return false;
  return Object.keys(periods).every(key => {
    const row = data.periods?.[key];
    const empty = key === 'session' && row?.from === null && row?.events === 0;
    return row && (empty || date(row.from) && date(row.to) && row.from <= row.to) &&
      ['events', 'calls', 'tokens', 'unknown', 'skipped', 'compared'].every(k => count(row[k])) &&
      row.calls + row.unknown + row.skipped === row.events && row.compared <= row.skipped &&
      amount(row.spend) && Number.isFinite(row.cacheSavings) &&
      (row.compared ? amount(row.apeSavings) && count(row.tokenSavings) :
        row.apeSavings === null && row.tokenSavings === null);
  });
}

const number = n => n.toLocaleString('en-US');
const dollars = n => {
  if (n === null) return '—';
  if (n !== 0 && Math.abs(n) < 0.000001) return n < 0 ? '>−$0.000001' : '<$0.000001';
  return n.toLocaleString('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6,
  });
};
const calendar = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
function range(row) {
  if (!row.from) return 'No session recorded';
  return calendar.formatRange(new Date(row.from), new Date(row.to));
}

function render(doc, data) {
  const make = (tag, text, css) => {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (css) el.className = css;
    return el;
  };
  const cards = Object.entries(periods).map(([key, title]) => {
    const row = data.periods[key];
    const card = make('article');
    card.dataset.period = key;
    const heading = make('h3', title);
    heading.id = 'title-' + key;
    card.setAttribute('aria-labelledby', heading.id);
    const matched = row.compared ? 'Estimated on ' + number(row.compared) +
      (row.compared === 1 ? ' matched skip' : ' matched skips') : 'No matched skips';
    const tokens = row.tokenSavings === null ? 'No estimate yet' : number(row.tokenSavings) + ' tokens saved';
    const summary = make('div', undefined, 'card-header');
    summary.append(heading, make('span', range(row), 'dates'));
    const estimate = make('div', undefined, 'estimate');
    if (row.compared) estimate.setAttribute('aria-label', 'Estimated APE savings');
    estimate.append(make('strong', dollars(row.apeSavings), 'ape-savings'),
      make('span', tokens, 'token-savings'));
    const used = make('div', undefined, 'used');
    const suffix = row.unknown ? ' · partial' : '';
    used.append(make('span', number(row.tokens) + ' tokens used · ' + dollars(row.spend) + suffix));
    const benefit = row.cacheSavings < 0 ? 'Cache premium ' : 'Cache discount ';
    used.append(make('span', benefit + dollars(Math.abs(row.cacheSavings)),
      row.cacheSavings < 0 ? 'warning' : ''));
    card.append(summary, estimate, make('p', matched, 'matched'), used);
    return card;
  });
  doc.getElementById('cards').replaceChildren(...cards);
  const lines = Object.entries(measures).map(([key, title]) => {
    const tr = make('tr'), th = make('th', title);
    th.scope = 'row';
    tr.dataset.measure = key;
    tr.append(th);
    for (const period of Object.keys(periods)) {
      const row = data.periods[period];
      const value = key === 'unpriced' ? row.skipped - row.compared : row[key];
      const warning = key === 'unknown' && value || value < 0;
      const text = key === 'spend' || key === 'cacheSavings' ? dollars(value) : number(value);
      tr.append(make('td', text, warning ? 'warning' : ''));
    }
    return tr;
  });
  doc.querySelector('#breakdown tbody').replaceChildren(...lines);
  const incomplete = Object.keys(periods).some(key => data.periods[key].unknown);
  doc.getElementById('coverage').textContent = incomplete
    ? 'Some turns lack usage records. Model tokens, spend and cache benefits include only metered turns.'
    : 'A skipped call without a previous match has no savings estimate.';
  const r = data.rates;
  doc.getElementById('rates').textContent = 'Prices per million tokens are ' + dollars(r.input) +
    ' for new input, ' + dollars(r.output) + ' for output, ' + dollars(r.cacheRead) +
    ' for cache reads and ' + dollars(r.cacheWrite) + ' for cache writes.';
  doc.getElementById('overview').hidden = false;
}

function mount(doc, win) {
  const get = id => doc.getElementById(id);
  function status(mode, message = '') {
    if (get('mode').textContent !== mode) {
      get('mode').textContent = mode;
      doc.body.dataset.mode = mode.toLowerCase().split(' ')[0];
    }
    if (get('notice').textContent !== message) get('notice').textContent = message;
    get('notice').hidden = !message;
  }
  for (const button of doc.querySelectorAll('[data-copy]')) {
    button.hidden = false;
    button.addEventListener('click', async () => {
      const code = get(button.dataset.copy);
      try {
        await win.navigator.clipboard.writeText(code.textContent);
        get('copied').textContent = 'Command copied.';
      } catch {
        win.getSelection()?.selectAllChildren(code);
        get('copied').textContent = 'Select and copy the highlighted command.';
      }
    });
  }
  if (!local(win.location)) {
    status('Recorded example', 'Two local sessions, one each in Codex and Claude Code. Each reused one approved reply. Both ran on the same day, so the week and month match. Set up tracking below to see your own activity.');
    render(doc, example);
    return;
  }
  get('home').href = '#top';
  get('pause').hidden = false;
  let timer, running = false, paused = false, previous = '';
  async function refresh() {
    if (running || paused) return;
    running = true;
    const controller = new AbortController();
    const timeout = win.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await win.fetch('./summary.json', {
        cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
      });
      if (!response.ok) throw Error('Unavailable');
      const data = await response.json();
      if (paused) return;
      if (!valid(data)) throw Error('Invalid summary');
      const key = JSON.stringify([data.periods, data.rates]);
      if (previous !== key) render(doc, data);
      previous = key;
      get('updated').textContent = 'Updated ' + new Date(data.updated).toLocaleString();
      if (!data.enabled) status('Tracking disabled', 'Enable tracking in this project to record new activity.');
      else status('Live', data.periods.session.events ? '' : 'Waiting for the first recorded session in this project.');
    } catch {
      if (!paused) status('Offline', (previous ? 'Showing the last successful update. ' : '') +
        'Cannot reach the local summary. Retrying automatically.');
    } finally {
      win.clearTimeout(timeout);
      running = false;
      if (!paused) timer = win.setTimeout(refresh, 3000);
    }
  }
  get('pause').addEventListener('click', () => {
    paused = !paused;
    get('pause').textContent = paused ? 'Resume updates' : 'Pause updates';
    win.clearTimeout(timer);
    if (paused) status('Paused', 'Dashboard updates paused. Recording settings are unchanged.');
    else { status('Connecting'); refresh(); }
  });
  status('Connecting');
  refresh();
}

if (typeof module === 'object') module.exports = { local, valid, range, dollars, render, mount, example };
else mount(document, window);
