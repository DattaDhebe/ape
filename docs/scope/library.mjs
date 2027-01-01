import { compare, summarize } from '../row-hook/library-score.mjs';
import { metered } from '../row-hook/coverage.mjs';

// Import one evidence set per page. A paired study has no third setup.
const study = document.documentElement.dataset.study;
const panel = study === 'clubs' ? await import('./clubs.mjs?v=2') :
  study === 'transit' ? await import('./transit.mjs') : null;
const data = panel?.data ?? (await import('./library-data.mjs')).default;
const sizes = panel ? null : (await import('./library-layout.mjs')).sizes;
const $ = key => document.getElementById(key);
const names = panel?.names ?? { baseline: 'Full', scoped: 'Folders', optimized: 'Overview' };
const arms = Object.keys(names);
const colors = panel?.compare ? ['original', 'compact'] : ['original', 'installed', 'compact'];
const work = { code: 'Repair', classification: 'Label', extraction: 'Extraction', writing: 'Writing' };
const modes = {
  unit: ['Estimated USD per success', 'All estimated spend divided by first passes. Zero passes leave the price undefined.'],
  passed: ['First attempts passed', 'The exact count of correct attempts. Eventual passes are the same because no separate retries were allowed.'],
  tokens: ['Total tokens', 'Fresh input, cache reads, cache writes and output across all attempts.'],
  spend: ['Estimated USD spent', 'Includes failed attempts and all measured model calls, even when the client failed to finish.'],
  nCalls: ['Model calls', 'Includes tool turns, corrections and interrupted calls.'],
  ...panel ? { nTools: ['Tool calls', 'Includes reads, searches, saves, checks and rejected tool requests.'] } :
    { references: ['Folder guide reads', 'Successful reads of a nested guide by tool. Automatic loading and searches are excluded.'] },
};
const summaries = panel?.summarize ? panel.summarize(data.rows, data.order) : summarize(data.rows);
const choices = panel?.compare ? [panel.compare(data.rows, data.order)] :
  [compare(data.rows), compare(data.rows, 'baseline', 'scoped'), compare(data.rows, 'scoped', 'optimized')];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const buttons = [...document.querySelectorAll('[data-key]')];
const query = new URLSearchParams(location.search);
const currency = value => '$' + value.toFixed(6);
const group = value => value.toLocaleString('en-US');
const outcome = { inconclusive: 'Inconclusive', miss: 'Target missed', target: '30% target met', stretch: '50% stretch goal met' };
const make = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
function isSelected(row) {
  return row.agent === $('agent').value && row.workload === $('workload').value && row.round === Number($('round').value);
}

let measure = Object.hasOwn(modes, query.get('metric')) ? query.get('metric') : 'unit';
let timer;
function render() {
  const totals = summaries.filter(isSelected);
  const full = $('price').value === '1';
  const key = full && measure === 'unit' ? 'fullUnit' : full && measure === 'spend' ? 'fullSpend' : measure;
  const max = measure === 'passed' ? totals[0].attempts : Math.max(1e-9, ...totals.map(r => r[key] ?? 0));
  $('measure').textContent = modes[measure][0];
  $('measure-note').textContent = modes[measure][1];
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.key === measure));
  $('bars').replaceChildren();
  for (const [i, row] of totals.entries()) {
    const line = document.createElement('div');
    line.className = 'plot ' + colors[i];
    const rail = document.createElement('div');
    rail.className = 'track';
    rail.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('b');
    const value = row[key];
    fill.style.width = (value ?? 0) / max * 100 + '%';
    rail.append(fill);
    const label = value === null ? (measure === 'unit' && !row.passed ? 'Undefined' : 'Unknown') :
      measure === 'passed' ? value + ' / ' + row.attempts :
        ['unit', 'spend'].includes(measure) ? currency(value) : group(value);
    line.append(make('span', names[row.arm]), rail, make('strong', label));
    $('bars').append(line);
  }
  const change = choices[Number($('pair')?.value ?? 0)].find(isSelected);
  const selected = [change.baseline, change.optimized].map(a => totals.find(t => t.arm === a));
  const rate = full ? change.fullSaved : change.saved;
  const sign = rate > 0 ? 'lower' : rate < 0 ? 'higher' : '';
  $('delta').dataset.sign = change.lost && sign === 'lower' ? '' : sign;
  $('delta').textContent = rate === null ? 'Savings unavailable' : rate === 0 ? 'Same cost per success' :
    (Math.abs(rate) * 100).toFixed(2) + '% ' + sign + ' cost per success';
  $('outcome').textContent = selected.map(t => t.passed + '/' + t.attempts).join(' → ') +
    ' correct · ' + change.gained + ' gained · ' + change.lost + ' lost';
  $('outcome').classList.toggle('lost', change.lost > 0);
  const reason = selected.some(t => !t.matched) ? 'The openings did not all match.' :
    selected.some(t => t.tokens === null) ? 'A model call has unknown usage.' :
    selected.some(t => !t.passed) ? 'At least one setup had zero successes.' :
    rate === null ? 'The cache restarts did not match.' :
    change.lost ? 'At least one previously correct answer failed.' :
    'Each price and round counts toward the decision.';
  const verdict = change.lost ? 'Accuracy check failed.' : outcome[change.decision] + ' for this comparison.';
  $('decision').textContent = verdict + ' ' + reason +
    ' A single workload or round cannot establish the overall goal.';
}

function inspect(row, button) {
  for (const b of $('attempt-grid').querySelectorAll('button')) b.setAttribute('aria-pressed', b === button);
  const m = metered([row]);
  const result = row.passed ? 'Passed' : row.status !== 'complete' ? 'Failed (' + (row.failure || row.status) + ')' :
    row.workload !== 'code' ? 'Failed grading' : !row.edited ? 'No saved edit' :
      !row.working ? 'Saved code failed grading' : 'No passing check after the edit';
  const summary = (m.missing ? 'Incomplete usage · measured subtotal only · ' : '') +
    group(m.tokens) + ' tokens · ' + currency($('price').value === '1' ? m.fullSpend : m.spend);
  $('receipt').textContent = names[row.arm] + ' · ' + row.id + ' · Round ' + row.round + ' · ' + result +
    '. ' + summary + '. Recorded tokens include ' + group(m.input) + ' fresh, ' + group(m.read) +
    ' read from cache, ' + group(m.write) + ' written to cache and ' + group(m.output) +
    ' generated. ' + row.tools.length + ' tool calls' +
    (panel ? '. ' + panel.guide(row) : ', ' + row.references + ' folder reads.');
}

function attempts() {
  const grid = $('attempt-grid');
  const current = grid.querySelector('[aria-pressed="true"]')?.dataset.id;
  grid.replaceChildren(...['Task', ...Object.values(names)].map(text => make('span', text)));
  const rows = data.rows.filter(r => r.agent === $('agent').value &&
    ($('workload').value === 'all' || r.workload === $('workload').value) &&
    (!$('round').selectedIndex || Number($('round').value) === r.round));
  const seen = new Set();
  for (const r of rows) {
    const key = r.id + '/' + r.round;
    if (seen.has(key)) continue;
    seen.add(key);
    const task = make('span', work[r.workload] + ' ');
    task.className = 'task';
    task.append(make('small', r.language.toUpperCase() + ' · Round ' + r.round));
    if (panel) task.append(make('small', panel.label(r.id)));
    grid.append(task);
    for (const arm of arms) {
      const row = rows.find(t => t.arm === arm && t.round === r.round && t.id === r.id);
      const b = make('button', row.passed ? 'Pass' : 'Fail');
      b.type = 'button';
      b.dataset.id = key + '/' + arm;
      b.dataset.pass = row.passed;
      b.setAttribute('aria-label', names[arm] + ' ' + task.innerText + ' ' + b.textContent);
      b.onclick = () => inspect(row, b);
      grid.append(b);
    }
  }
  const all = [...grid.querySelectorAll('button')];
  (all.find(b => b.dataset.id === current) || all[0]).click();
}

function layout(start) {
  $('blueprint').replaceChildren();
  for (const button of $('start').children) button.setAttribute('aria-pressed', button.dataset.start === start);
  for (const arm of arms) {
    const column = document.createElement('div');
    const bytes = sizes[arm].root + (start === 'root' ? 0 : sizes[arm][start] ?? 0);
    const heading = make('h3', names[arm]);
    heading.append(make('small', group(bytes) + ' bytes'));
    column.append(heading);
    for (const name of ['Loans', 'Holds', 'Rooms', 'Returns', 'Events', 'Cards']) {
      const same = start === name.toLowerCase();
      const p = make('p', name);
      if (same) p.className = 'local';
      p.append(make('span', arm === 'baseline' || same ? 'Full text' : arm === 'optimized' ? 'Overview + path' : 'Path'));
      column.append(p);
    }
    $('blueprint').append(column);
  }
}
function pause() {
  clearInterval(timer);
  timer = null;
  $('play').textContent = 'Play metrics';
}
function play() {
  if (timer) return pause();
  $('play').textContent = 'Pause';
  timer = setInterval(() => {
    const keys = Object.keys(modes);
    measure = keys[(keys.indexOf(measure) + 1) % keys.length];
    render();
  }, 4000);
}
for (const id of ['agent', 'workload', 'price', 'round', 'pair']) {
  const select = $(id);
  if (!select) continue;
  if ([...select.options].some(o => o.value === query.get(id))) select.value = query.get(id);
  select.onchange = () => { pause(); render(); attempts(); panel?.refresh(); };
}
for (const b of buttons) b.onclick = () => { pause(); measure = b.dataset.key; render(); };
if (!panel) for (const b of $('start').children) b.onclick = () => { pause(); layout(b.dataset.start); };
$('play').onclick = play;
$('attempts').ontoggle = () => { if ($('attempts').open) pause(); };
motion.addEventListener('change', () => { if (motion.matches) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('offline').hidden = true;
$('chart').hidden = false;
render();
attempts();
if (panel) panel.mount(pause);
else layout('root');
if (!motion.matches && query.get('play') === '1') play();
