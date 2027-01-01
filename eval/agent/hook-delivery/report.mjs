import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { screen } from '../row-hook/run.mjs';
import { compare, summarize } from '../../../docs/row-hook/score.mjs';
import { interruptions, metered, pairedRestarts } from '../../../docs/row-hook/coverage.mjs';
import { verify, view } from './review.mjs';
import { protocol } from './run.mjs';

const source = name => new URL(name, import.meta.url);
const clients = { codex: 'Codex', claude: 'Claude Code' };
const names = { baseline: 'Baseline', optimized: 'Installed', adapter: 'Adapter' };
const groups = ['all', 'extraction', 'code', 'classification', 'writing'];
const languages = { en: 'English', es: 'Spanish', fr: 'French' };
const decisions = { target: 'Target', stretch: 'Stretch', inconclusive: 'Inconclusive', miss: 'Miss' };
const counters = ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost'];
const count = n => n === null ? 'Unknown' : n.toLocaleString('en-US');
const usd = n => n === null ? 'Unknown' : '$' + n.toFixed(7);
const unit = (r, full = false) => r.passed ? usd(full ? r.fullUnit : r.unit) : 'Undefined';
const change = n => n === null ? '—' : (100 * Math.abs(n)).toFixed(2) + '%' +
  (n > 0 ? ' lower' : n < 0 ? ' higher' : '');
const pass = r => r.passed + '/' + r.attempts;
const line = cells => '| ' + cells.join(' | ') + ' |';
const label = (agent, arm) => clients[agent] + ' · ' + names[arm];

// Compare the adapter with the same Codex baseline. Never add the repeated
// baseline or the second view of Claude Code to the measured totals.
function comparison(rows, agent, arm) {
  const data = view(rows, arm === 'adapter');
  const pair = data.filter(r => r.agent === agent);
  const totals = summarize(data).filter(r => r.agent === agent);
  const changes = compare(data).filter(r => r.agent === agent);
  const gaps = interruptions(pair);
  const lost = pair.filter(r => r.arm === 'optimized' && !r.passed && pair.some(b =>
    b.arm === 'baseline' && b.id === r.id && b.round === r.round && b.passed));
  const lines = ['## ' + label(agent, arm), ''];
  if (arm === 'adapter') lines.push('This diagnostic moves the field into a separate user message before the question. It reuses the 36 Codex baseline attempts above. The installer alone leaves the field after the question.', '');
  if (lost.length) lines.push('Lost first passes in ' + lost.map(t => 'R' + t.round + ' ' + t.id).join(', ') + '.', '');
  if (!pairedRestarts(gaps)) lines.push('**Restart positions differed.** Affected rounds and their combined comparisons are descriptive only.', '');
  lines.push('| Workload | Round | Correct | Lost / gained | Cost per success | Change | Full price per success | Full price change | Decision |',
    '|---|---|---:|---:|---:|---:|---:|---:|---|');
  for (const workload of [...groups, ...Object.keys(languages).map(l => 'extraction-' + l)]) {
    const lang = languages[workload.split('-')[1]];
    for (const round of lang ? [0] : [0, 1, 2]) {
      const slice = r => r.workload === workload && r.round === round;
      const delta = changes.find(slice);
      const both = f => totals.filter(slice).map(f).join(' → ');
      const matched = pairedRestarts(gaps.filter(g => !round || g.round === round));
      lines.push(line([lang || workload, round || 'Both', both(pass), delta.lost + ' / ' + delta.gained,
        both(r => unit(r)), change(delta.saved), both(r => unit(r, true)), change(delta.fullSaved),
        !matched ? 'Inconclusive' : lang ? 'Descriptive' : decisions[delta.decision]]));
    }
  }
  return lines;
}

function markdown({ rows, selected, controls }, plan) {
  const all = metered(rows);
  const coverage = Object.entries(languages).map(([lang, title]) =>
    title + ' ' + selected.filter(id => id.startsWith(lang + '-')).length + '/4').join(', ');
  const lines = [
    '# Does the installed hook improve results?', '',
    '[Installed hook](https://dattadhebe.github.io/ape/row-hook/?trial=native&play=1) · [Codex adapter](https://dattadhebe.github.io/ape/row-hook/?trial=adapter&play=1) · [Design](plan.json) · [Public evidence](evidence.json) · [Attempt CSV](../../../docs/row-hook/delivery.csv) · [Earlier experiment](../row-hook/results.md)', '',
    'This deployment replication reuses the same 18 public tasks. It provides no independent holdout. The same project rule ran with and without the installed hook in 144 sessions. Another 36 Codex sessions tested the earlier adapter separately. The 180 sessions issued ' + count(all.measured + all.missing) + ' model calls, including ' + all.missing + ' with missing usage.', '',
    'The hook selected ' + selected.length + ' of 12 lookups (' + coverage + '). It skipped all ' + controls + ' negative controls and all six unrelated tasks. General use requires two matches per language. Coverage falls short, so the hook stays off by default. Every fallback counts.', '',
    '| Setup | First passes | Failed | Calls | Tools | Tokens | Spend | Full spend | Missing charges |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  const partial = [];
  const accounting = [
    '| Setup | Workload | Round | Correct | Calls | Tools | Tokens | Spend | Full spend |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|',
  ];
  const native = summarize(view(rows));
  const adapter = summarize(view(rows, true));
  for (const agent of Object.keys(clients)) {
    for (const arm of agent === 'codex' ? Object.keys(names) : ['baseline', 'optimized']) {
      const trials = rows.filter(r => r.agent === agent && r.arm === arm);
      const summary = arm === 'adapter' ? adapter : native;
      const stats = summary.filter(r => r.agent === agent && r.arm === (arm === 'adapter' ? 'optimized' : arm));
      const total = stats.find(r => r.workload === 'all' && !r.round);
      const usage = r => [r.nCalls, r.nTools, count(r.tokens), usd(r.spend), usd(r.fullSpend)];
      const recorded = metered(trials);
      lines.push(line([label(agent, arm), pass(total), total.attempts - total.passed, ...usage(total), recorded.missing]));
      if (recorded.missing) partial.push(line([label(agent, arm), recorded.measured, count(recorded.tokens),
        usd(recorded.spend), usd(recorded.fullSpend)]));
      for (const r of stats.filter(t => groups.includes(t.workload))) {
        accounting.push(line([label(agent, arm), r.workload, r.round || 'Both', pass(r), ...usage(r)]));
      }
    }
  }
  lines.push('', 'Each session gets one attempt, so first and eventual accuracy coincide. Failed work, tool results and internal corrections all count. A missing charge fails the attempt and leaves group totals unknown. Zero successes leave cost per success undefined. A dash withholds a change for missing costs or unmatched openings.', '',
    'Costs are estimates for local Qwen3 4B Instruct. Rates per million tokens are $1 for fresh input, $4 for output, $1.25 for cache writes and $0.10 for cache reads. Full price changes reads to $1. Local tools and one setup over ' + plan.uses + ' uses add no provider fees. No hosted bill was measured.', '',
    'Arrows compare the baseline with the named setup. The 30% target and 50% stretch require both prices in each round and combined, with no lost passes. Overall success requires all four workloads. Language rows describe lookups only.', '');
  const gaps = interruptions(rows);
  if (gaps.length) {
    lines.push('### Missing charges', '',
      'These subtotals cover recorded charges only. Total cost and cost per success remain unknown.', '',
      '| Setup | Recorded calls | Recorded tokens | Partial spend | Full price partial spend |',
      '|---|---:|---:|---:|---:|', ...partial, '',
      'An extra cold start can change later cache hits. The reported failure category describes this run only.', '');
    for (const g of gaps) {
      const record = rows.find(r => r.agent === g.agent && r.arm === g.arm && r.id === g.id && r.round === g.round);
      lines.push('- ' + label(g.agent, g.arm) + ' · R' + g.round + ' ' + g.id + ' · ' + record.failure +
        ' on call ' + (record.calls.length + 1) + '. ' + (g.resumed ? 'Resumed cold at ' + g.resumed + '.' : 'End of block.'));
    }
    lines.push('');
  }
  for (const agent of Object.keys(clients)) lines.push(...comparison(rows, agent, 'optimized'), '');
  lines.push(...comparison(rows, 'codex', 'adapter'), '', '<details>', '<summary>Calls, tools, tokens and spend by workload and round</summary>', '',
    ...accounting, '', '</details>', '');
  return lines.join('\n');
}

function csv(rows, reviews, selected) {
  const fields = ['agent', 'id', 'workload', 'language', 'round', 'arm', 'status', 'failure', 'matched', 'active',
    'passed', 'edited', 'working', 'verified'];
  const header = [...fields, 'eligible', 'review', 'calls', 'tools', ...counters];
  const lines = rows.map((r, i) => [...fields.map(k => r[k]), selected.includes(r.id), reviews[i],
    r.calls.length + Number(r.status === 'unmetered'), r.tools.length,
    ...counters.map(k => r.status === 'unmetered' ? '' : r.calls.reduce((n, c) => n + c[k], 0))].join(','));
  return [header.join(','), ...lines].join('\n') + '\n';
}

export async function artifacts(evidence) {
  const study = await protocol();
  const { rows, reviews } = verify(evidence, study);
  const { selected } = screen(study);
  const page = { rows, selected, controls: study.controls.length + study.earlier.length };
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(page, study.plan)],
    ['../../../docs/row-hook/delivery.csv', csv(rows, reviews, selected)],
    ['../../../docs/row-hook/delivery.mjs', 'export default ' + JSON.stringify(page) + ';\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  assert.ok(['--local', '--check'].includes(mode));
  const input = mode === '--local' ? join(local, 'hook-delivery-evidence.json') : source('evidence.json');
  const files = await artifacts(JSON.parse(await readFile(input, 'utf8')));
  for (const [name, data] of files) {
    if (mode === '--check') assert.ok((await readFile(source(name))).equals(Buffer.from(data)), 'Stale ' + name);
    else await writeFile(source(name), data);
  }
  console.log(mode === '--check' ? 'Verified' : 'Wrote', files.size, 'delivery benchmark files.');
}
