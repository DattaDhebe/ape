import wording from './return-code-data.mjs';
import structural from './plain-reply-data.mjs';

const studies = {
  wording: { data: wording, path: 'return-code', controls: 40 },
  structural: { data: structural, path: 'plain-reply', controls: 64 },
};
const decisions = {
  below: 'Below target', inconclusive: 'Inconclusive', target: 'Met the 30% target', stretch: 'Met the 50% target',
};
const views = { original: 'Original', replicate: 'Repeat', raw: 'Installed', candidate: 'Delivered' };
const byId = id => document.getElementById(id);
const count = n => n === null ? 'Unknown' : n.toLocaleString('en-US');
const price = n => n === null ? 'Undefined' : '$' + n.toFixed(6);
const number = (n, singular, plural = singular + 's') => n + ' ' + (n === 1 ? singular : plural);

function node(name, text, style) {
  const el = document.createElement(name);
  if (text !== undefined) el.textContent = text;
  if (style) el.className = style;
  return el;
}

function breakdown(card, title, sample, order) {
  const { total, passes, syntax, wrong } = sample;
  const row = node('div', undefined, 'label');
  row.append(node('h4', title), node('strong', passes + '/' + total + ' passed'));
  const track = node('div', undefined, 'segments');
  track.setAttribute('aria-hidden', 'true');
  track.style.setProperty('--order', order);
  for (const key of ['passes', 'syntax', 'wrong']) {
    const part = node('span', undefined, key);
    part.style.width = (100 * sample[key] / total) + '%';
    track.append(part);
  }
  card.append(row, track, node('div', syntax + ' working but wrapped · ' + number(wrong, 'other failure'), 'counts'));
}

function chart(agent, client, scope, rate) {
  const s = client.samples[scope];
  const card = node('article'), heading = node('h3'), icon = node('img');
  icon.width = icon.height = 26;
  icon.alt = '';
  icon.src = '../reporter/icons/' + (agent === 'codex' ? 'codex' : 'claudecode') + '-color.svg';
  heading.append(icon, agent === 'codex' ? 'Codex' : 'Claude Code');
  card.append(heading);
  let order = 0;
  for (const [key, title] of Object.entries(views)) breakdown(card, title, s[key], order++);
  const a = s.original, b = s.candidate;
  const before = a[rate].perSuccess, after = b[rate].perSuccess;
  const diff = before > 0 && after !== null ? 100 * (1 - after / before) : null;
  const total = node('div', undefined, 'total');
  const effect = diff === null ? 'Savings undefined' : Math.abs(diff) < 0.005 ? 'No cost change' :
    Math.abs(diff).toFixed(2) + '% ' + (diff < 0 ? 'more' : 'less') + ' per success';
  total.append(node('strong', effect, diff < 0 ? 'increase' : ''),
    node('p', 'Original → Delivered · ' + price(before) + ' → ' + price(after)),
    node('p', 'Tokens ' + count(a.tokens) + ' → ' + count(b.tokens)),
    node('p', 'Estimated spend ' + price(a[rate].cost) + ' → ' + price(b[rate].cost)),
    node('p', 'Unchanged repeat · ' + s.repeatGains + ' gained, ' + s.repeatLosses + ' lost'),
    node('p', 'After setup and delivery · ' + s.wins + ' gained, ' + s.losses + ' lost'),
    node('p', 'Format check alone · ' + s.changed + ' unwrapped, ' + s.failed + ' still failed'),
    node('p', 'Full study · ' + decisions[client.decision] + '. ' +
      (client.supported ? 'Passed the accuracy checks.' : 'Did not clear every activation check.'), 'decision'));
  card.append(total);
  return card;
}

function update() {
  const { data, path, controls } = studies[byId('cohort').value];
  const scope = byId('scope').value, rate = byId('price').value;
  const [hits, tasks] = data.coverage[scope] ?? data.coverage.all;
  byId('recognition').textContent = hits + ' of ' + tasks + ' distinct requests recognized';
  byId('checks').textContent = 'Full study · ' + (controls - data.unsafe) + '/' + controls + ' negative controls left alone';
  byId('comparison').replaceChildren(...['codex', 'claude'].map(agent => chart(agent, data.clients[agent], scope, rate)));
  const base = 'https://github.com/DattaDhebe/ape/blob/main/eval/agent/' + path + '/';
  byId('study').href = base + 'README.md';
  byId('results').href = base + 'results.md';
  byId('csv').href = base + 'attempts.csv';
}

for (const id of ['cohort', 'scope', 'price']) byId(id).addEventListener('change', update);
update();
byId('notice').hidden = true;
byId('lab').hidden = false;
