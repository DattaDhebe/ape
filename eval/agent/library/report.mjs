import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { interruptions, metered, pairedRestarts } from '../../../docs/row-hook/coverage.mjs';
import { compare, summarize } from '../../../docs/row-hook/library-score.mjs';
import { verify } from './review.mjs';
import { protocol } from './run.mjs';

const source = name => new URL(name, import.meta.url);
const clients = { codex: 'Codex', claude: 'Claude Code' };
const arms = { baseline: 'Baseline', scoped: 'Scoped', optimized: 'Overview' };
const decisions = { target: 'Target', stretch: 'Stretch', miss: 'Miss', inconclusive: 'Inconclusive' };
const languages = { en: 'English', es: 'Spanish', fr: 'French' };
const starts = { local: 'Local folder', root: 'Project root', cross: 'Other folder' };
// Locations are descriptive labels for the twelve frozen IDs. No project paths enter the export.
const locations = {
  en: { code: 'local', extraction: 'root', classification: 'cross', writing: 'local' },
  es: { code: 'root', extraction: 'local', classification: 'local', writing: 'cross' },
  fr: { code: 'cross', extraction: 'cross', classification: 'root', writing: 'root' },
};
const start = r => locations[r.language][r.workload];
const label = r => clients[r.agent] + ' · ' + arms[r.arm];
const count = n => n === null ? 'Unknown' : n.toLocaleString('en-US');
const usd = n => n === null ? 'Unknown' : '$' + n.toFixed(8);
const pass = r => r.passed + '/' + r.attempts;
const saving = n => n === null ? '—' : (100 * n).toFixed(2) + '%';
const line = cells => '| ' + cells.join(' | ') + ' |';
const overall = r => r.workload === 'all' && !r.round;
const details = (title, lines) => ['<details>', '<summary>' + title + '</summary>', '', ...lines, '', '</details>', ''];

function accounting(title, stats) {
  return [
    line([title, 'First and eventual', 'Calls', 'Tools', 'Guide reads', 'Tokens', 'Spend', 'Full spend',
      'Per success', 'Full per success', 'Missing']),
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...stats.map(r => line([r.name, pass(r), r.nCalls, r.nTools, r.references, count(r.tokens),
      usd(r.spend), usd(r.fullSpend), r.passed ? usd(r.unit) : 'Undefined',
      r.passed ? usd(r.fullUnit) : 'Undefined', r.missing])),
  ];
}

function descriptive(rows) {
  const result = [];
  for (const [labels, key] of [[languages, r => r.language], [starts, start]]) {
    for (const [id, text] of Object.entries(labels)) for (const arm of Object.keys(arms)) {
      const attempts = rows.filter(r => key(r) === id && r.arm === arm);
      const passed = attempts.filter(r => r.passed).length;
      const { measured, missing, tokens, spend, fullSpend } = metered(attempts);
      result.push({
        name: text + ' · ' + arms[arm], attempts: attempts.length, passed, missing,
        nCalls: measured + missing, nTools: attempts.reduce((n, r) => n + r.tools.length, 0),
        references: attempts.reduce((n, r) => n + r.references, 0), tokens: missing ? null : tokens,
        spend: missing ? null : spend, fullSpend: missing ? null : fullSpend,
        unit: missing || !passed ? null : spend / passed, fullUnit: missing || !passed ? null : fullSpend / passed,
      });
    }
  }
  return accounting('Group · setup', result);
}

function comparisons(changes, stats, pooled = false) {
  return [
    line([pooled ? 'Client' : 'Workload', 'Round', 'First and eventual', 'Gained', 'Lost', 'Savings', 'Full savings', 'Decision']),
    '|---|---|---:|---:|---:|---:|---:|---|',
    ...changes.map(d => {
      const correct = [d.baseline, d.optimized].map(arm => pass(stats.find(r => r.agent === d.agent &&
        r.workload === d.workload && r.round === d.round && r.arm === arm)));
      return line([pooled ? clients[d.agent] : d.workload, d.round || 'Both', correct.join(' → '), d.gained, d.lost,
        saving(d.saved), saving(d.fullSaved), decisions[d.decision]]);
    }),
  ];
}

function coverage(rows, gaps) {
  const lines = [];
  const unmatched = rows.filter(r => !r.matched && r.arm === 'baseline');
  if (unmatched.length) lines.push('Unmatched openings for ' + unmatched.map(r =>
    clients[r.agent] + ' R' + r.round + ' ' + r.id).join(', ') + '.', '');
  if (!gaps.length) return lines;
  lines.push('### Missing charges', '',
    'These subtotals cover measured calls only. Each unmetered call failed its attempt. A cold restart can affect later workloads in that block.', '',
    '| Setup | Measured calls | Missing | Recorded tokens | Partial spend | Full partial spend |',
    '|---|---:|---:|---:|---:|---:|');
  for (const agent of Object.keys(clients)) for (const arm of Object.keys(arms)) {
    const { measured, missing, tokens, spend, fullSpend } = metered(rows.filter(r => r.agent === agent && r.arm === arm));
    if (missing) lines.push(line([label({ agent, arm }), measured, missing, count(tokens), usd(spend), usd(fullSpend)]));
  }
  lines.push('');
  for (const g of gaps) {
    const r = rows.find(t => t.agent === g.agent && t.arm === g.arm && t.round === g.round && t.id === g.id);
    lines.push('- ' + label(g) + ' · R' + g.round + ' ' + g.id + ' · ' + r.failure + ' on call ' + (r.calls.length + 1) +
      '. ' + (g.resumed ? 'Resumed cold at ' + g.resumed + '.' : 'End of block.'));
  }
  return [...lines, ''];
}

function markdown(rows, plan) {
  const { measured, missing } = metered(rows);
  const gaps = interruptions(rows);
  const stats = summarize(rows).map(s => ({ ...s, missing: gaps.filter(g =>
    g.agent === s.agent && g.arm === s.arm && (!s.round || g.round === s.round) &&
    (s.workload === 'all' || g.id.startsWith(s.workload + '-'))).length }));
  const pairs = [compare(rows), compare(rows, 'baseline', 'scoped'), compare(rows, 'scoped', 'optimized')];
  const primary = pairs[0].filter(overall);
  const met = primary.every(r => ['target', 'stretch'].includes(r.decision));
  const lines = [
    '# Keeping module summaries at the project root', '',
    '[Study plan](plan.json) · [Public evidence](evidence.json) · [Attempt CSV](../../../docs/scope/library.csv)', '',
    'Baseline keeps the full guide at the root. Scoped leaves each module heading and path there. Overview also keeps its first paragraph. Scoped and Overview use the same APE rule.', '',
    '## Primary comparison from Baseline to Overview', '',
    met ? '**Overview met the target in both clients on this panel.**' :
      '**Keep the defaults unchanged.** The results do not establish the target across both clients and all four workloads.', '',
    ...comparisons(primary, stats, true), '',
    'Savings measure the reduction in USD per success from the first setup to the second. Negative savings mean higher cost. The target requires 30% savings at both prices in each round and pooled, with no lost first passes. Stretch requires 50%. Each client must also clear the threshold on all four workloads.', '',
    '## Calls and costs', '',
    'The ' + rows.length + ' sessions issued ' + count(measured + missing) + ' calls. Usage was available for ' +
      count(measured) + ' calls and missing for ' + missing + '. Each session had one attempt, so first and eventual passes coincide. Guide reads count successful reads of nested guides through tools.', '',
    ...accounting('Client · setup', stats.filter(overall).map(r => ({ ...r, name: label(r) }))), '',
    'Costs include failed attempts, tool results and internal corrections. Local Qwen3 4B Instruct prices are illustrative. Per million tokens, fresh input costs $1, output $4, cache writes $1.25 and cache reads $0.10. Full price uses $1 for reads. Local tools and setup over ' + plan.uses + ' uses add no provider fees. The study excludes grading, probes, hardware, electricity and human time.', '',
    'A missing charge leaves the affected totals unknown. Zero successes leave unit cost undefined. A dash withholds savings for an unavailable unit cost, an unmatched opening or different restart positions.', '',
    ...coverage(rows, gaps),
  ];
  for (const [agent, client] of Object.entries(clients)) {
    lines.push('## ' + client, '');
    for (const [i, changes] of pairs.entries()) {
      const { baseline, optimized } = changes[0];
      const pair = gaps.filter(g => g.agent === agent && [baseline, optimized].includes(g.arm));
      const title = (i ? 'Secondary' : 'Primary') + ' · ' + arms[baseline] + ' → ' + arms[optimized];
      const table = comparisons(changes.filter(d => d.agent === agent), stats);
      if (!pairedRestarts(pair)) table.unshift('Restart positions differed. Affected comparisons are inconclusive.', '');
      lines.push(...details(title, table));
    }
    const totals = stats.filter(r => r.agent === agent).map(r =>
      ({ ...r, name: r.workload + ' · ' + (r.round ? 'R' + r.round : 'Both') + ' · ' + arms[r.arm] }));
    lines.push(...details('Calls and costs by workload and round', accounting('Workload · round · setup', totals)),
      ...details('Language and starting folder', [
        'Each breakdown pools both rounds. Local means the task folder. Other means a different module. These overlapping groups are descriptive only.', '',
        ...descriptive(rows.filter(r => r.agent === agent)),
      ]));
  }
  return lines.join('\n');
}

function csv(rows, reviews) {
  const fields = ['agent', 'id', 'workload', 'language', 'round', 'arm', 'status', 'failure', 'matched', 'active',
    'passed', 'edited', 'working', 'verified', 'references'];
  const header = [...fields, 'start', 'review', 'calls', 'tools', 'failedTools', 'measuredCalls', 'missingCalls',
    'input', 'cacheRead', 'cacheWrite', 'output', 'extraCost', 'measuredTokens', 'measuredSpend', 'measuredFullSpend',
    'tokens', 'spend', 'fullSpend'];
  const lines = rows.map((r, i) => {
    const m = metered([r]);
    const subtotal = [m.tokens, m.spend.toFixed(8), m.fullSpend.toFixed(8)];
    return [...fields.map(k => r[k]), start(r), reviews[i], m.measured + m.missing, r.tools.length,
      r.tools.filter(t => !t.ok).length, m.measured, m.missing, m.input, m.read, m.write, m.output,
      r.calls.reduce((n, c) => n + c.extraCost, 0), ...subtotal, ...(m.missing ? ['', '', ''] : subtotal)].join(',');
  });
  return [header.join(','), ...lines].join('\n') + '\n';
}

export async function artifacts(data, study) {
  study ??= await protocol();
  const evidence = verify(data, study);
  const { rows, reviews } = evidence;
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(rows, study.plan)],
    ['../../../docs/scope/library.csv', csv(rows, reviews)],
    ['../../../docs/scope/library-data.mjs', 'export default ' + JSON.stringify({ rows }) + ';\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  assert.ok(['--local', '--check'].includes(mode));
  const input = mode === '--local' ? join(local, 'library-evidence.json') : source('evidence.json');
  const files = await artifacts(JSON.parse(await readFile(input, 'utf8')));
  for (const [name, text] of files) {
    if (mode === '--check') assert.ok((await readFile(source(name))).equals(Buffer.from(text)), 'Stale ' + name);
    else await writeFile(source(name), text);
  }
  console.log(mode === '--check' ? 'Verified' : 'Wrote', files.size, 'library benchmark files.');
}
