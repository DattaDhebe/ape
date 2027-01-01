import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { interruptions, metered, pairedRestarts } from '../../../docs/row-hook/coverage.mjs';
import { compare, summarize } from '../../../docs/row-hook/library-score.mjs';
import { verify } from './review.mjs';
import { cacheAudit } from '../../../docs/scope/transit-cache.mjs';
import { screen } from './screen.mjs';
import { protocol } from './run.mjs';

const source = name => new URL(name, import.meta.url);
const clients = { codex: 'Codex', claude: 'Claude Code' };
const arms = { baseline: 'Baseline', scoped: 'Rule only', optimized: 'Selection' };
const decisions = { target: 'Target', stretch: 'Stretch', miss: 'Miss', inconclusive: 'Inconclusive' };
const languages = { en: 'English', es: 'Spanish', fr: 'French' };
const starts = { local: 'Local folder', root: 'Project root', cross: 'Other folder' };
const { items, checks } = await screen();
const routes = items.map(({ id, location, actual, bytes }) => ({ id, location, short: !!actual, bytes }));
const short = routes.filter(r => r.short).map(r => r.id);
const start = row => routes.find(r => r.id === row.id).location;
const selected = r => r.arm === 'optimized' && short.includes(r.id) && (r.calls.length || r.status === 'unmetered') ? 1 : 0;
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
    line([title, 'First and eventual', 'Calls', 'Tools', 'Tokens', 'Spend', 'Full spend',
      'Per success', 'Full per success', 'Missing']),
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...stats.map(r => line([r.name, pass(r), r.nCalls, r.nTools, count(r.tokens),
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
        tokens: missing ? null : tokens,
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

function cache(rows) {
  const records = cacheAudit(rows, short);
  const labels = { cold: 'Cold opening', short: 'Shortened', after: 'Full after shortened', stable: 'Full after full' };
  return ['## Did the next task reuse the prefix?', '',
    'This descriptive check compares first calls in Rule only and Selection. Groups follow the Selection order. Counts are totals over comparable pairs. A failure later in the attempt still counts. Opening charges are already in the main results.', '',
    '| Client | Round | Opening | Pairs | Excluded | Fresh input, rule → selection | Cache reads, rule → selection |',
    '|---|---|---|---:|---:|---:|---:|',
    ...records.map(r => line([clients[r.agent], r.round || 'Both', labels[r.group], r.attempts, r.excluded,
      r.attempts ? count(r.ruleFresh) + ' → ' + count(r.selectedFresh) : '—',
      r.attempts ? count(r.ruleRead) + ' → ' + count(r.selectedRead) : '—'])),
    '', 'These groups depend on the fixed task order and cache settings. The first full guide after a change can cost more than the same guide after a matching prefix. The chart cannot establish how other task orders or hosts would behave.', ''];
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
    '# Selecting a named reference before a local model call', '',
    '[Study plan](plan.json) · [Public evidence](evidence.json) · [Attempt CSV](../../../docs/scope/transit.csv)', '',
    'Baseline keeps the original project guide. Rule only runs APE setup. Selection uses the same setup and a local adapter that can retain just one complete operator entry. The original rule, shared context and request stay visible.', '',
    'Of 12 tasks, ' + short.length + ' qualified for shortening. The adapter shortened ' + rows.reduce((n, r) => n + selected(r), 0) +
      ' of the 48 Selection openings. All fallbacks count. On a separate offline screen it also shortened ' +
      checks.filter(c => c.actual).length + ' of 24 requests that required full context. Leave this option off.', '',
    '## Primary comparison from Baseline to Selection', '',
    met ? '**Selection met the target in both clients on this panel.**' :
      '**Keep the defaults unchanged.** The results do not establish the target across both clients and all four workloads.', '',
    ...comparisons(primary, stats, true), '',
    'Savings measure the reduction in USD per success from the first setup to the second. Negative savings mean higher cost. The target requires 30% savings at both prices in each round and pooled, with no lost first passes. Stretch requires 50%. Each client must also clear the threshold on all four workloads.', '',
    '## Calls and costs', '',
    'The ' + rows.length + ' sessions issued ' + count(measured + missing) + ' calls. Usage was available for ' +
      count(measured) + ' calls and missing for ' + missing + '. Each session had one attempt, so first and eventual passes coincide.', '',
    ...accounting('Client · setup', stats.filter(overall).map(r => ({ ...r, name: label(r) }))), '',
    'Costs include failed attempts, tool results and internal corrections. Local Qwen3 4B Instruct prices are illustrative. Per million tokens, fresh input costs $1, output $4, cache writes $1.25 and cache reads $0.10. Full price uses $1 for reads. Local tools and setup over ' + plan.uses + ' uses add no provider fees. The study excludes grading, probes, hardware, electricity and human time.', '',
    'A missing charge leaves the affected totals unknown. Zero successes leave unit cost undefined. A dash withholds savings for an unavailable unit cost, an unmatched opening or different restart positions.', '',
    ...coverage(rows, gaps), ...cache(rows),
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
    'passed', 'edited', 'working', 'verified'];
  const header = [...fields, 'start', 'shortened', 'review', 'calls', 'tools', 'failedTools', 'measuredCalls', 'missingCalls',
    'input', 'cacheRead', 'cacheWrite', 'output', 'extraCost', 'measuredTokens', 'measuredSpend', 'measuredFullSpend',
    'tokens', 'spend', 'fullSpend'];
  const lines = rows.map((r, i) => {
    const m = metered([r]);
    const subtotal = [m.tokens, m.spend.toFixed(8), m.fullSpend.toFixed(8)];
    return [...fields.map(k => r[k]), start(r), selected(r), reviews[i], m.measured + m.missing, r.tools.length,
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
    ['../../../docs/scope/transit.csv', csv(rows, reviews)],
    ['../../../docs/scope/transit-data.mjs', 'export default ' + JSON.stringify({ rows, routes }) + ';\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  assert.ok(['--local', '--check'].includes(mode));
  const input = mode === '--local' ? join(local, 'transit-evidence.json') : source('evidence.json');
  const files = await artifacts(JSON.parse(await readFile(input, 'utf8')));
  for (const [name, text] of files) {
    if (mode === '--check') assert.ok((await readFile(source(name))).equals(Buffer.from(text)), 'Stale ' + name);
    else await writeFile(source(name), text);
  }
  console.log(mode === '--check' ? 'Verified' : 'Wrote', files.size, 'transport benchmark files.');
}
