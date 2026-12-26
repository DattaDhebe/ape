import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText } from '../eval/run.mjs';
import { protocol, published } from '../eval/agent/target/run.mjs';
import { majority } from '../eval/agent/prefix/report.mjs';
import math from '../docs/length/target-math.js';

const { compare } = math;
const money = value => value === null ? '—' : '$' + value.toFixed(7);
const pct = value => value === null ? '—' : (100 * value).toFixed(1) + '%';
const fraction = (n, d) => d ? n + '/' + d : '—';
const passes = row => fraction(row.passed, row.attempts);
const row = (...values) => '| ' + values.join(' | ') + ' |';
const table = (...columns) => [row(...columns), '|' + ' --- |'.repeat(columns.length)];
const pairs = [['baseline', 'short'], ['baseline', 'fixed'], ['baseline', 'target'], ['short', 'fixed'], ['short', 'target']];
const workloads = ['all', 'code', 'extraction', 'classification', 'writing', 'bounded', 'selected'];
const clients = { codex: 'Codex', claude: 'Claude Code' };
const setups = ['baseline', 'short', 'fixed', 'target'];

export async function browserData() {
  const study = await protocol();
  const { rows, reviews } = await published(study);
  const final = study.plan.screens.at(-1).selection;
  const tasks = Object.fromEntries(study.items.map(({ id, workload, lo, hi }) =>
    [id, { workload, ...(lo ? { lo, hi } : {}), selected: final.matched.includes(id) }]));
  let cursor = 0;
  const blocks = study.blocks.map(({ agent, arm, repeat, schedule }) => ({
    agent, arm, repeat, trials: schedule.map(id => {
      const { calls, status, success, review } = rows[cursor++];
      const r = review === null ? null : reviews[review];
      return { id, status, pass: success, usage: calls[0] ?? null,
        words: r?.words ?? null, rubric: r ? majority(r.votes) === '1111' : null };
    }),
  }));
  assert.equal(cursor, rows.length);
  return { rates: study.plan.rates, tasks, blocks };
}

// Test each price in each round separately as well as aggregated. A lost
// correct answer cannot be offset by gaining another one.
export function decision(data, options) {
  const rows = [0, 1, 2].map(repeat => ['discount', 'full'].map(price =>
    compare(data, { ...options, price, repeat })));
  const all = rows.flat();
  const reasons = [];
  const missing = data.blocks.some(b => b.agent === options.agent && b.trials.some(t => t.status === 'unmetered'));
  if (missing) reasons.push('unknown charge');
  if (all.some(r => r.savings === null && (!r.base.passed || !r.arm.passed))) reasons.push('zero passes');
  if (rows[1].some((a, i) => {
    const b = rows[2][i];
    return a.savings !== null && b.savings !== null && a.savings * b.savings < 0;
  })) reasons.push('opposite signs');
  if (all.some(r => r.lost)) reasons.push('lost pass');
  if (all.some(r => r.savings !== null && r.savings < 0.3 - 1e-12)) reasons.push('below 30%');
  if (!reasons.length && all.some(r => r.savings === null)) reasons.push('undefined');
  return reasons.length ? reasons.join(', ') : all.every(r => r.savings >= 0.5 - 1e-12) ? '≥50%' : '≥30%';
}

export function report(data) {
  const lines = [
    '# Word targets and first-attempt cost',
    '',
    '[Study design and conclusions](README.md) · [Interactive results](https://dattadhebe.github.io/ape/length/target.html#results) · [Anonymous observations](evidence.json)',
    '',
    'Each of the four setups got the same 24 requests twice per client. Baseline uses native instructions. Short uses the concise role. Fixed adds a general reminder to Short. Target adds a calculated reminder to Short on two selected requests. Each answer has one call and no retry, so first and eventual pass counts coincide.',
    '',
    'Prices are estimated USD per million tokens at $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. Full prices charge $1 for all input. Local Ollama issued no bill. Setup over 200 uses and tool fees add $0. Hardware, power and independent review time are excluded. Cost per pass includes failed calls. Savings use unrounded costs per pass. A negative number indicates an increase.',
    '',
    'Bounded covers the nine writing requests with a mandatory length. Selected is the subset of two where the detector fired. Both are diagnostics. In range counts only the length requirement. Passing a writing task also requires all four rubric criteria. Gains and losses count the same requests passing only under the new or old setup.',
    '',
    'A dash indicates an undefined price or an inapplicable metric. Missing charges, zero passes or opposite savings directions across rounds make a comparison inconclusive. The 30% and 50% checks require both prices, both rounds, pooled results and no lost matched pass. The checks describe individual rows only. The detector failed the independent screen, so Target stays disabled regardless of the estimates.',
    '',
  ];
  for (const [agent, name] of Object.entries(clients)) {
    const summary = (arm, workload = 'all', repeat = 0, price = 'discount') =>
      compare(data, { agent, base: 'baseline', arm, workload, repeat, price }).arm;
    lines.push('## ' + name, '', '### Did more drafts meet the length requirement?', '',
      ...table('Setup', 'Round', 'Writing passes', 'Four criteria met', 'Too short', 'Within range',
        'Too long', 'Missing draft', 'Within range and correct', 'Selected passes'));
    for (const arm of setups) for (const repeat of [0, 1, 2]) {
      const a = summary(arm, 'writing', repeat);
      lines.push(row(arm, repeat || 'both', passes(a), fraction(a.criteriaMet, a.writing), a.short, fraction(a.inRange, a.bounded),
        a.long, a.missing, fraction(a.withinAndCorrect, a.bounded), passes(summary(arm, 'selected', repeat))));
    }
    lines.push('', '### Estimated costs, including failed attempts', '',
      ...table('Setup', 'Round', 'Passes', 'Calls', 'Unknown', 'Fresh', 'Reads', 'Writes', 'Output', 'Discounted spend',
        'Per pass', 'Full spend', 'Per pass'));
    for (const arm of setups) for (const repeat of [0, 1, 2]) {
      const a = summary(arm, 'all', repeat), b = summary(arm, 'all', repeat, 'full');
      lines.push(row(arm, repeat || 'both', passes(a), a.calls, a.unmetered, a.input, a.cacheRead, a.cacheWrite, a.output,
        money(a.cost), money(a.perSuccess), money(b.cost), money(b.perSuccess)));
    }
    for (const [base, arm] of pairs) {
      lines.push('', '### ' + base + ' → ' + arm, '',
        ...table('Workload', 'Passes in round 1', 'Round 2', 'Both', 'Gained', 'Lost',
          'Discounted per pass', 'Savings', 'Full per pass', 'Savings', 'All comparisons'));
      for (const workload of workloads) {
        const options = { agent, workload, arm, base };
        const both = compare(data, options);
        const change = r => money(r.base.perSuccess) + ' → ' + money(r.arm.perSuccess);
        const pair = r => passes(r.base) + ' → ' + passes(r.arm);
        const full = compare(data, { ...options, price: 'full' });
        lines.push(row(workload, ...[1, 2].map(repeat => pair(compare(data, { ...options, repeat }))),
          pair(both), both.gained, both.lost, change(both), pct(both.savings), change(full), pct(full.savings), decision(data, options)));
      }
      lines.push('', '<details>', '<summary>Both prices, gains and losses in each round</summary>', '',
        ...table('Workload', 'Round', 'Gained', 'Lost', 'Discounted savings', 'Full savings'));
      for (const workload of workloads) for (const repeat of [1, 2]) {
        const options = { agent, workload, arm, base, repeat };
        const r = compare(data, options);
        lines.push(row(workload, repeat, r.gained, r.lost, pct(r.savings), pct(compare(data, { ...options, price: 'full' }).savings)));
      }
      lines.push('', '</details>');
    }
    lines.push('');
  }
  return lines.join('\n');
}

export async function files() {
  const data = await browserData();
  return new Map([
    ['docs/length/target-data.js', 'window.apeTarget = ' + JSON.stringify(data) + ';\n'],
    ['eval/agent/target/results.md', report(data)],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--check')) throw Error('Use --check or no arguments.');
  for (const [name, body] of await files()) {
    const path = new URL('../' + name, import.meta.url);
    if (args.length) assert.equal(await readText(path), body, 'Stale ' + name);
    else await writeFile(path, body);
    console.log(args.length ? 'Checked' : 'Wrote', name);
  }
}
