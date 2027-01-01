import original from './data.mjs';
import replication from './delivery.mjs';
import { compare, summarize } from './score.mjs';
import { interruptions, metered, pairedRestarts } from './coverage.mjs';
import examples from './examples.mjs';

const $ = id => document.getElementById(id);
function dataset(data) {
  return { rows: data.rows, all: summarize(data.rows), changes: compare(data.rows) };
}
function delivery(adapter) {
  const rows = replication.rows.filter(r => r.agent !== 'codex' || r.arm !== (adapter ? 'optimized' : 'adapter'))
    .map(({ failure, ...r }) => r.arm === 'adapter' ? { ...r, arm: 'optimized' } : r);
  return dataset({ rows });
}
const studies = { original: dataset(original), native: delivery(false), adapter: delivery(true) };
const labels = { unit: 'Estimated cost per success', passed: 'First-attempt accuracy',
  tokens: 'Total tokens', nCalls: 'Model calls', nTools: 'Tool calls', spend: 'Estimated spend' };
const decisions = { miss: 'Missed target', inconclusive: 'Inconclusive', target: 'Reached 30%', stretch: 'Reached 50%' };
const integer = n => n.toLocaleString('en-US');
const usd = n => '$' + n.toFixed(7);
const full = () => $('price').value === '1';
const buttons = [...document.querySelectorAll('[data-key]')];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
if (params.get('workload') === 'extraction') $('workload').value = 'extraction';
if (params.get('agent') === 'claude') $('agent').value = 'claude';
if (Object.hasOwn(studies, params.get('trial'))) $('trial').value = params.get('trial');
let metric = 'unit', timer;

function inspect(row, trigger) {
  pause();
  for (const button of $('cases').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button === trigger);
  }
  $('trace').hidden = false;
  $('traceTitle').textContent = trigger.getAttribute('aria-label');
  const repair = row.workload !== 'code' ? '' : !row.edited ? ' No file change.' :
    ' File ' + (row.working ? 'passed.' : 'failed.') +
    (row.verified ? ' Agent saw a passing check.' : ' No passing check after the final edit.');
  const actions = row.tools.map(t => t.tool + (t.ok ? '' : ' (failed)'));
  $('result').textContent = 'Session ' + row.status + '.' + repair +
    (row.status === 'unmetered' ? ' Last charge unknown.' : '') +
    (actions.length ? ' Tools in order — ' + actions.join(' → ') : ' No tool calls.');
  $('turns').replaceChildren();
  row.calls.forEach((call, i) => {
    const li = document.createElement('li');
    const step = document.createElement('b');
    step.textContent = 'Call ' + (i + 1);
    const price = document.createElement('strong');
    price.textContent = usd(call.extraCost + (20 * call.input + (full() ? 20 : 2) * call.cacheRead +
      25 * call.cacheWrite + 80 * call.output) / 20e6);
    li.append(step, [integer(call.input) + ' fresh', integer(call.cacheRead) + ' cached',
      integer(call.cacheWrite) + ' written', integer(call.output) + ' output'].join(' · '), price);
    $('turns').append(li);
  });
  $('trace').scrollIntoView({ block: 'nearest' });
}

function attempts(rows) {
  $('trace').hidden = true;
  $('cases').replaceChildren();
  for (const baseline of rows.filter(r => r.arm === 'baseline')) {
    const after = rows.find(r => r.arm === 'optimized' && r.id === baseline.id && r.round === baseline.round);
    const tr = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = baseline.id + ' · R' + baseline.round;
    const activation = document.createElement('td');
    activation.textContent = after.active ? 'Added' : 'None';
    tr.append(name, activation);
    for (const row of [baseline, after]) {
      const td = document.createElement('td');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = row.passed ? 'Pass' : row.status === 'complete' ? 'Fail' : row.status;
      const arm = row === baseline ? 'Baseline' : $('treatment').textContent;
      button.setAttribute('aria-label', [name.textContent, arm, button.textContent].join(' · '));
      button.setAttribute('aria-controls', 'trace');
      button.setAttribute('aria-pressed', 'false');
      button.onclick = () => inspect(row, button);
      td.append(button);
      td.dataset.pass = row.passed;
      tr.append(td);
    }
    $('cases').append(tr);
  }
}

function render(refresh = true) {
  const agent = $('agent').value, workload = $('workload').value, round = Number($('round').value);
  $('adapter').disabled = agent !== 'codex';
  if ($('adapter').disabled && $('trial').value === 'adapter') $('trial').value = 'native';
  const trial = $('trial').value;
  const data = studies[trial];
  const adapted = agent === 'codex' && trial !== 'native';
  $('treatment').textContent = adapted ? 'With adapter' : 'With hook';
  $('armName').textContent = adapted ? 'Adapter' : 'Hook';
  $('placement').textContent = (trial === 'original' ? 'Original study. ' : 'Replication on the same tasks. ') +
    (agent === 'claude' ? 'Claude Code passed the field in its native system context.' : adapted ?
      'A benchmark adapter moved the field before the question. Project setup does not install this adapter.' :
      'Codex kept the field after the question in its original developer message.');
  const selected = r => r.agent === agent && (!round || r.round === round) &&
    (workload === 'all' || r.workload === workload || workload === r.workload + '-' + r.language);
  const slice = r => r.agent === agent && r.workload === workload && r.round === round;
  const totals = data.all.filter(slice);
  const result = data.changes.find(slice);
  const key = full() && metric === 'unit' ? 'fullUnit' : full() && metric === 'spend' ? 'fullSpend' : metric;
  const values = totals.map(r => metric === 'passed' ? r.passed / r.attempts : r[key]);
  const top = metric === 'passed' ? 1 : Math.max(...values, Number.EPSILON);
  $('chart').textContent = labels[metric];
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.key === metric));
  [...$('chartRows').children].forEach((bar, i) => {
    const n = values[i], entry = totals[i], track = bar.querySelector('.track');
    track.style.visibility = n === null ? 'hidden' : 'visible';
    track.firstElementChild.style.width = (n ?? 0) / top * 100 + '%';
    bar.lastElementChild.textContent = n === null ? (entry.tokens === null ? 'Unknown' : 'Undefined') :
      metric === 'passed' ? entry.passed + '/' + entry.attempts + ' · ' + (100 * n).toFixed(1) + '%' :
      ['unit', 'spend'].includes(metric) ? usd(n) : integer(n);
  });
  if (!refresh) return;
  const rows = data.rows.filter(selected);
  const saved = full() ? result.fullSaved : result.saved;
  const change = saved == null ? 'unavailable' : saved === 0 ? 'unchanged' :
    (Math.abs(saved) * 100).toFixed(2) + (saved > 0 ? '% lower' : '% higher');
  $('delta').textContent = 'Estimated cost per success · ' + change;
  $('delta').dataset.change = saved > 0 ? 'less' : saved < 0 ? 'more' : 'same';
  const [before, after] = totals;
  const movement = property => {
    const a = before[property], b = after[property];
    if (!a || b === null) return 'unavailable';
    if (a === b) return 'unchanged';
    return (100 * Math.abs(1 - b / a)).toFixed(2) + (b < a ? '% lower' : '% higher');
  };
  $('volume').textContent = 'Total estimated spend ' + movement(full() ? 'fullSpend' : 'spend') +
    ' · Total tokens ' + movement('tokens');
  $('details').textContent = 'First passes ' + before.passed + ' → ' + after.passed + ' of ' + after.attempts +
    ' · ' + result.gained + ' gained · ' + result.lost + ' lost · Field added on ' +
    after.active + ' of ' + after.attempts + ' attempts.';
  const missing = rows.filter(r => r.status === 'unmetered').length;
  const gaps = interruptions(data.rows).filter(g => g.agent === agent && (!round || g.round === round));
  const partial = [];
  for (const arm of ['baseline', 'optimized']) {
    const known = metered(rows.filter(r => r.arm === arm));
    if (known.missing) partial.push((arm === 'baseline' ? 'Baseline' : 'Hook') + ' recorded ' + known.measured +
      ' charges covering ' + integer(known.tokens) + ' tokens and an estimated ' +
      usd(full() ? known.fullSpend : known.spend) + '. The total is unknown.');
  }
  $('gaps').hidden = !gaps.length;
  const paired = pairedRestarts(gaps);
  const interruptionsShown = paired ? gaps.filter(g => g.arm === 'baseline') : gaps;
  if (!missing && gaps.length) partial.push('Usage is complete for this selection. Another workload interrupted the shared cache.');
  $('gaps').textContent = [...partial, ...interruptionsShown.map(g => 'Round ' + g.round + ', ' +
    (paired ? 'both setups' : g.arm) + ' · Missing usage on ' +
    g.id + '.' + (g.resumed ? ' A cold restart at ' + g.resumed + ' may affect later cache hits.' : ''))].join(' ');
  const decision = missing ? 'Inconclusive' : workload.startsWith('extraction-') || !paired ?
    'Descriptive only' : decisions[result.decision] + ' across both prices';
  $('scope').textContent = rows.length + ' attempts · ' + (before.nCalls + after.nCalls) + ' model calls · ' +
    missing + ' missing charges · ' + (before.matched ? 'Matched openings' : 'Opening mismatch') + ' · ' + decision;
  attempts(rows);
}

function pause() {
  clearInterval(timer);
  timer = undefined;
  $('play').textContent = 'Play metrics';
}
function play() {
  if (timer) return pause();
  $('play').textContent = 'Pause';
  timer = setInterval(() => {
    const keys = Object.keys(labels);
    metric = keys[(keys.indexOf(metric) + 1) % keys.length];
    render(false);
  }, 3500);
}
$('play').onclick = play;
buttons.forEach(b => b.onclick = () => { pause(); metric = b.dataset.key; render(false); });
for (const k of ['agent', 'trial', 'workload', 'round', 'price']) $(k).onchange = () => { pause(); render(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
motion.addEventListener('change', () => { if (motion.matches) pause(); });
render();

function show(example) {
  pause();
  [...$('samples').children].forEach((b, i) => b.setAttribute('aria-pressed', examples[i] === example));
  $('request').lang = example.language;
  $('request').textContent = example.question;
  $('action').textContent = example.addition ? 'Original question + one field' :
    example.id ? 'Missed lookup' : 'Skipped as intended';
  $('addition').textContent = example.addition || 'Original question only';
  $('example').classList.remove('reveal');
  requestAnimationFrame(() => requestAnimationFrame(() => $('example').classList.add('reveal')));
}
for (const example of examples) {
  const button = document.createElement('button');
  button.type = 'button';
  button.lang = example.language;
  button.textContent = example.label;
  button.onclick = () => show(example);
  $('samples').append(button);
}
$('coverage').textContent = Object.entries({ en: 'English', es: 'Spanish', fr: 'French' }).map(([lang, name]) =>
  name + ' ' + original.selected.filter(id => id.startsWith(lang + '-')).length + '/4').join(' · ') +
  ' · 0/' + original.controls + ' negative controls triggered.';
show(examples[0]);
if (params.get('play') === '1' && !motion.matches) play();
