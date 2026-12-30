import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { protocol } from './run.mjs';
import { summarize } from './score.mjs';

const usd = x => x === null ? 'undefined' : '$' + x.toFixed(7);
const percent = n => n === null ? 'undefined' : n === 0 ? '0%' :
  (Math.abs(n) * 100).toFixed(2) + '% ' + (n > 0 ? 'less' : 'more');
const count = (a, b, key) => a[key].toLocaleString('en-US') + ' → ' + b[key].toLocaleString('en-US');
const arms = ['baseline', 'nearby'];
const clients = { codex: 'Codex', claude: 'Claude Code' };
const groups = data => [
  ['Both rounds', data.pooled], ...data.rounds.map((view, i) => ['Round ' + (i + 1), view]),
  ...Object.entries(data.languages).map(([key, view]) => [{ en: 'English', es: 'Spanish', fr: 'French', ja: 'Japanese' }[key], view]),
];

function minimum(data, rates) {
  return Object.keys(rates).reduce((v, k) => v + data[k] * rates[k] / 1e6, data.extraCost);
}

function markdown(summary) {
  const lines = [
    '# Test hints after a native edit',
    '',
    '[Protocol and limitations](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/reporter/nearby.html#repairs) · [64 attempts](../../../docs/reporter/native-repairs.csv) · [Per-call counts](evidence.json)',
    '',
    'Read each pair from the original project to the same project with the optional APE hook. Task tokens include fresh input, cache reads and writes, and output for every attempt. The prices are estimates. [Interrupted sessions](continuation.md) count as failed deliveries. Where usage is incomplete, the observed counts are lower bounds. First and eventual success counts coincide. An incomplete bill or zero passes leaves cost per success undefined.',
  ];
  for (const [agent, name] of Object.entries(clients)) {
    const result = summary[agent];
    lines.push('', '## ' + name, '', '**' + result.decision.label + '.** Each round used the same eight repairs. Language slices combine both rounds and cover only two tasks apiece.', '',
      '| Group | Tries each | First passes | Working code | Tokens | Original USD per pass | Hook on USD per pass | Discounted reads | Full price |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const [label, view] of groups(result)) {
      const { baseline: a, nearby: b } = view;
      lines.push('| ' + [label, a.attempts, count(a, b, 'successes'), count(a, b, 'working'), count(a, b, 'tokens'),
        usd(a.costPerSuccess), usd(b.costPerSuccess), percent(view.savings), percent(view.fullSavings)].join(' | ') + ' |');
    }
    const { wins, losses } = result.pooled;
    lines.push('', 'Paired outcomes include ' + wins + ' gained and ' + losses + ' lost successes. A working fix can still miss delivery if the agent stops before seeing a passing check after the final edit.', '',
      '| Setup | Charged calls | Fresh | Cache reads | Cache writes | Output | Known fees | Est. USD on observed usage | Est. total USD | Edits | Hints |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const arm of arms) {
      const v = result.pooled[arm];
      lines.push('| ' + [arm, v.calls, v.input, v.cacheRead, v.cacheWrite, v.output, usd(v.extraCost), usd(minimum(v, summary.rates)), usd(v.cost), v.edits, v.hints].join(' | ') + ' |');
    }
    lines.push('', '| Setup | Completed | Exit | Limit | Invalid | Incomplete usage | Verified after edit | Correct delivery |',
      '|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const arm of arms) {
      const v = result.pooled[arm];
      const { complete, exit, limit, invalid, unmetered } = v.statuses;
      lines.push('| ' + [arm, complete, exit, limit, invalid, unmetered, v.verified, v.successes].join(' | ') + ' |');
    }
  }
  lines.push('', 'Verification checks only the three public cases. Working code must also pass the eight hidden checks. Both are required along with a completed response. A hint can appear more than once per task. No failures or internal corrections were removed.', '');
  return lines.join('\n');
}

function csv(rows) {
  const fields = ['agent', 'arm', 'repeat', 'id', 'language', 'status', 'working', 'verified', 'edits', 'hints'];
  const units = ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'];
  const output = [[...fields, 'success', 'meteredCalls', ...units].join(',')];
  for (const r of rows) {
    const pass = r.status === 'complete' && r.working && r.verified;
    output.push([...fields.map(f => r[f]), pass, r.calls.length,
      ...units.map(k => r.calls.reduce((sum, call) => sum + call[k], 0))].join(','));
  }
  return output.join('\n') + '\n';
}

export async function artifacts(evidence) {
  const { planHash, plan } = await protocol();
  assert.deepEqual(Object.keys(evidence).sort(), ['planHash', 'rows']);
  assert.equal(evidence.planHash, planHash);
  const summary = summarize(evidence.rows);
  for (const r of evidence.rows) {
    assert.ok(r.calls.length <= plan.limit && r.calls.every(c => c.extraCost === 0 &&
      c.output > 0 && c.input + c.cacheRead + c.cacheWrite > 0));
    assert.ok(!r.verified && !r.working || r.edits > 0);
  }
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(summary)],
    ['../../../docs/reporter/native-repairs.csv', csv(evidence.rows)],
    ['../../../docs/reporter/native-repairs-data.js', 'window.apeRepairs = ' + JSON.stringify(summary) + ';\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const localRun = process.argv[2] === '--local';
  if (!localRun && process.argv.length !== 2) throw Error('Use --local for a finished collection.');
  const path = localRun ? join(local, 'nearby-evidence.json') : new URL('evidence.json', import.meta.url);
  const files = await artifacts(JSON.parse(await readFile(path, 'utf8')));
  for (const [file, data] of files) await writeFile(new URL(file, import.meta.url), data);
  console.log('Rebuilt', files.size, 'files from 64 paired repair attempts.');
}
