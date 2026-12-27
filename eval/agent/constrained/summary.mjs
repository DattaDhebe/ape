import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { published, perSuccess, saving } from './report.mjs';
import { agents, tasks, languages } from './run.mjs';

export const names = { codex: 'Codex', claude: 'Claude Code', classification: 'Build triage', extraction: 'Dispatch ID',
  en: 'English', ar: 'Arabic', fr: 'French', 'zh-Hans': 'Simplified Chinese', sw: 'Kiswahili', 'pt-BR': 'Brazilian Portuguese' };
const change = n => n === null ? '—' : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n * 100).toFixed(1) + '%';
const price = n => n === null ? '—' : '$' + n.toFixed(6);
const count = n => n.toLocaleString('en-US');

export function mix(rows) {
  const overall = [];
  const total = (list, key) => list.reduce((n, r) => n + r[key], 0);
  for (const agent of agents) for (const task of ['all', ...tasks]) {
    const groups = rows.filter(r => r.agent === agent && (task === 'all' || r.task === task) && !r.repeat);
    assert.equal(groups.length, task === 'all' ? 12 : 6);
    const row = { agent, task, lost: total(groups, 'lost'), gained: total(groups, 'gained') };
    for (const key of ['baseline', 'optimized']) {
      const list = groups.map(r => r[key]);
      row[key] = Object.fromEntries(Object.keys(list[0]).map(k => [k, total(list, k)]));
    }
    assert.equal(row.optimized.passes - row.baseline.passes, row.gained - row.lost);
    overall.push(row);
  }
  return overall;
}

export function summary(rows) {
  const lines = [
    '| Client | Task | Passes | Lost / gained | All tokens | Output tokens | Estimated spend | Cost per success | Savings |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|',
  ];
  const pair = (r, f) => [r.baseline, r.optimized].map(f).join(' → ');
  const pass = arm => arm.passes + '/' + arm.attempts;
  for (const r of mix(rows)) {
    lines.push('| ' + [names[r.agent], names[r.task] ?? 'Both', pair(r, pass), r.lost + ' / ' + r.gained,
      pair(r, a => count(a.tokens)), pair(r, a => count(a.output)), pair(r, a => price(a.discounted)),
      pair(r, a => price(perSuccess(a, 'discounted'))), change(saving(r, 'discounted'))].join(' | ') + ' |');
  }
  lines.push('', '### What changed in each language', '',
    'The last column applies the decision rule across both prices, both rounds and the pooled result. A positive savings number means a lower estimated cost per success. A dash means at least one setup had no successes.', '');
  for (const agent of agents) {
    lines.push('#### ' + names[agent], '',
      '| Task | Language | First round | Second round | Lost / gained | Tokens | Discounted savings | Full savings | Target |',
      '|---|---|---:|---:|---:|---:|---:|---:|---|');
    for (const task of tasks) for (const language of languages) {
      const view = repeat => rows.find(r => r.agent === agent && r.language === language && r.task === task && r.repeat === repeat);
      const r = view(0);
      lines.push('| ' + [names[task], names[language], pair(view(1), pass), pair(view(2), pass),
        r.lost + ' / ' + r.gained, pair(r, a => count(a.tokens)), change(saving(r, 'discounted')),
        change(saving(r, 'full')), r.stretch ? '50%' : r.target ? '30%' : 'Unproven'].join(' | ') + ' |');
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(summary(await published()));
}
