import data from './data.mjs';
import { summarize, compare } from './score.mjs';
import { packCatalog, unpackCatalog } from './pack.mjs';

const $ = id => document.getElementById(id);
const all = summarize(data.rows), changes = compare(data.rows);
const titles = { unit: 'Estimated cost per success', passed: 'First-attempt accuracy',
  tokens: 'Total tokens', spend: 'Estimated spend' };
const workloads = { code: 'Repair', writing: 'Writing', classification: 'Classification', extraction: 'Extraction' };
const decisions = { miss: 'Missed target', inconclusive: 'Inconclusive', target: 'Reached 30%', stretch: 'Reached 50%' };
const pct = n => (Math.abs(n) * 100).toFixed(2) + '%';
const integer = n => n.toLocaleString('en-US');
const buttons = [...document.querySelectorAll('[data-key]')];
const bars = [...$('chartRows').children];
const settings = ['agent', 'workload', 'round', 'price'];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let metric = 'unit', timer;
const setups = { original: 'Original', installed: 'APE guide', packed: 'APE + packed' };

function inspectTrial(row, trigger) {
  pause();
  const trace = $('trace');
  const full = $('price').value === '1';
  for (const button of $('cases').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', button === trigger);
  }
  trace.hidden = false;
  $('traceTitle').textContent = trigger.getAttribute('aria-label');
  const repair = row.workload !== 'code' ? '' : !row.edited ? ' No file change.' :
    ' First save ' + (row.firstWorking ? 'passed' : 'failed') + '. Final file ' +
    (row.working ? 'passed' : 'failed') + '. ' +
    (row.verified ? 'The agent received a passing check.' : 'No passing check reached the agent after the final edit.');
  $('result').textContent = 'Session ' + row.status + '.' + repair +
    (row.missing ? ' The last charge is unknown.' : '');
  $('turns').replaceChildren();
  row.calls.forEach((call, i) => {
    const li = document.createElement('li');
    const step = document.createElement('b');
    step.textContent = (i + 1) + ' · ' + call.action;
    const price = document.createElement('strong');
    price.textContent = '$' + (call.extraCost + (call.input + (full ? 1 : 0.1) * call.cacheRead +
      1.25 * call.cacheWrite + 4 * call.output) / 1e6).toFixed(7);
    li.append(step, [integer(call.input) + ' fresh', integer(call.cacheRead) + ' cached',
      integer(call.cacheWrite) + ' written', integer(call.output) + ' output'].join(' · '), price);
    $('turns').append(li);
  });
  trace.scrollIntoView({ block: 'nearest' });
}

function render() {
  const agent = $('agent').value, workload = $('workload').value, round = Number($('round').value);
  const selected = r => r.agent === agent && (workload === 'all' || r.workload === workload) && (!round || r.round === round);
  const slice = r => r.agent === agent && r.workload === workload && r.round === round;
  const group = data.rows.filter(selected);
  const totals = all.filter(slice);
  const [project, guide] = changes.filter(slice);
  const values = totals.map(row => {
    if (metric === 'passed') return row.passed / row.attempts;
    if ($('price').value === '1' && metric !== 'tokens') return metric === 'unit' ? row.fullUnit : row.fullSpend;
    return row[metric];
  });
  const top = metric === 'passed' ? 1 : Math.max(...values, Number.EPSILON);
  $('chart').textContent = titles[metric];
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.key === metric));
  bars.forEach((bar, i) => {
    const n = values[i], entry = totals[i], track = bar.querySelector('.track');
    track.style.visibility = n === null ? 'hidden' : 'visible';
    track.firstElementChild.style.width = (n ?? 0) / top * 100 + '%';
    bar.lastElementChild.textContent = n === null ? (entry.tokens === null ? 'Unknown' : 'Undefined') :
      metric === 'tokens' ? integer(n) : metric === 'passed' ?
        entry.passed + '/' + entry.attempts + ' · ' + (100 * n).toFixed(1) + '%' : '$' + n.toFixed(7);
  });
  function delta(d) {
    const n = $('price').value === '1' ? d.fullSaved : d.saved;
    return n == null ? 'undefined' : n === 0 ? 'unchanged' : pct(n) + (n > 0 ? ' lower' : ' higher');
  }
  $('delta').textContent = 'Packed cost per success vs. original · ' + delta(project);
  $('details').textContent = 'Against the guide alone, the change is ' + delta(guide) +
    '. Compared with the original, ' + project.gained + ' gained and ' + project.lost + ' lost passes.';
  const missing = group.filter(r => r.missing).length;
  const calls = group.reduce((n, r) => n + r.calls.length, missing);
  $('scope').textContent = group.length + ' attempts · ' + calls + ' model calls · ' + missing +
    ' missing charges · ' + (totals.every(t => t.matched) ? 'Matched openings' : 'Opening mismatch') +
    ' · ' + decisions[project.decision] + ' across both prices vs. original.';
  $('trace').hidden = true;
  $('cases').replaceChildren();
  for (const b of group.filter(r => r.arm === 'original')) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = workloads[b.workload] + ' · ' + b.language.toUpperCase() + ' · R' + b.round;
    tr.append(th);
    for (const arm of ['original', 'installed', 'packed']) {
      const row = group.find(r => r.arm === arm && r.language === b.language &&
        r.workload === b.workload && r.round === b.round);
      const td = document.createElement('td');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = row.passed ? 'Pass' : row.status === 'complete' ? 'Fail' : row.status;
      button.setAttribute('aria-label', th.textContent + ' · ' + setups[arm] + ' · ' + button.textContent);
      button.setAttribute('aria-controls', 'trace');
      button.setAttribute('aria-pressed', 'false');
      button.onclick = () => inspectTrial(row, button);
      td.append(button);
      td.dataset.pass = row.passed;
      tr.append(td);
    }
    $('cases').append(tr);
  }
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
    const keys = Object.keys(titles);
    metric = keys[(keys.indexOf(metric) + 1) % keys.length];
    render();
  }, 3500);
}
$('play').onclick = play;
buttons.forEach(b => b.onclick = () => { pause(); metric = b.dataset.key; render(); });
settings.forEach(k => $(k).onchange = () => { pause(); render(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
motion.addEventListener('change', () => { if (motion.matches) pause(); });
render();
if (new URLSearchParams(location.search).get('play') === '1' && !motion.matches) play();

// Nothing from the editable area enters the measured panel, storage or a URL.
let raw, packed, showPacked;
function show() {
  $('toggle').setAttribute('aria-pressed', showPacked);
  $('toggle').textContent = showPacked ? 'Show original' : 'Show packed rows';
  const encoder = new TextEncoder();
  const before = encoder.encode(raw).length, after = encoder.encode(packed).length;
  const table = JSON.parse(packed);
  $('record').textContent = showPacked ? [
    '{"columns":' + JSON.stringify(table.columns) + ',"rows":[',
    JSON.stringify(table.rows[0]), ']}',
  ].join('\n') : JSON.stringify(JSON.parse(raw)[0], null, 2);
  $('bytes').style.width = (showPacked ? 100 * after / before : 100) + '%';
  $('size').textContent = integer(table.rows.length) + ' records · ' + integer(before) + ' → ' +
    integer(after) + ' bytes · ' + pct(1 - after / before) + ' smaller';
}
function inspect(example) {
  const input = $('source').value.replace(/\n$/, '');
  const result = packCatalog(input);
  if (!result || unpackCatalog(result) !== input) {
    $('note').textContent = 'Kept the last verified example. Check the layout, keys and values. Packing requires an exact round trip and at least 20% fewer bytes.';
    return;
  }
  raw = input;
  packed = result;
  showPacked = !example;
  $('note').textContent = 'Every record restored exactly. Byte reductions alone cannot predict model costs.';
  show();
}
function restore() {
  $('source').value = JSON.stringify(data.catalog, null, 2);
  inspect(true);
}
$('toggle').onclick = () => { showPacked = !showPacked; show(); };
$('restore').onclick = restore;
$('inspect').onclick = () => inspect(false);
$('source').oninput = () => { $('note').textContent = 'Preview unchanged until you check the records.'; };
restore();
