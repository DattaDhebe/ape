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
  version: 1,
  updated: '2026-12-27T14:17:42.941Z',
  enabled: true,
  latest: {
    from: '2026-12-27', to: '2026-12-27', events: 1, calls: 0,
    tokens: 0, spend: 0, unknown: 0, cacheSavings: 0,
    skipped: 1, compared: 1, tokenSavings: 1693, apeSavings: 0.001702,
  },
  periods: {
    session: {
      from: '2026-12-27',
      to: '2026-12-27',
      events: 2,
      calls: 1,
      tokens: 1693,
      spend: 0.001702,
      unknown: 0,
      cacheSavings: 0,
      skipped: 1,
      compared: 1,
      tokenSavings: 1693,
      apeSavings: 0.001702,
      quality: {
        tasks: 2,
        attempts: 2,
        first: 2,
        passed: 2,
        pending: 0,
        replays: 1,
        rejected: 0,
        unknown: 0,
        spend: 0.001702,
        freshInput: 1690,
        costPerSuccess: 0.000851,
        fullInputSpend: 0.001702,
        fullInputPerSuccess: 0.000851
      }
    },
    week: {
      from: '2026-12-21',
      to: '2026-12-27',
      events: 4,
      calls: 2,
      tokens: 7154,
      spend: 0.007172,
      unknown: 0,
      cacheSavings: 0,
      skipped: 2,
      compared: 2,
      tokenSavings: 7154,
      apeSavings: 0.007172,
      quality: {
        tasks: 4,
        attempts: 4,
        first: 4,
        passed: 4,
        pending: 0,
        replays: 2,
        rejected: 0,
        unknown: 0,
        spend: 0.007172,
        freshInput: 7148,
        costPerSuccess: 0.001793,
        fullInputSpend: 0.007172,
        fullInputPerSuccess: 0.001793
      }
    },
    month: {
      from: '2026-12-01',
      to: '2026-12-27',
      events: 4,
      calls: 2,
      tokens: 7154,
      spend: 0.007172,
      unknown: 0,
      cacheSavings: 0,
      skipped: 2,
      compared: 2,
      tokenSavings: 7154,
      apeSavings: 0.007172,
      quality: {
        tasks: 4,
        attempts: 4,
        first: 4,
        passed: 4,
        pending: 0,
        replays: 2,
        rejected: 0,
        unknown: 0,
        spend: 0.007172,
        freshInput: 7148,
        costPerSuccess: 0.001793,
        fullInputSpend: 0.007172,
        fullInputPerSuccess: 0.001793
      }
    }
  },
  rates: {
    input: 1,
    output: 4,
    cacheRead: 0.1,
    cacheWrite: 1.25
  }
};
const local = url => url.protocol === 'http:' && url.hostname === '127.0.0.1' && !!url.port &&
  /^\/[a-f0-9]{48}\/$/.test(url.pathname);
const count = n => Number.isSafeInteger(n) && n >= 0;
const amount = n => Number.isFinite(n) && n >= 0;
const date = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s));

function validQuality(q, tokens, rates) {
  if (q === undefined) return true; // Older snapshots have usage only.
  if (!q || !['tasks', 'attempts', 'first', 'passed', 'pending', 'replays', 'rejected', 'unknown']
    .every(key => count(q[key])) || !amount(q.spend)) return false;
  if (q.tasks > q.attempts || q.first > q.passed || q.passed > q.tasks - q.pending ||
      q.rejected > q.replays || q.replays > q.attempts || q.unknown > q.attempts) return false;
  function validPrice(spend, perSuccess) {
    if (!amount(spend)) return false;
    if (!q.passed || q.pending || q.unknown) return perSuccess === null;
    return amount(perSuccess) && Math.abs(spend / q.passed - perSuccess) <=
      1e-11 + Number.EPSILON * spend;
  }
  const older = !Object.hasOwn(q, 'fullInputSpend') && !Object.hasOwn(q, 'fullInputPerSuccess');
  if (Object.hasOwn(q, 'freshInput')) {
    if (!count(q.freshInput) || q.freshInput > tokens ||
        (q.freshInput && q.attempts === q.replays)) return false;
    // Both totals include these fresh inputs, even after repricing existing
    // cache activity. Allow for 12-place snapshots and summing many charges.
    const freshCost = q.freshInput * rates.input / 1e6;
    const covers = spend => freshCost <= spend + 5e-13 + Number.EPSILON * (q.attempts + 4) * spend;
    if (!covers(q.spend) || (!older && (!amount(q.fullInputSpend) || !covers(q.fullInputSpend)))) return false;
  }
  return validPrice(q.spend, q.costPerSuccess) &&
    (older || validPrice(q.fullInputSpend, q.fullInputPerSuccess));
}

function valid(data) {
  if (data?.version !== 1 || typeof data.enabled !== 'boolean' || !Number.isFinite(Date.parse(data.updated)) ||
      !['input', 'output', 'cacheRead', 'cacheWrite'].every(key =>
        amount(data.rates?.[key]) && data.rates[key] <= 1e6)) return false;
  function validPeriod(row, session = false) {
    const empty = session && row?.from === null && row?.events === 0;
    return row && (empty || date(row.from) && date(row.to) && row.from <= row.to) &&
      ['events', 'calls', 'tokens', 'unknown', 'skipped', 'compared'].every(k => count(row[k])) &&
      row.calls + row.unknown + row.skipped === row.events && row.compared <= row.skipped &&
      amount(row.spend) && Number.isFinite(row.cacheSavings) && validQuality(row.quality, row.tokens, data.rates) &&
      (row.compared ? amount(row.apeSavings) && count(row.tokenSavings) :
        row.apeSavings === null && row.tokenSavings === null);
  }
  if (!Object.keys(periods).every(key => validPeriod(data.periods?.[key], key === 'session'))) return false;
  const last = data.latest;
  if (last === undefined) return true;
  const session = data.periods.session;
  return !!(validPeriod(last) && last.events === 1 && last.from === last.to &&
    last.from >= session.from && last.to <= session.to &&
    ['calls', 'skipped', 'compared', 'unknown', 'tokens'].every(k => last[k] <= session[k]) &&
    last.skipped - last.compared <= session.skipped - session.compared &&
    (last.calls || (!last.tokens && !last.spend && !last.cacheSavings)) &&
    (!last.compared || (last.tokenSavings <= session.tokenSavings && last.apeSavings <= session.apeSavings)));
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

function latestTurn(row) {
  if (!row) return '';
  if (row.compared) return number(row.tokenSavings) + ' tokens saved · ' + dollars(row.apeSavings) +
    ' estimated cost avoided by reusing a checked answer';
  if (row.skipped) return 'Handled locally · No matching call to estimate savings';
  if (row.unknown) return 'Missing usage · No estimate available';
  return number(row.tokens) + ' tokens used · ' + dollars(row.spend) + ' estimated spend';
}

function shareSaved(row) {
  if (!row.compared || row.unknown || row.skipped !== row.compared) return null;
  const total = row.tokens + row.tokenSavings;
  return total ? row.tokenSavings / total : null;
}

// For validated summaries only. Reprice fresh tokens once. All existing
// reads, writes, outputs, fees, retries and successful tasks stay fixed.
function cacheCeiling(q, rates) {
  if (!q || !Object.hasOwn(q, 'freshInput') || q.pending || q.unknown ||
      !q.passed || !q.spend || !q.costPerSuccess) return null;
  const discount = Math.max(0, rates.input - rates.cacheRead);
  const reduction = Math.min(q.spend, q.freshInput * discount / 1e6);
  const share = reduction / q.spend;
  const percent = Number((share * 100).toFixed(1));
  // Never round a near miss into a claim that the target is attainable.
  const near = Math.abs(reduction - 0.3 * q.spend) <= 1.5e-13 + Number.EPSILON * (q.attempts + 4) * q.spend;
  const label = share && !percent ? '<0.1' : percent === 30 && share < 0.3 && !near ? '<30' :
    percent === 100 && share < 1 ? '>99.9' : number(percent);
  const goal = near ? 'Near the 30% threshold.' : share < 0.3 ?
    'Caching alone falls short of 30%.' : '30% is within this ceiling.';
  return { perSuccess: reduction / q.passed, percent: label + '%', goal };
}

function outcomes(make, q, rates) {
  const panel = make('section', undefined, 'outcomes');
  const header = make('div', undefined, 'bar');
  header.append(make('h4', 'Task outcomes'));
  panel.append(header);
  if (!q?.tasks) {
    panel.append(make('p', 'No tracked tasks in this period.', 'hint'));
    return panel;
  }
  const rated = q.tasks - q.pending;
  const fraction = n => rated ? number(n) + ' of ' + number(rated) : '—';
  header.append(make('span', number(q.attempts) + (q.attempts === 1 ? ' attempt' : ' attempts'), 'hint'));
  const metrics = make('dl');
  function add(label, value, css) {
    const entry = make('div', undefined, css);
    entry.append(make('dt', label), make('dd', value));
    metrics.append(entry);
  }
  add('First-try passes', fraction(q.first));
  add('Eventual passes', fraction(q.passed));
  add('Rejected replays', q.replays ? number(q.rejected) : 'No replays', q.rejected ? 'warning' : '');
  add('Est. cost per success', dollars(q.costPerSuccess), 'per-success');
  if (q.fullInputPerSuccess != null && q.fullInputPerSuccess !== q.costPerSuccess) {
    add('At full input price', dollars(q.fullInputPerSuccess));
  }
  const ceiling = cacheCeiling(q, rates);
  if (ceiling) add('Theoretical cache ceiling', dollars(ceiling.perSuccess) + ' · ' + ceiling.percent);
  panel.append(metrics);
  if (ceiling) {
    const note = !q.freshInput ? 'No fresh input left to cache.' :
      rates.input <= rates.cacheRead ? 'Cache reads have no price advantage.' :
      'Maximum extra reduction per success if ' + (q.freshInput === 1 ? 'one fresh token became a cache read.' :
        'all ' + number(q.freshInput) + ' fresh tokens became cache reads.');
    panel.append(make('p', note + ' ' + ceiling.goal, 'hint'));
  }
  const reasons = [];
  if (q.pending) reasons.push(number(q.pending) + (q.pending === 1 ? ' task unrated' : ' tasks unrated'));
  if (q.unknown) reasons.push(number(q.unknown) + (q.unknown === 1 ? ' usage gap' : ' usage gaps'));
  if (rated && !q.passed) reasons.push('No passes');
  if (reasons.length) panel.append(make('p', reasons.join(' · '), 'hint warning'));
  return panel;
}

// A rating or a new day can rebuild all three cards without changing their
// readings. Track each visible metric independently across those refreshes.
const lastReadings = new WeakMap();
function render(doc, data) {
  const make = (tag, text, css) => {
    const el = doc.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (css) el.className = css;
    return el;
  };
  const tracked = Object.keys(periods).some(key => data.periods[key].quality?.tasks);
  doc.getElementById('no-ratings').hidden = tracked;
  const latest = doc.getElementById('latest');
  const message = latestTurn(data.latest);
  if (message !== latest.dataset.message) {
    latest.dataset.message = message;
    latest.dataset.saved = data.latest?.compared ? 'yes' : 'no';
    latest.hidden = !message;
    latest.replaceChildren(make('strong', 'Latest turn'), make('span', message));
  }
  const container = doc.getElementById('cards');
  const previous = lastReadings.get(container) ?? {};
  const readings = {};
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
    // The final amount is readable immediately, including during motion.
    const value = dollars(row.apeSavings);
    const total = make('strong', value, 'ape-savings');
    if (row.apeSavings !== null && previous[key]?.value !== value) total.dataset.changed = 'yes';
    estimate.append(total, make('span', tokens, 'token-savings'));
    const used = make('div', undefined, 'used');
    const suffix = row.unknown ? ' · partial' : '';
    used.append(make('span', number(row.tokens) + ' tokens used · ' + dollars(row.spend) + suffix));
    const benefit = row.cacheSavings < 0 ? 'Cache premium ' : 'Cache discount ';
    used.append(make('span', benefit + dollars(Math.abs(row.cacheSavings)),
      row.cacheSavings < 0 ? 'warning' : ''));
    card.append(summary, estimate);
    const share = shareSaved(row);
    readings[key] = { value, share };
    if (share !== null) {
      const label = make('div', undefined, 'share');
      const track = make('div', undefined, 'share-track');
      const start = previous[key]?.share ?? 0;
      if (start !== share && track.style) {
        track.style.setProperty('--from-share', (start * 100) + '%');
        track.style.setProperty('--to-share', (share * 100) + '%');
        track.dataset.changed = 'yes';
      }
      const bar = make('progress');
      bar.value = share;
      bar.setAttribute('aria-hidden', 'true');
      track.append(bar);
      const percent = share > 0 && share < 0.001 ? '<0.1' : share < 1 && share > 0.999 ? '>99.9' :
        number(Number((share * 100).toFixed(1)));
      label.append(track, make('span', percent + '% of estimated tokens saved'));
      card.append(label);
    }
    card.append(make('p', matched, 'matched'), used);
    if (tracked) card.append(outcomes(make, row.quality, data.rates));
    return card;
  });
  container.replaceChildren(...cards);
  lastReadings.set(container, readings);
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
    status('Recorded example', 'Two local sessions, one each in Codex and Claude Code. Both gave the correct answer to the same number comparison and reused it once. Both ran on the same day, so the week and month match. Set up tracking below to see your own activity.');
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
      const key = JSON.stringify([data.periods, data.rates, data.latest]);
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

if (typeof module === 'object') module.exports = { local, valid, range, dollars, render, mount, example, latestTurn, shareSaved, cacheCeiling };
else mount(document, window);
