import data from './study.mjs';
import sample from './sample.mjs';
import { observe, train } from './semantic.mjs';
import corpus from './training.mjs';
import { answerState } from './answer.mjs';
import { labels, arms, breakdown, decision, cost, reasons } from './metrics.mjs';

const $ = id => document.getElementById(id);
const node = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const names = ['Original', 'Guide only', 'Guide and latest state'];
const logos = { codex:'codex-color', claude:'claudecode-color', qwen:'qwen-color', pi:'pi', opencode:'opencode-logo-light' };
const press = (id, value) => $(id).setAttribute('aria-pressed', String(value));
const { suites, rounds, instruction } = sample;
const rows = rounds.map(run => suites.map((name, i) => (run.includes(i) ? 'FAIL ' : 'PASS ') + name));
const checkpoints = [];
let memory = { runs: 0, latest: [], question: instruction };
const columns = rounds.map((run, index) => {
  memory = observe(memory, rows[index]);
  checkpoints.push(memory);
  const col = node('div', undefined, 'run');
  suites.forEach((_, i) => col.append(node('i', undefined, run.includes(i) ? 'fail' : '')));
  $('matrix').append(col);
  return col;
});
const phrases = data.profiles.claude.instructions;
const classify = train(corpus);
const example = instruction + '\n\n' + rows.flat().join('\n');
phrases.forEach((q, i) => {
  const name = ['English', 'Español', 'Français', '日本語'][i % 4];
  $('phrase').append(new Option(name + ' · ' + (i < 4 ? '1' : '2'), i));
});
function preview() {
  const text = $('example').value;
  const local = answerState(text, { data, classify });
  const result = local?.state;
  $('local-result').hidden = !result;
  $('local-paths').value = local?.answer ?? '';
  const marks = [];
  if (result) {
    const size = result.latest.length;
    for (const [name, value] of [['Test rows', size * result.runs], ['Latest run', size], ['Failing', result.failures]]) {
      const step = node('div');
      step.append(node('span', name), node('strong', value));
      marks.push(step);
    }
  }
  $('reduction').replaceChildren(...marks);
  $('result').value = result ? result.request + (text.endsWith('\n') ? '\n' : '') : text;
  $('preview').textContent = !text ? 'Paste a request and its test log.' : result ?
    'Preview · ' + result.runs + ' runs → 1 · ' + result.latest.length + ' suites. No model call.' :
    'Full input retained. Check the wording, paths and run order.';
}
$('example').oninput = preview;
$('phrase').onchange = () => {
  const start = $('example').value.indexOf('\n\n');
  if (start < 0) {
    $('preview').textContent = 'Add a blank line between your question and the log first.';
    return;
  }
  $('example').value = phrases[Number($('phrase').value)] + $('example').value.slice(start);
  preview();
};
$('restore').onclick = () => { $('example').value = example; $('phrase').value = '0'; preview(); };
$('select').onclick = () => { $('example').focus(); $('example').select(); };
$('select-result').onclick = () => { $('result').focus(); $('result').select(); };
$('select-paths').onclick = () => { $('local-paths').focus(); $('local-paths').select(); };
$('try-link').onclick = () => { $('try').open = true; };
$('restore').click();
if (location.hash === '#try') $('try').open = true;
let history = false;
const meter = node('b');
$('kept').append(meter);

function update() {
  const index = Number($('seek').value) - 1;
  const count = index + 1;
  const state = checkpoints[index];
  press('past', history);
  press('latest', !history);
  columns.forEach((col, i) => {
    col.classList.toggle('current', i === index);
    col.classList.toggle('future', i > index);
  });
  const n = count * suites.length;
  const previous = new Set(rounds.slice(0, count).flat());
  const failed = history ? suites.filter((_, i) => previous.has(i)) :
    state.latest.filter(row => row.startsWith('FAIL ')).map(row => row.slice(5));
  $('position').textContent = count + ' of ' + rounds.length;
  $('matrix').setAttribute('aria-label', 'Run ' + count + ' has ' + state.failures +
    ' failures among ' + suites.length + ' tests. ' + previous.size + ' have failed at least once so far.');
  $('before').textContent = n;
  $('after').textContent = history ? n : suites.length;
  meter.style.width = (history ? 100 : 100 / count) + '%';
  $('effect').textContent = history ? 'Older failures matter for this question. Keep all the results.' :
    'The latest complete run replaces ' + (n - suites.length) + ' earlier results.';
  $('answer').textContent = failed.length + (history ? ' failed at least once' : ' failing in run ' + count);
  $('paths').replaceChildren(...failed.map(p => node('li', p)));
}

let timer;
function stop() {
  clearInterval(timer);
  timer = null;
  press('play', false);
  $('play').textContent = '▶ Play runs';
}
$('play').onclick = () => {
  if (timer) return stop();
  if (Number($('seek').value) === rounds.length) $('seek').value = 1;
  update();
  press('play', true);
  $('play').textContent = 'Ⅱ Pause';
  timer = setInterval(() => {
    $('seek').stepUp();
    update();
    if (Number($('seek').value) === rounds.length) stop();
  }, 850);
};
$('seek').oninput = () => { stop(); update(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
motion.addEventListener('change', () => { if (motion.matches) stop(); });
for (const id of ['past', 'latest']) $(id).onclick = () => {
  history = id === 'past';
  update();
  gate();
};

function gate() {
  const agent = $('agent').value;
  const scope = $('scope').value;
  const model = $('model').value === 'qwen';
  const known = Object.hasOwn(labels, agent);
  const local = known && Object.hasOwn(data.profiles, agent);
  const valid = !history && scope === 'matched';
  const verdict = decision(data, agent);
  const applies = model && known && valid;
  const options = [
    ['Local launcher', local, data.agents[agent] || 'Unsupported client'],
    ['Model identity', model, model ? 'Pinned Qwen3 build' : 'No matching measurement'],
    ['Request', valid, history ? 'Needs earlier results' : scope === 'full' ? 'Opted out' : valid ? 'Latest test paths' : 'Outside reviewed wording'],
    ['Evidence', applies && verdict.eligible, applies ? 'Two rounds · two prices' : 'Outside this study'],
  ];
  $('gate').replaceChildren(...options.map(([title, yes, detail], i) => {
    const li = node('li', undefined, yes ? 'yes' : '');
    li.append(node('b', '0' + (i + 1) + (yes ? '  ✓' : '  —')), node('strong', title), node('span', detail));
    return li;
  }));
  const ok = local && applies && verdict.eligible;
  const why = !known ? 'No matching client.' : !model ? 'The active model has no matching measurements.' :
    !valid ? options[2][2] + '.' : !local ? reasons.adapter : reasons[verdict.reason];
  $('verdict').replaceChildren(node('strong', ok ? 'Send the latest run' : 'Keep the full request'), node('span', why));
}
for (const id of ['agent', 'model', 'scope']) $(id).onchange = gate;

function drawChart() {
  const metric = $('metric').value, round = Number($('round').value);
  const language = $('language').value, price = $('price').value;
  $('price-field').hidden = metric !== 'price';
  const value = a => metric === 'price' ? cost(a, price) : metric === 'tokens' ? a.tokens : a.first;
  const format = a => {
    if (metric === 'price') return !a.success ? 'No passes' : a.missing ? 'Unknown' : '$' + cost(a, price).toFixed(6);
    if (metric === 'tokens') return (a.missing ? '≥ ' : '') + a.tokens.toLocaleString('en-US');
    return a.first + ' / ' + a.attempts;
  };
  const clients = Object.keys(labels).map(agent => ({ agent, stats: breakdown(data.rows, agent, round, language) }));
  const peak = metric === 'passes' ? clients[0].stats.original.attempts :
    Math.max(0, ...clients.flatMap(({stats}) => arms.map(arm => value(stats[arm])))) || 1;
  const items = clients.map(({agent, stats}) => {
    const box = node('article', undefined, 'client'), heading = node('div', undefined, 'name');
    const title = node('h3'), logo = node('img');
    logo.src = '../reporter/icons/' + logos[agent] + '.svg';
    logo.alt = '';
    title.append(logo, document.createTextNode(labels[agent]));
    const diff = stats.vsOriginal;
    heading.append(title, node('small', stats.matched ? diff.gained + ' gained · ' + diff.lost + ' lost' : 'Inconclusive'));
    const bars = node('div', undefined, 'bars');
    arms.forEach((key, i) => {
      const bar = node('div', undefined, 'bar ' + key);
      const track = node('div', undefined, 'track'), fill = node('b');
      const amount = format(stats[key]);
      fill.style.width = 100 * (value(stats[key]) ?? 0) / peak + '%';
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', names[i] + ', ' + amount);
      track.append(fill);
      bar.append(track, node('strong', amount));
      bars.append(bar);
    });
    box.append(heading, bars);
    return box;
  });
  $('chart').replaceChildren(...items);
}
for (const id of ['metric', 'round', 'language', 'price']) $(id).onchange = drawChart;

const sum = key => data.intent.results.reduce((s, r) => s + r[key], 0);
for (const [key, title, tone] of [['current','current questions recognized', 'good'],
    ['history','history questions misclassified', 'bad']]) {
  const n = sum(key);
  const dots = node('div', undefined, 'dots ' + tone);
  dots.setAttribute('aria-hidden', 'true');
  for (let i=0; i<16; i++) dots.append(node('i', undefined, i<n ? 'hit' : ''));
  $('intent').append(node('strong', n + '/16 ' + title), dots);
}
$('safety').textContent = 'The exact wording check let through ' + sum('gatedHistory') +
  ' history questions and ' + sum('gatedCurrent') + ' current questions in this unseen set. Both kinds kept their full input.';
update();
gate();
drawChart();
if (!motion.matches && new URLSearchParams(location.search).get('play') === '1' && !location.hash) $('play').click();
