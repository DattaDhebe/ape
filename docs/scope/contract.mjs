import rows from './contract-data.mjs';
import { clients, labels, groups, languages, analyze, money, digits, cost,
  passes, percent } from './contract-summary.mjs';

const $ = id => document.getElementById(id);
const element = (tag, text, cls) => {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (cls) item.className = cls;
  return item;
};
const query = new URLSearchParams(location.search);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const controls = ['agent', 'workload', 'round', 'price', 'baseline'];
const buttons = [...document.querySelectorAll('[data-key]')];
const measures = {
  unit: 'Estimated USD per success', passed: 'Correct on the first attempt',
  tokens: 'Total tokens', output: 'Output tokens', spend: 'Estimated spend in USD',
};
const { totals, differences, checks, cleared } = analyze(rows);
const options = Object.keys(labels);
let metric = 'unit';
let timer;
let lastGrid;

function renderBars(values, full) {
  $('measure').textContent = measures[metric];
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.key === metric));
  const key = full && ['unit','spend'].includes(metric) ? metric === 'unit' ? 'fullUnit' : 'fullSpend' : metric;
  const scale = metric === 'passed' ? values[0].attempts : Math.max(...values.map(r => r[key] ?? 0), 0);
  $('bars').replaceChildren(...values.map(r => {
    const plot = element('div', undefined, 'plot ' + r.arm);
    const caption = metric === 'unit' ? cost(r, full) : metric === 'spend' ? money(r[key]) :
      metric === 'passed' ? passes(r) + ' · ' + percent(r.passed / r.attempts) : digits(r[key]);
    const track = element('div', undefined, 'track');
    track.setAttribute('aria-hidden', 'true');
    if (r[key] == null) track.classList.add('unknown');
    else {
      const fill = element('b');
      fill.style.width = (scale ? 100 * r[key] / scale : 0) + '%';
      track.append(fill);
    }
    plot.append(element('span', labels[r.arm]), track, element('strong', caption));
    return plot;
  }));
}

function verdict(r) {
  if (r.status !== 'complete') return { exit: 'Delivery failed', limit: 'Reached the limit', unmetered: 'Missing usage' }[r.status];
  if (r.workload === 'code') {
    const form = { fenced: 'Code block', plain: 'Plain function', other: 'Other format' }[r.kind];
    return form + (r.working ? ' passed all tests' : ' failed executable checks') +
      (r.working && !r.passed ? ' but missed the requested format' : '');
  }
  if (r.workload === 'writing') return r.passed ? 'Met all four criteria' : 'Missed a writing criterion';
  if (r.kind === 'wrapped') return 'Correct value with an extra wrapper';
  return r.passed ? 'Exact answer' : 'Answer did not match';
}

function grid(agent, workload, round) {
  const id = [agent, workload, round].join('/');
  if (lastGrid === id) return;
  lastGrid = id;
  const content = $('attempt-grid');
  const subset = rows.filter(r => r.agent === agent && (!round || r.round === round) &&
    (workload === 'all' || r.workload === workload));
  content.after($('receipt'));
  content.replaceChildren(element('span', 'Task', 'axis'),
    ...['Original','Repeat','Current','Conditional'].map(t => element('span', t, 'column')));
  let selected;
  const lookup = new Map(subset.map(r => [[r.round,r.id,r.arm].join('/'), r]));
  for (const group of subset.filter(r => r.arm === 'original')) {
    const cell = element('span', groups[group.workload], 'task');
    cell.append(element('small', group.language.toUpperCase() + ' · Round ' + group.round));
    content.append(cell);
    const cells = options.map(arm => {
      const r = lookup.get([group.round, group.id, arm].join('/'));
      const label = labels[arm] + ' · ' + languages[r.language] + ' · ' + groups[r.workload] + ' · Round ' + r.round;
      const b = element('button', r.passed ? 'Pass' : 'Fail');
      b.type = 'button';
      b.dataset.pass = String(r.passed);
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', label + ' · ' + b.textContent);
      b.onclick = () => {
        selected?.setAttribute('aria-pressed', 'false');
        selected = b;
        b.setAttribute('aria-pressed', 'true');
        const c = r.calls[0];
        const tokens = c ? [digits(c.input) + ' fresh', digits(c.cacheRead) + ' read',
          digits(c.cacheWrite) + ' written', digits(c.output) + ' generated'].join(' · ') + ' tokens.' : 'Usage unavailable.';
        cells.at(-1).after($('receipt'));
        $('receipt').textContent = label + '. ' + verdict(r) + '. ' + tokens;
      };
      return b;
    });
    content.append(...cells);
    if (!selected) cells.at(-1).click();
  }
}

function render() {
  const agent = $('agent').value, workload = $('workload').value, round = Number($('round').value);
  const baseline = $('baseline').value, full = $('price').value === '1';
  const same = r => r.agent === agent && r.workload === workload && r.round === round;
  const values = totals.filter(same);
  renderBars(values, full);
  const a = values.find(r => r.arm === baseline), b = values.at(-1);
  const delta = differences.find(r => same(r) && r.baseline === baseline && r.optimized === 'conditional');
  const saved = full ? delta.fullSaved : delta.saved;
  $('delta').dataset.sign = saved > 0 ? 'lower' : saved < 0 ? 'higher' : '';
  $('delta').textContent = saved === null ? 'No comparable cost per success' :
    saved === 0 ? 'Same cost per success' : percent(Math.abs(saved)) + (saved > 0 ? ' lower' : ' higher') + ' cost per success';
  $('outcome').classList.toggle('lost', !!delta.lost);
  $('outcome').textContent = passes(a) + ' → ' + passes(b) + ' correct · ' + delta.gained + ' gained · ' + delta.lost + ' lost';
  const selected = checks.filter(r => r.agent === agent && (workload === 'all' || r.workload === workload));
  const summary = selected.length === 1 ? selected[0].reason :
    selected.filter(r => r.qualified).length + '/4 workloads qualified';
  $('decision').textContent = clients[agent] + ' · ' + groups[workload] + ' · All four rounds, both prices and all controls · ' + summary;
  grid(agent, workload, round);
}

function stop() {
  clearInterval(timer);
  timer = undefined;
  $('play').textContent = 'Play metrics';
  $('play').setAttribute('aria-pressed', 'false');
}

$('play').onclick = () => {
  if (timer) return stop();
  $('play').textContent = 'Pause';
  $('play').setAttribute('aria-pressed', 'true');
  timer = setInterval(() => {
    const next = (buttons.findIndex(b => b.dataset.key === metric) + 1) % buttons.length;
    metric = buttons[next].dataset.key;
    render();
  }, 3800);
};
for (const b of buttons) b.onclick = () => { stop(); metric = b.dataset.key; render(); };
for (const id of controls) {
  if ([...$(id).options].some(o => o.value === query.get(id))) $(id).value = query.get(id);
  $(id).onchange = () => { stop(); render(); };
}
$('inspect').ontoggle = () => { if ($('inspect').open) stop(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
motion.addEventListener('change', stop);
$('overview').textContent = cleared + '/8 client and workload pairs qualified across both unchanged baselines and current APE. ' +
  (cleared < 8 ? 'The installed rule stays unchanged.' : 'All pairs met the study criteria.');
$('chart').hidden = false;
render();
if (location.hash === '#inspect') $('inspect').open = true;
if (['#inspect', '#chart'].includes(location.hash)) $(location.hash.slice(1)).scrollIntoView();
if (query.get('play') === '1' && !motion.matches && !$('inspect').open) $('play').click();
