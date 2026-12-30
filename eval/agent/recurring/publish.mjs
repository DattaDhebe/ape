import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { agents, arms, workloads, units } from './protocol.mjs';
import { charge, comparison, published, summary, tokens } from './report.mjs';

const names = { codex: 'Codex', claude: 'Claude Code', baseline: 'Original', installed: 'Installed',
  recurring: 'Recurring', extraction: 'Extraction', classification: 'Classification',
  writing: 'Writing', code: 'Repair', en: 'English', es: 'Spanish', ja: 'Japanese' };
const languages = ['en', 'es', 'ja'];
const money = n => n === null ? 'Undefined' : '$' + n.toFixed(7);
const change = v => v === null ? 'Undefined' : Math.abs(v) < 1e-8 ? 'Even' :
  Math.abs(v * 100).toFixed(2) + (v > 0 ? '% less' : '% more');
const columns = row => '| ' + row.join(' | ') + ' |';
const join = (v, field) => arms.map(k => v.totals[k][field]).join(' / ');
const table = (header, rows) => [columns(header), columns(header.map(() => '---')), ...rows.map(columns)].join('\n');
const title = v => names[v.agent] + ' · ' + names[v.workload];

export function results(input) {
  const all = summary(input);
  const parts = [
    '# What did it cost to answer a new record?',
    '[Study design and limitations](README.md) · [Explore results](https://dattadhebe.github.io/ape/reporter/recurring.html) · [Download usage](../../../docs/reporter/recurring.csv)',
    '## Original project versus recurring instructions',
    'First passes and tokens use **original / installed / recurring** order. Original has the existing project rule. Installed adds the normal APE coding rule. Recurring also selects a short read-only role for six approved instructions. All three use fresh answers. Task tokens include failed attempts and cache reads. Setup appears separately below.',
    table(['Agent and task', 'Tries each', 'First passes', 'Task tokens', 'Original per pass', 'Recurring per pass',
      'Discounted reads', 'Full price', 'Both rounds and prices'], all.map(({ pooled: v, decisions }) => [
      title(v), v.totals.baseline.attempts, join(v, 'first'), join(v, 'tokens'), money(v.totals.baseline.costPerSuccess),
      money(v.totals.recurring.costPerSuccess), change(v.pairs[0].savings), change(v.pairs[0].full), decisions[0].label,
    ])),
    'Each attempt has a single response. First and eventual successes coincide. The costs include one warmup spread across 200 requests. No successes means the cost per success is undefined. All prices are estimates. The decision checks both rounds and the combined sample at both prices. Changes in the decision or a zero-pass round make the comparison inconclusive.',
    '## Separate the two changes',
    'Each comparison includes changed instructions and misses. A gained or lost pass refers to the same agent, task and round. Even when totals match, individual outcomes can change.',
    table(['Agent and task', 'Comparison', 'Gained', 'Lost', 'Discounted reads', 'Full price', 'Decision'],
      all.flatMap(({ pooled: v, decisions }) => v.pairs.map((p, i) => [
        title(v), names[p.left] + ' → ' + names[p.right], p.gained.length, p.lost.length, change(p.savings),
        change(p.full), decisions[i].label,
      ]))),
    '## Round by round',
    'Each cell with three counts follows original / installed / recurring order. The price changes and individual losses compare recurring with original. Task IDs end with a slash and round number. Changed English requirements are e4-1 and c4-1.',
    table(['Agent and task', 'Round', 'Passes', 'Short roles', 'Discounted reads', 'Full price', 'Gained', 'Lost'],
      all.flatMap(({ rounds }) => rounds.map(v => [
        title(v), v.repeat, join(v, 'first'), v.totals.recurring.changes, change(v.pairs[0].savings),
        change(v.pairs[0].full), v.pairs[0].gained.join(', ') || '—', v.pairs[0].lost.join(', ') || '—',
      ]))),
    '## Language breakdown',
    'These slices describe a few specific records. Each language uses a different task. The English counts include the two changes of requirement. They cannot establish a language effect.',
    table(['Agent and task', 'Language', 'Tries each', 'Passes', 'Task tokens', 'Discounted reads', 'Full price'],
      all.flatMap(({ pooled }) => languages.map(language => {
        const { pooled: v } = comparison(input, pooled.agent, pooled.workload, language);
        return [title(v), names[language], v.totals.baseline.attempts, join(v, 'first'), join(v, 'tokens'),
          change(v.pairs[0].savings), change(v.pairs[0].full)];
      }))),
    '## Token accounting',
    'The four token classes are disjoint. The warmup column gives average spend per block at discounted read prices before allocation. First-pass counts include replies that fail formatting or return a wrong value.',
    table(['Agent and task', 'Setup', 'Passes', 'Fresh', 'Read', 'Write', 'Output', 'Warmup', 'Per pass', 'Full price'],
      all.flatMap(({ pooled: v }) => arms.map(arm => {
        const a = v.totals[arm];
        return [title(v), names[arm], a.success + '/' + a.attempts, a.input, a.cacheRead, a.cacheWrite, a.output,
          money(a.setup), money(a.costPerSuccess), money(a.full)];
      }))),
    '## All warmups',
    table(['Agent', 'Round', 'Setup', 'Fresh', 'Read', 'Write', 'Output', 'Spend'],
      input.data.blocks.map(({ agent, repeat, arm, warmup: w }) => [
        names[agent], repeat, names[arm], w.input, w.cacheRead, w.cacheWrite, w.output, money(charge(w, input.study.plan.rates)),
      ])),
  ];
  return parts.join('\n\n') + '\n';
}

export function csv({ study, data }) {
  const rows = [['agent', 'round', 'setup', 'id', 'workload', 'language', 'approved', 'shortRole',
    'first', 'success', ...units, 'tokens', 'status']];
  for (const { agent, repeat, arm, warmup, trials } of data.blocks) {
    for (const row of [warmup, ...trials]) {
      const task = study.items.find(t => t.id === row.id);
      rows.push([agent, repeat, arm, row.id ?? 'warmup', task?.workload, task?.language, task?.approved,
        row.compact, row.first, row.success, ...units.map(k => row[k]), tokens(row), row.status]);
    }
  }
  return rows.map(row => row.join(',')).join('\n') + '\n';
}

// Browser views use the same scores as the tables and work without a server.
export function browser(input) {
  const views = [];
  for (const agent of agents) for (const workload of workloads) for (const language of ['all', ...languages]) {
    const { pooled, rounds, decisions } = comparison(input, agent, workload, language);
    for (const v of [pooled, ...rounds]) {
      const setups = arms.map(arm => {
        const { first, input, cacheRead, cacheWrite, output, tokens, changes, costPerSuccess, full } = v.totals[arm];
        return { first, input, cacheRead, cacheWrite, output, tokens, changes, costPerSuccess, full };
      });
      views.push({ agent, workload, language, round: v.repeat, setups, pairs: v.pairs,
        attempts: v.totals.baseline.attempts, decision: decisions[0].label });
    }
  }
  const tasks = input.study.items.map(t => {
    const { id, workload, language, approved, instruction, data } = t;
    const check = t.tests ? 'Pass all ' + t.tests.length + ' executable checks.' :
      t.rubric ? t.rubric.join(' ') : JSON.stringify(t.expected);
    const grades = input.data.blocks.map(b => ({ agent: b.agent, arm: b.arm, repeat: b.repeat,
      pass: b.trials.find(row => row.id === id).first }));
    return { id, workload, language, approved, instruction, data, check, grades };
  });
  return 'window.apeRecurring = ' + JSON.stringify(views) + ';\n' +
    'window.apePublicTasks = ' + JSON.stringify(tasks).replaceAll('<', '\\u003c') + ';\n';
}

export async function artifacts() {
  const input = await published();
  return { 'results.md': results(input), '../../../docs/reporter/recurring.csv': csv(input),
    '../../../docs/reporter/recurring-data.js': browser(input) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!['write', 'verify'].includes(process.argv[2])) throw new Error('Use write or verify.');
  for (const [name, expected] of Object.entries(await artifacts())) {
    const url = new URL(name, import.meta.url);
    if (process.argv[2] === 'write') await writeFile(url, expected);
    else if (await readText(url) !== expected) throw new Error('Stale artifact: ' + name);
    console.log(name, expected.length);
  }
}
