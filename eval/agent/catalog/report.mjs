import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { local } from '../collect.mjs';
import { compare, summarize } from '../../../docs/catalog/score.mjs';
import { protocol } from './run.mjs';
import { verify } from './review.mjs';

const source = name => new URL(name, import.meta.url);
const agents = { codex: 'Codex', claude: 'Claude Code' };
const arms = { original: 'Original', installed: 'APE guide', packed: 'APE + packed' };
const workloads = ['all', 'code', 'extraction', 'classification', 'writing'];
const money = value => value == null ? 'Undefined' : '$' + value.toFixed(7);
const percent = value => value == null ? 'Undefined' :
  (100 * Math.abs(value)).toFixed(2) + '%' + (value < 0 ? ' more' : value > 0 ? ' less' : '');
const integer = n => n === null ? 'Unknown' : n.toLocaleString('en-US');
const sum = (values, key) => values.reduce((acc, x) => acc + x[key], 0);
const price = calls => (20 * sum(calls, 'input') + 2 * sum(calls, 'cacheRead') +
  25 * sum(calls, 'cacheWrite') + 80 * sum(calls, 'output')) / 20e6 + sum(calls, 'extraCost');

// Count every provider charge exactly once in the time breakdown. The sum
// for failed tasks is an overlapping view, never a second charge.
export function breakdown(group) {
  const calls = group.flatMap(t => t.calls);
  const missing = group.filter(t => t.missing).length;
  const total = { attempts: group.length, calls: calls.length + missing, missing };
  if (missing) return { ...total, fresh: null, read: null, written: null, output: null,
    first: null, later: null, failed: null };
  return { ...total, fresh: sum(calls, 'input'), read: sum(calls, 'cacheRead'),
    written: sum(calls, 'cacheWrite'), output: sum(calls, 'output'),
    first: price(group.flatMap(t => t.calls.slice(0, 1))),
    later: price(group.flatMap(t => t.calls.slice(1))),
    failed: price(group.filter(t => !t.passed).flatMap(t => t.calls)) };
}

function markdown(rows, reviews) {
  const totals = summarize(rows), changes = compare(rows);
  const text = [
    '# Does a smaller project catalog reduce cost per success?', '',
    '[Explore the results](https://dattadhebe.github.io/ape/catalog/) · [Method](README.md) · [Per-call counters and votes](evidence.json) · [Attempt CSV](../../../docs/catalog/attempts.csv)', '',
    'Each setup ran the same eight requests twice. Accuracy on the first attempt equals eventual accuracy. All calls in each attempt count, including corrections and failed attempts. Prices are illustrative USD estimates. The primary rate discounts cache reads by 90%. The full price treats reads as fresh input.', '',
    'The original project has a catalog and a coding rule. The second setup adds the APE guide. The third also stores the field names once. Compare within one client. A missing charge makes the token total and spend unknown. Zero passes make unit cost undefined. We withhold relative savings if any of the three opening inputs failed to match outside the guide.', '',
  ];
  for (const [agent, title] of Object.entries(agents)) {
    const subset = rows.filter(r => r.agent === agent);
    text.push('## ' + title, '',
      '| Workload | Setup | Correct | Calls | Total tokens | Estimated spend | Cost per success | Full price per success |',
      '|---|---|---:|---:|---:|---:|---:|---:|');
    for (const workload of workloads) {
      for (const r of totals.filter(r => r.agent === agent && r.workload === workload && !r.round)) {
        const group = subset.filter(t => t.arm === r.arm && (workload === 'all' || workload === t.workload));
        const calls = group.reduce((n, t) => n + t.calls.length + Number(t.missing), 0);
        text.push(`| ${workload} | ${arms[r.arm]} | ${r.passed}/${r.attempts} | ${calls} | ${integer(r.tokens)} | ${money(r.spend)} | ${money(r.unit)} | ${money(r.fullUnit)} |`);
      }
    }
    text.push('', '### Where ' + title + ' spent tokens', '',
      'The first and later calls add up to total estimated spend at discounted prices, subject to rounding. Failed tasks overlap both columns. A missing charge makes costs and total usage unknown.', '',
      '| Setup | Missing charges | Fresh input | Cache reads | Cache writes | Output | First calls | Later calls | Failed tasks |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const [arm, label] of Object.entries(arms)) {
      const b = breakdown(subset.filter(t => t.arm === arm));
      text.push('| ' + [label, b.missing, ...[b.fresh, b.read, b.written, b.output].map(integer),
        ...[b.first, b.later, b.failed].map(money)].join(' | ') + ' |');
    }
    text.push('', '### ' + title + ' by round', '',
      'Changes compare the packed setup with each baseline. Lost and gained counts refer to individual tasks. Pooled decisions require both rounds and both prices. The combined decision also requires every workload to qualify.', '',
      '| Workload | Round | Baseline | Passes before → after | Lost / gained | Cost per success before → after | Change | Full price change | Decision |',
      '|---|---|---|---:|---:|---:|---:|---:|---|');
    for (const workload of workloads) for (const d of changes.filter(d => d.agent === agent && d.workload === workload)) {
      const arm = a => totals.find(r => r.agent === agent && r.round === d.round && r.workload === workload && r.arm === a);
      const b = arm(d.baseline), a = arm('packed');
      text.push(`| ${workload} | ${d.round || 'Both'} | ${arms[d.baseline]} | ${b.passed} → ${a.passed} of ${a.attempts} | ${d.lost} / ${d.gained} | ${money(b.unit)} → ${money(a.unit)} | ${percent(d.saved)} | ${percent(d.fullSaved)} | ${d.decision} |`);
    }
    text.push('', '### ' + title + ' task outcomes', '',
      'Each cell gives both rounds in order. A failed grade follows a complete reply. A missing charge counts as an unmetered failure. Review IDs link the writing votes in the public evidence to the relevant tasks.', '',
      '| Workload | Language | Original | APE guide | APE + packed |',
      '|---|---|---|---|---|');
    for (const type of workloads.slice(1)) for (const lang of ['en', 'es']) {
      const outcome = t => (t.passed ? 'pass' : t.status === 'complete' ? 'failed grade' : t.status) +
        (reviews[rows.indexOf(t)] ? ' ' + reviews[rows.indexOf(t)] : '') + (t.matched ? '' : ' (unmatched)');
      const cells = Object.keys(arms).map(arm => subset.filter(t => t.workload === type && t.arm === arm &&
        t.language === lang).sort((a, b) => a.round - b.round).map(outcome).join(' / '));
      text.push('| ' + [type, lang, ...cells].join(' | ') + ' |');
    }
    text.push('', '### ' + title + ' repairs', '',
      'A working save passes all public and hidden tests. Delivery also requires a completed reply and evidence that the client received a passing check after its last change.', '',
      '| Setup | Edited | First save works | Final save works | Verified delivery |',
      '|---|---:|---:|---:|---:|');
    for (const [arm, label] of Object.entries(arms)) {
      const group = subset.filter(t => t.workload === 'code' && t.arm === arm);
      text.push('| ' + [label, ...['edited', 'firstWorking', 'working', 'passed'].map(k => sum(group, k) + '/4')].join(' | ') + ' |');
    }
    text.push('');
  }
  return text.join('\n');
}

function csv(rows) {
  const keys = ['agent', 'workload', 'language', 'round', 'arm', 'status', 'matched', 'passed', 'edited',
    'firstWorking', 'working', 'verified', 'missing'];
  const counters = ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'];
  const lines = rows.map(r => [...keys.map(k => r[k]), r.calls.length + Number(r.missing),
    ...counters.map(k => r.missing ? '' : sum(r.calls, k))].join(','));
  return [[...keys, 'calls', ...counters].join(','), ...lines].join('\n') + '\n';
}

export async function artifacts(evidence) {
  const study = await protocol();
  const { rows, reviews } = verify(evidence, study.planHash);
  const order = study.blocks.flatMap(b => b.schedule.map(t => [b.agent, b.arm, b.round, t.workload, t.language]));
  assert.deepEqual(rows.map(r => [r.agent, r.arm, r.round, r.workload, r.language]), order);
  assert.ok(rows.every(r => r.calls.every(c => c.extraCost === 0)));
  const catalog = JSON.parse(await readText(source('catalog.json')));
  const page = { rows, catalog };
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(rows, reviews)],
    ['../../../docs/catalog/attempts.csv', csv(rows)],
    ['../../../docs/catalog/data.mjs', 'export default ' + JSON.stringify(page) + ';\n'],
    ['../../../docs/catalog/pack.mjs', '// Generated from profiles/catalog.mjs by eval/agent/catalog/report.mjs\n' +
      (await readText(source('../../../profiles/catalog.mjs'))).trimEnd() + '\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  assert.ok(['--local', '--check', '--write'].includes(mode));
  const path = mode === '--local' ? join(local, 'catalog-evidence.json') : source('evidence.json');
  const files = await artifacts(JSON.parse(await readFile(path, 'utf8')));
  for (const [name, data] of files) {
    if (mode === '--check') assert.ok(await readText(source(name)) === data, 'Stale ' + name);
    else await writeFile(source(name), data);
  }
  console.log(mode === '--check' ? 'Verified' : 'Wrote', files.size, 'catalog benchmark files.');
}
