import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { sha256 } from '../eval/run.mjs';
import { protocol, source } from '../eval/agent/workbench-role/run.mjs';
import { comparison, setups, summarize } from '../eval/agent/workbench-role/summary.mjs';
import { comparison as basic } from '../eval/agent/suite-feedback/views.mjs';
import { table, csv } from './export-suite-feedback.mjs';

const names = { baseline: 'Stock', counts: 'Short role', optimized: 'Role + reporter' };
const clients = { codex: 'Codex', claude: 'Claude Code' };
const integer = n => n.toLocaleString('en-US');
const usd = n => n == null ? '—' : '$' + n.toFixed(7);
const signed = n => n == null ? '—' : (100 * n).toFixed(1) + '%';
const total = (v, n) => (v.unknown ? '≥' : '') + n;
const saving = v => signed(v.savings) + (v.inconclusive ? ' †' : '');
const row = (...fields) => '| ' + fields.join(' | ') + ' |';

function markdown(data) {
  const charges = [], proof = [], languages = [];
  for (const [agent, label] of Object.entries(clients)) {
    const matched = data.pairs.filter(p => p.agent === agent);
    for (const [arm, name] of Object.entries(names)) {
      const { after: v } = comparison(data, { agent, after: arm, before: arm === 'baseline' ? 'counts' : 'baseline' });
      const known = n => total(v, integer(n));
      const failures = matched.filter(p => !p[arm].pass);
      const failedSpend = failures.length ? comparison({ ...data, pairs: failures },
        { agent, after: arm, before: arm === 'baseline' ? 'counts' : 'baseline' }).after.knownCost : 0;
      charges.push(row(label, name, known(v.calls), known(v.input), known(v.cacheRead), known(v.cacheWrite),
        known(v.output), total(v, usd(v.knownCost)), total(v, usd(failedSpend)), v.limits, v.exits, v.unknown));
      const sourceRatio = n => (v.unknownSources ? '≥' : '') + n + '/' + v.needsSource;
      const fixRatio = n => (v.unknownRepairs ? '≥' : '') + n + '/' + v.repairs;
      proof.push(row(label, name, sourceRatio(v.readFirst),
        sourceRatio(matched.filter(p => p[arm].firstReceived).length), sourceRatio(v.sourceReceived),
        v.documentPasses + '/' + v.needsSource, fixRatio(v.verified), fixRatio(v.executable),
        v.delivered + '/' + v.repairs));
    }
    for (const [before, after] of setups) {
      for (const [language, name] of [['en', 'English'], ['es', 'Spanish'], ['fr', 'French']]) {
        const opts = { agent, language, before, after };
        const v = comparison(data, opts);
        const paired = f => [v.before, v.after].map(f).join(' → ');
        languages.push(row(label, name, names[before] + ' → ' + names[after], v.before.attempts,
          paired(t => t.first), v.lost + ' / ' + v.gained, paired(t => total(t, integer(t.tokens))),
          paired(t => usd(t.costPerSuccess)), saving(v), saving(comparison(data, { ...opts, price: 'full' }))));
      }
    }
  }
  return [
    '# Short native roles in temporary projects',
    '',
    '[Method and limitations](README.md) · [Interactive results](https://dattadhebe.github.io/ape/reporter/workbench-role.html) · [All 288 attempts as CSV](../../../docs/reporter/workbench-role.csv)',
    '',
    'Each setup has 48 sessions per client. One attempt includes every tool turn and internal repair. First and eventual passes coincide. Lost and gained count individual changes on matched tasks.',
    '',
    'Savings compare estimated USD per success with discounted cache reads. Negative savings mean higher cost. Full price removes cache discounts on the same calls. The last column in each workload table compares the two rounds at discounted rates.',
    '',
    'A dash means zero passes or missing usage made the estimate undefined. A ≥ marks a minimum known total. A † flags an inconclusive comparison at that price because a round lacked a defined comparison, the target decision varied between rounds or a usage gap affected the shared cache. Savings alone cannot qualify a setup.',
    '',
    ...setups.flatMap(([before, after]) => [table(data, before, after, names), '']),
    '## What the agent received',
    '',
    '| Client | Setup | Read first | Received first read | Received source | Passed with source | Received passing check | Working fixes | Delivered fixes |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|', ...proof, '',
    'The first four measures cover requests requiring a document. The first action can read it without the response reaching a subsequent model call. A later read or search can also supply the source. The last three measures cover repairs. A passing check must reach the agent after the final save. Working fixes pass 13 executable cases. Delivery also requires the requested receipts and a completed session.',
    '',
    '## Charges including failed attempts',
    '',
    '| Client | Setup | Calls | Fresh | Cached | Written to cache | Output | Estimated total | Of which failed | Limit | Exit | Gaps |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|', ...charges, '',
    'Token categories are disjoint. Failed spend is part of the total. It includes all known work on unsuccessful sessions, including wrong answers and incomplete deliveries. Limit and exit count sessions. Gaps count sessions with incomplete usage records.',
    '',
    '## Results by language',
    '',
    'Each language uses different projects. Language comparisons are descriptive. Use the interactive filters for individual workloads and rounds.',
    '',
    '| Client | Language | Setup | Pairs | Passes | Lost / gained | Tokens | USD per pass | Saved | Full price |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|', ...languages, '',
  ].join('\n');
}

export async function build() {
  const evidence = await source('evidence.json');
  if (sha256(evidence) !== '91dc547ebe8bb9639fc44808b02fea160bc616afd595d78c6ee091649b1e75a4') throw Error('Unexpected public usage records.');
  const result = summarize(await protocol(), JSON.parse(evidence));
  const script = '// Generated by scripts/export-workbench-role.mjs\n' +
    "'use strict';\nconst basic = " + basic.toString() + ';\n' + comparison.toString() +
    '\nconst workbenchStudy = ' + JSON.stringify(result).replaceAll('<', '\\u003c') + ';\n';
  const attempts = csv(result, names, [
    ['needs_source', 'needsSource'], ['read_source_first', 'readFirst'], ['first_read_received', 'firstReceived'],
    ['source_received', 'sourceReceived'], ['final_pass_received', 'verified'],
  ]);
  return { script, attempts, report: markdown(result) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { script, attempts, report } = await build();
  for (const [name, text] of [['../docs/reporter/workbench-role-data.js', script],
    ['../docs/reporter/workbench-role.csv', attempts], ['../eval/agent/workbench-role/results.md', report]]) {
    await writeFile(new URL(name, import.meta.url), text);
  }
}
