import { samples, route } from './refresh-data.mjs';

const byId = name => document.getElementById('mix-' + name);
const names = { codex: 'Codex', claude: 'Claude Code' };
const verdicts = {
  below: 'Below target', target: 'Met 30%', stretch: 'Met 50%', inconclusive: 'Inconclusive',
};
const tasks = { 0: 'New ID', 1: 'Next ID', 2: 'Reworded', 3: 'New fields',
  code: 'Fix code', classification: 'Classify', writing: 'Write' };
const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
const count = n => n === null ? 'Unknown' : n.toLocaleString('en-US');
const difference = pct => pct === null ? 'Savings undefined' : Math.abs(pct) < 0.005 ? 'No change in cost per success' :
  Math.abs(pct).toFixed(2) + '% ' + (pct < 0 ? 'more' : 'less') + ' per success';
function make(tag, text, style) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (style) element.className = style;
  return element;
}

function timeline(scenario, round) {
  const changed = scenario === 'changed';
  const order = route[scenario][round];
  byId('label').textContent = 'Seven requests per language · Round ' + round;
  byId('toggle').textContent = changed ? 'Restore original file' : 'Edit file before next ID';
  byId('order').replaceChildren(...order.map(([task, direct], i) => {
    const edited = changed && task === '1';
    const item = make('li', undefined, edited ? 'mix-edit' : direct ? 'mix-direct' : '');
    item.style.setProperty('--step', i);
    item.append(make('small', edited ? 'File edit' : '0' + (i + 1)), make('b', tasks[task]),
      make('strong', direct ? 'Local' : 'Agent'));
    return item;
  }));
  byId('caption').textContent = changed ?
    'The second ID still matches the approved wording. The file version changed, so APE defers. One call saved in seven.' :
    'Both IDs match the approved wording and the file version still matches. Two calls saved in seven.';
}

function verdict({ agent, scenario, workload }) {
  const group = samples.filter(s => s.agent === agent && s.scenario === scenario);
  const decision = group.find(s => s.workload === workload && s.round === 'all').delta.decision;
  const label = verdicts[decision];
  const note = (text, tone = '') => make('p', text, 'mix-note' + tone);
  if (decision === 'inconclusive') return note(label + ' · Cost per success is undefined in at least one round.');
  if (decision !== 'below') return note(label + ' in both rounds at both prices.', ' mix-pass');
  const declines = group.filter(s => s.round !== 'all' && s.workload !== 'all' &&
    (workload === 'all' || workload === s.workload) && s.delta.accuracyPoints < 0);
  if (!declines.length) return note(label + ' · Savings fell short of 30% in at least one round or price setting.');
  const title = { code: 'code', writing: 'writing', extraction: 'lookup', classification: 'classification' };
  return note('Accuracy check failed · ' + declines.map(s => 'Round ' + s.round + ' ' + title[s.workload] + ' ' +
    s.baseline.successes + ' → ' + s.local.successes + ' of ' + s.local.attempts).join(' · '), ' mix-worse');
}

function chart(sample, price, max) {
  const { agent, baseline, local, delta, direct } = sample;
  const card = make('article'), title = make('h3'), icon = make('img');
  icon.alt = '';
  icon.src = '../reporter/icons/' + (agent === 'codex' ? 'codex' : 'claudecode') + '-color.svg';
  icon.width = icon.height = 26;
  title.append(icon, names[agent]);
  card.append(title, make('p', 'Estimated cost per correct answer'));
  for (const arm of [baseline, local]) {
    const cost = arm[price].perSuccess;
    const label = make('div', undefined, 'rq-caption');
    label.append(make('span', arm === baseline ? 'Agent alone' : 'APE + agent'), make('strong', money(cost)));
    card.append(label);
    const bar = make('div', undefined, 'rq-bar');
    if (cost !== null && max > 0) {
      const fill = make('span', undefined, arm === local ? 'rq-local' : '');
      fill.style.width = (cost * 100 / max) + '%';
      bar.append(fill);
    }
    card.append(bar);
  }
  const savings = delta[price + 'Pct'];
  const tone = savings === null ? ' mix-neutral' : savings < 0 ? ' mix-worse' : '';
  const accuracy = a => a.successes + '/' + a.attempts + ' (' + a.firstPct.toFixed(1) + '%)';
  card.append(make('strong', difference(savings), 'rq-change' + tone),
    make('p', 'First pass ' + accuracy(baseline) + ' → ' + accuracy(local)),
    make('p', 'Paired results · ' + delta.gained + ' gained, ' + delta.lost + ' lost'),
    make('p', 'Tokens ' + count(baseline.tokens) + ' → ' + count(local.tokens)),
    make('p', 'Total spend ' + money(baseline[price].cost) + ' → ' + money(local[price].cost)),
    make('p', 'Local answers ' + direct + ' of ' + local.attempts),
    verdict(sample));
  return card;
}

function display(updateOrder) {
  const scenario = byId('file').value, workload = byId('task').value, price = byId('price').value;
  const round = Number(byId('round').value) || 'all';
  if (updateOrder) timeline(scenario, round === 'all' ? 1 : round);
  const subset = samples.filter(s => s.scenario === scenario && s.workload === workload);
  const selected = Object.keys(names).map(agent => subset.find(s => s.agent === agent && s.round === round));
  const max = Math.max(...selected.flatMap(s => [s.baseline[price].perSuccess ?? 0, s.local[price].perSuccess ?? 0]));
  byId('results').replaceChildren(...selected.map(s => chart(s, price, max)));
}
byId('toggle').addEventListener('click', () => {
  const file = byId('file');
  file.value = file.value === 'stable' ? 'changed' : 'stable';
  display(true);
});
for (const key of ['file', 'task', 'round', 'price']) {
  byId(key).addEventListener('change', () => display(key === 'file' || key === 'round'));
}
display(true);
byId('lab').hidden = false;
