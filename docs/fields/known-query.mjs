import { proposal, bindRequest } from './repeat.mjs';
import data from './known-query-data.mjs';

const id = key => document.getElementById('rq-' + key);
const node = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
};
const input = id('text');
let match, source;
function preview() {
  const answer = match(input.value, source);
  id('response').dataset.local = String(answer !== null);
  id('route').textContent = answer === null ? 'Defer to the agent' : 'Local answer · 0 model calls';
  id('result').textContent = answer ?? 'The approved wording or record did not match. Nothing was sent.';
}
function reset() {
  const example = data.samples.find(s => s.language === id('project').value);
  source = JSON.stringify(example.data);
  const rule = proposal(example.file, source, example.example);
  match = bindRequest(example.example, rule);
  id('approved').lang = input.lang = example.language;
  id('approved').textContent = example.example;
  id('file').textContent = 'View the six records in ' + example.file;
  id('data').textContent = example.data.map(row => JSON.stringify(row)).join('\n');
  input.value = example.requests[Number(id('mode').value)];
  preview();
}

const money = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
const change = n => n === null ? 'Savings undefined' : n === 0 ? 'No change' :
  (Math.abs(n) * 100).toFixed(2) + '% ' + (n < 0 ? 'more' : 'less') + ' per correct answer';
const count = n => n.toLocaleString('en-US');

function chart(agent) {
  const study = data.summary[agent];
  const full = id('price').value === 'full';
  const key = id('group').value;
  const v = key === 'first' ? study.rounds[0] : key === 'second' ? study.rounds[1] : study[key];
  const { baseline, local } = v;
  const unit = full ? 'fullCostPerSuccess' : 'costPerSuccess';
  const spend = full ? 'fullCost' : 'cost';
  const max = Math.max(baseline[spend] ?? 0, local[spend] ?? 0);
  const card = node('article'), title = node('h4');
  const icon = node('img');
  icon.alt = '';
  icon.src = '../reporter/icons/' + (agent === 'codex' ? 'codex' : 'claudecode') + '-color.svg';
  icon.width = icon.height = 26;
  title.append(icon, agent === 'codex' ? 'Codex' : 'Claude Code');
  card.append(title, node('strong', 'Estimated total spend'));
  for (const arm of [baseline, local]) {
    const line = node('div', undefined, 'rq-caption');
    line.append(node('span', arm === baseline ? 'Agent alone' : 'APE + agent'), node('strong', money(arm[spend])));
    card.append(line);
    if (arm[spend] === null) continue;
    const track = node('div', undefined, 'rq-bar');
    const fill = node('span', undefined, arm === local ? 'rq-local' : '');
    fill.style.width = (max ? 100 * arm[spend] / max : 0) + '%';
    track.append(fill);
    card.append(track);
  }
  const tokens = a => (a.statuses.unmetered ? '≥' : '') + count(a.tokens);
  card.append(node('strong', change(full ? v.fullSavings : v.savings), 'rq-change'),
    node('p', 'Cost per correct answer ' + money(baseline[unit]) + ' → ' + money(local[unit])),
    node('p', 'Correct ' + baseline.successes + ' → ' + local.successes + ' of ' + baseline.attempts +
      ' · ' + local.direct + ' answered locally'),
    node('p', 'Model calls ' + baseline.calls + ' → ' + local.calls +
      ' · Tokens ' + tokens(baseline) + ' → ' + tokens(local)),
    node('p', 'Paired results · ' + v.wins + ' gained, ' + v.losses + ' lost'),
    node('p', 'Overall verdict across both rounds and prices · ' + study.decision.label));
  return card;
}
function figures() {
  id('figures').replaceChildren(chart('codex'), chart('claude'));
}
id('project').addEventListener('change', reset);
id('mode').addEventListener('change', reset);
id('reset').addEventListener('click', reset);
input.addEventListener('input', preview);
id('group').addEventListener('change', figures);
id('price').addEventListener('change', figures);
reset();
figures();
id('lab').hidden = false;
