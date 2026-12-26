import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import math from '../docs/repeat/math.js';
import { readText } from '../eval/run.mjs';
import { protocol } from '../eval/agent/repeat/run.mjs';
import { published } from '../eval/agent/repeat/evidence.mjs';

const { compare } = math;
const price = n => n === null ? '—' : '$' + n.toFixed(7);
const pct = n => n === null ? '—' : (100 * n).toFixed(1) + '%';
const passes = row => row.passed + '/' + row.attempts;
const table = headers => ['| ' + headers.join(' | ') + ' |', '|' + ' --- |'.repeat(headers.length)];
const row = (...values) => '| ' + values.join(' | ') + ' |';
const clients = { codex: 'Codex', claude: 'Claude Code' };
const pairs = [['original', 'reuse'], ['installed', 'reuse'], ['installed', 'stable'], ['stable', 'reuse']];

// Export only counts, public task IDs and outcomes. The review forms,
// request fingerprints and answers are neither read nor needed here.
export async function browserData() {
  const { items, plan } = await protocol();
  const { blocks } = await published();
  const workloads = Object.fromEntries(items.map(({ id, workload }) => [id, workload]));
  return { rates: plan.rates, workloads, blocks: blocks.map(({ agent, arm, repeat, trials }) =>
    ({ agent, arm, repeat, trials: trials.map(({ id, pass, status, usage }) => ({ id, pass, status, usage })) })) };
}

// Keep first occurrences separate to avoid qualifying a change solely
// because the study repeated unusually many of the same questions.
export function decision(data, agent, workload, part) {
  const rows = [];
  for (const repeat of [0, 1, 2]) for (const price of ['discount', 'full']) {
    rows.push(compare(data, { agent, workload, repeat, price, part }));
  }
  const reasons = [];
  if (data.blocks.some(b => b.agent === agent && b.trials.some(t => t.status === 'unmetered'))) {
    reasons.push('unknown charge');
  }
  if (rows.some(r => !r.base.passed || !r.arm.passed)) reasons.push('zero passes');
  if (rows.some(r => r.lost)) reasons.push('lost pass');
  const priced = rows.map(r => r.savings).filter(n => n !== null);
  if (priced.some(n => n < 0.30 - 1e-12)) reasons.push('below 30%');
  if (['discount', 'full'].some((_, i) => {
    const a = rows[2 + i].savings, b = rows[4 + i].savings;
    return a !== null && b !== null && a * b < 0;
  })) reasons.push('opposite signs');
  if (reasons.length) return reasons.join(', ');
  return Math.min(...priced) >= 0.5 - 1e-12 ? '≥50%' : '≥30%';
}

export function report(data) {
  const lines = [
    '# Reusing approved replies on a deliberately repetitive workload',
    '',
    '[How to reproduce this study](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/repeat/) · [Anonymous measurements](evidence.json)',
    '',
    'Each setup received the same 12 distinct requests and 8 duplicates in each of two rounds. Reuse simulated keeping every eligible answer before grading. This includes incorrect replies. The original generation counts in the mix and in first occurrences. The duplicate subset alone omits that cost.',
    '',
    'All rates are estimates in USD. Ollama issued no bill. Discounted prices per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for writes and $4 for output. Full prices charge $1 for all input. Setup over 200 uses and tool fees add $0. Hardware, power, approval and grading time are excluded.',
    '',
    'Passes are correct deliveries on the first attempt. Eventual passes are identical because there were no retries. Cost per pass includes failed attempts. A dash means unknown cost or an undefined ratio. Savings use unrounded costs per pass. Negative savings mean an increase. Gains and losses count paired requests where only the second or first setup passed.',
    '',
  ];
  const tasks = ['all', ...new Set(Object.values(data.workloads))];
  for (const [agent, name] of Object.entries(clients)) {
    lines.push('## ' + name, '', '### Calls and accuracy for both rounds', '',
      ...table(['Setup', 'First passes', 'Duplicate passes', 'All passes', 'Calls', 'Unknown', 'Replays', 'Wrong replays',
        'Spend, discounted', 'Per pass', 'Spend, full', 'Per pass']));
    for (const arm of ['original', 'installed', 'stable', 'reuse']) {
      const measure = (part, price) => compare(data, { agent, arm, part, price }).arm;
      const a = measure('all'), b = measure('all', 'full');
      lines.push(row(arm, passes(measure('first')), passes(measure('duplicates')), passes(a), a.calls,
        a.unmetered, a.replayed, a.wrongReplays, price(a.cost), price(a.perSuccess), price(b.cost), price(b.perSuccess)));
    }
    lines.push('', '### Which change mattered?', '',
      'Original used the existing project rule. Installed added APE. Stable also held the path of each fresh client home fixed. Reuse added saved replies to Stable.',
      '', ...table(['Comparison', 'Requests', 'Passes', 'Gained', 'Lost', 'Discounted savings', 'Full savings']));
    for (const [base, arm] of pairs) for (const part of ['all', 'first']) {
      const filter = { agent, part, base, arm };
      const a = compare(data, filter), b = compare(data, { ...filter, price: 'full' });
      lines.push(row(base + ' → ' + arm, part, passes(a.base) + ' → ' + passes(a.arm), a.gained, a.lost, pct(a.savings), pct(b.savings)));
    }
    lines.push('', '### Original to Reuse by workload', '',
      'Each column checks both prices, each round and the combined result. Both columns must clear the threshold with no lost matched pass for each workload. Opposite savings directions across rounds, zero passes or missing costs make a comparison inconclusive.',
      '', ...table(['Workload', 'All requests', 'First occurrences']));
    for (const task of tasks) lines.push(row(task, decision(data, agent, task, 'all'), decision(data, agent, task, 'first')));
    lines.push('', ...table(['Workload', 'Round', 'Subset', 'Passes', 'Gained', 'Lost', 'Replayed', 'Wrong replays',
      'Discounted per pass', 'Savings', 'Full per pass', 'Savings']));
    for (const workload of tasks) for (const repeat of [0, 1, 2]) for (const part of ['all', 'first', 'duplicates']) {
      const options = { agent, workload, repeat, part };
      const a = compare(data, options), b = compare(data, { ...options, price: 'full' });
      const change = r => price(r.base.perSuccess) + ' → ' + price(r.arm.perSuccess);
      lines.push(row(workload, repeat || 'both', part, passes(a.base) + ' → ' + passes(a.arm), a.gained, a.lost,
        a.arm.replayed, a.arm.wrongReplays, change(a), pct(a.savings), change(b), pct(b.savings)));
    }
    lines.push('', '### Metered tokens by round', '',
      ...table(['Setup', 'Round', 'Passes', 'Calls', 'Unknown', 'Fresh', 'Reads', 'Writes', 'Output', 'Discounted spend', 'Full spend']));
    for (const arm of ['original', 'installed', 'stable', 'reuse']) for (const repeat of [1, 2]) {
      const a = compare(data, { agent, arm, repeat }).arm;
      const b = compare(data, { agent, arm, repeat, price: 'full' }).arm;
      lines.push(row(arm, repeat, passes(a), a.calls, a.unmetered, a.input, a.cacheRead, a.cacheWrite, a.output, price(a.cost), price(b.cost)));
    }
    lines.push('');
  }
  return lines.join('\n');
}

export async function files() {
  const data = await browserData();
  return new Map([
    ['docs/repeat/data.js', 'window.apeRepeat = ' + JSON.stringify(data) + ';\n'],
    ['eval/agent/repeat/results.md', report(data)],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--check')) throw Error('Use --check or no arguments.');
  for (const [name, body] of await files()) {
    const target = new URL('../' + name, import.meta.url);
    if (args.length) assert.equal(await readText(target), body, 'Stale ' + name);
    else await writeFile(target, body);
    console.log(args.length ? 'Checked' : 'Wrote', name);
  }
}
