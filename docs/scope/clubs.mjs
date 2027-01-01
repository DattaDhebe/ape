import data from './clubs-data.mjs';
import { cacheAudit } from './paired-cache.mjs';
import { cacheView } from './cache-view.mjs';
import { missingCosts } from './missing-cost.mjs';
export { compare, summarize } from './paired-score.mjs';
export { data };

export const names = { baseline: 'Original', optimized: 'Lookup filter' };
const cache = cacheView(data, cacheAudit(data.rows, data.order), names.baseline, names.optimized);
const thresholds = missingCosts(data.rows);
const el = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const routes = new Map(data.routes.map(r => [r.id, r]));
const full = data.routes.find(r => !r.short).bytes;
const lookups = data.order.filter(id => id.startsWith('extraction-')).sort();
const size = id => routes.get(id).short ? 'One entry' : 'Full guide';
const title = id => ({ en: 'English', es: 'Spanish', fr: 'French' })[id.split('-')[1]] + ' ' + id.split('-')[2];
let current = lookups.find(id => routes.get(id).short) ?? lookups[0];

export const label = id => (lookups.includes(id) ? '#' + id.split('-')[2] + ' · ' : '') + size(id);
export function guide(row) {
  if (!row.calls.length && row.status !== 'unmetered') return 'No recorded dispatch.';
  return row.active ? 'One entry, ' + number(routes.get(row.id).bytes) + ' bytes.' :
    'Full guide, ' + number(full) + ' bytes.';
}

function inspect() {
  const agent = el('agent').value;
  const round = Number(el('round').value);
  const bytes = routes.get(current).bytes;
  const rows = data.rows.filter(r => r.id === current && r.agent === agent && (!round || round === r.round));
  const result = arm => {
    const group = rows.filter(r => r.arm === arm);
    return group.filter(r => r.passed).length + '/' + group.length;
  };
  for (const b of el('lookups').children) b.setAttribute('aria-pressed', b.dataset.task === current);
  el('lookup-label').textContent = title(current) + ' · ' + number(full) + ' → ' + number(bytes) + ' bytes';
  el('entry').style.width = bytes * 100 / full + '%';
  el('lookup-result').textContent = (agent === 'codex' ? 'Codex' : 'Claude Code') +
    (round ? ' · Round ' + round : ' · Both rounds') + ' · First passes ' +
    result('baseline') + ' → ' + result('optimized') + ' · ' + size(current);
}

function missing() {
  const price = el('price').value === '1';
  const round = Number(el('round').value);
  const r = el('agent').value === 'claude' && thresholds.find(t =>
    t.workload === el('workload').value && t.full === price && t.round === round);
  el('missing').hidden = !r;
  if (!r) return;
  el('gap-scope').textContent = ['Claude Code', r.workload === 'code' ? 'Repairs' : 'All tasks',
    round ? 'Round ' + round : 'Both rounds', price ? 'Full-price reads' : 'Discounted reads'].join(' · ');
  el('scenario').hidden = r.required === null;
  if (r.required === null) {
    el('gap-context').textContent = 'Both setups finished with zero correct repairs. No price can establish savings per success in this round.';
    return;
  }
  el('gap-context').textContent = 'The Spanish repair failed on call three in both setups. ' +
    'Missing usage · ' + r.beforeMissing + ' original and ' + r.afterMissing + ' filtered. ' +
    'First passes · ' + r.beforePass + ' → ' + r.afterPass + '.';
  const usd = n => '$' + n.toFixed(6);
  const assumed = el('gap-price').valueAsNumber / 1000;
  const target = (r.afterSpend + assumed * r.afterMissing) * r.beforePass / (0.7 * r.afterPass);
  const extra = Math.max(0, target - r.beforeSpend);
  el('gap-price').setAttribute('aria-valuetext', usd(assumed) + ' per missing filtered call');
  el('gap-value').textContent = usd(assumed);
  el('gap-delta').textContent = 'Required average per missing original call ≈ ' + usd(extra / r.beforeMissing);
  el('known').style.width = (r.beforeSpend / (r.beforeSpend + extra)) * 100 + '%';
  el('gap-recorded').textContent = 'Original estimate on known usage ' + usd(r.beforeSpend);
  el('gap-extra').textContent = 'Required extra ' + usd(extra);
}

export function refresh() {
  cache.refresh();
  inspect();
  missing();
}

export function mount(pause) {
  cache.mount(pause);
  el('gap-price').oninput = () => { pause(); missing(); };
  missing();
  if (location.hash === '#missing' && !el('missing').hidden) el('missing').scrollIntoView();
  for (const id of lookups) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.task = id;
    b.textContent = title(id);
    const info = document.createElement('span');
    info.textContent = size(id);
    b.append(info);
    b.onclick = () => { pause(); current = id; inspect(); };
    el('lookups').append(b);
  }
  inspect();
}
