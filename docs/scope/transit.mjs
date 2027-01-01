import data from './transit-data.mjs';
import { cacheAudit } from './transit-cache.mjs';

export { data };
export const names = { baseline: 'Original', scoped: 'Rule only', optimized: 'Selection' };
const clients = { codex: 'Codex', claude: 'Claude Code' };
const types = { code: 'Repair', extraction: 'Lookup', classification: 'Label', writing: 'Write' };
const groups = { short: 'Shortened', after: 'Full after short', stable: 'Full after full', cold: 'Cold start' };
const routes = new Map(data.routes.map(r => [r.id, r]));
const audit = cacheAudit(data.rows, data.routes.filter(r => r.short).map(r => r.id));
const el = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const create = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
let active = 'after';
export const label = id => routes.get(id).short ? 'One entry' : 'Full guide';
export function guide(row) {
  if (!row.calls.length && row.status !== 'unmetered') return 'No recorded dispatch.';
  if (row.arm === 'baseline') return 'Original guide.';
  if (row.arm === 'scoped') return 'Full guide with coding rule.';
  return label(row.id) + ' with coding rule, ' + number(routes.get(row.id).bytes) + ' bytes.';
}

function sequence(agent, round) {
  const block = data.rows.filter(r => r.agent === agent && r.round === round && r.arm === 'optimized');
  const line = create('ol', '');
  line.setAttribute('aria-label', 'Round ' + round + ' scheduled sequence');
  for (const [i, r] of block.entries()) {
    const group = !i ? 'cold' : routes.get(r.id).short ? 'short' :
      routes.get(block[i - 1].id).short ? 'after' : 'stable';
    const item = create('li', '');
    const text = types[r.workload] + ' ' + r.language.toUpperCase();
    item.append(create('b', text), create('span', group === 'short' ? 'Short' : group === 'cold' ? 'Cold' : 'Full'));
    item.dataset.group = group;
    item.classList.toggle('selected', active === group);
    item.setAttribute('aria-label', (i + 1) + '. ' + text + ', ' + groups[group]);
    line.append(item);
  }
  el('sequence').append(create('p', 'Round ' + round), line);
}

function bar(name, fresh, read, max) {
  const row = create('div', '');
  const header = create('p', '');
  header.append(create('strong', name), create('span', number(fresh) + ' fresh · ' + number(read) + ' cached'));
  const track = create('div', '');
  track.className = 'token-track';
  track.setAttribute('aria-hidden', 'true');
  for (const value of [fresh, read]) {
    const segment = create('span', '');
    segment.style.width = (value * 100 / max) + '%';
    track.append(segment);
  }
  row.append(header, track);
  el('cache-bars').append(row);
}

export function refresh() {
  const agent = el('agent').value;
  const round = Number(el('round').value);
  for (const b of el('group').children) b.setAttribute('aria-pressed', b.dataset.group === active);
  el('cache-state').textContent = clients[agent] + ' · All workloads';
  el('sequence').replaceChildren();
  for (const n of round ? [round] : [1, 2]) sequence(agent, n);
  const r = audit.find(row => row.agent === agent && row.round === round && row.group === active);
  el('cache-heading').textContent = groups[active] + ' · ' + r.attempts + ' matched pairs' +
    (r.excluded ? ' · ' + r.excluded + ' excluded' : '');
  el('cache-bars').replaceChildren();
  if (!r.attempts) {
    el('cache-note').textContent = 'No comparable first calls in this group.';
    return;
  }
  const delta = r.selectedFresh - r.ruleFresh;
  el('cache-note').textContent = !delta ? 'The setups used the same number of fresh input tokens.' :
    'Selection used ' + number(Math.abs(delta)) + (delta > 0 ? ' more' : ' fewer') + ' fresh input tokens in total.';
  const max = Math.max(1, r.ruleFresh + r.ruleRead, r.selectedFresh + r.selectedRead);
  bar('Rule only', r.ruleFresh, r.ruleRead, max);
  bar('Selection', r.selectedFresh, r.selectedRead, max);
}

export function mount(pause) {
  for (const b of el('group').children) b.onclick = () => {
    pause();
    active = b.dataset.group;
    refresh();
  };
  refresh();
}
