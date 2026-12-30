import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { local } from '../collect.mjs';
import { protocol, schedule, summarize } from './panel.mjs';

const usd = n => n === null ? 'undefined' : '$' + n.toFixed(7);
const pct = n => n === null ? 'undefined' : n === 0 ? '0%' :
  (100 * Math.abs(n)).toFixed(2) + '% ' + (n > 0 ? 'less' : 'more');
const clients = { codex: 'Codex', claude: 'Claude Code' };
const languages = { en: 'English', es: 'Spanish', fr: 'French', ja: 'Japanese' };
const change = (v, k) => [v.baseline[k], v.local[k]].map(x => x.toLocaleString('en-US')).join(' → ');
const arms = ['baseline', 'local'];

function markdown(summary) {
  const lines = [
    '# Repeated record lookups',
    '',
    '[Method and limitations](README.md) · [Interactive comparison](https://dattadhebe.github.io/ape/fields/#repeat-lookup) · [CSV](../../../docs/fields/known-query.csv) · [Per-call usage](evidence.json)',
    '',
    'Read each pair as client alone → APE with fallback to the same client. The owner approved one example per project. Half the test requests kept that wording with a different ID. Other requests changed the wording or requested fields. The full set decides the result. Subsets describe where calls went. Each language has one distinct project.',
    '',
    'A pass requires a source read and one raw JSON object containing exactly the requested keys and typed values. A local hit uses no model calls. First and eventual successes coincide because every request gets one attempt. All counts include failures. Money values are estimates in USD. Unknown charges or zero passes make cost per correct answer undefined. A missing meter also turns usage totals into lower bounds.',
  ];
  function table(names, rows) {
    lines.push('', '| ' + names.join(' | ') + ' |', '|---|' + '---:|'.repeat(names.length - 1));
    for (const row of rows) lines.push('| ' + row.join(' | ') + ' |');
  }
  for (const [agent, name] of Object.entries(clients)) {
    const result = summary[agent];
    const { pooled, variation, decision } = result;
    const parts = [['All', pooled], ...result.rounds.map((v, i) => ['Round ' + (i + 1), v]),
      ['Same wording', result.direct], ['Changed request', result.fallback],
      ...Object.entries(languages).map(([key, language]) => [language, result.languages[key]])];
    lines.push('', '## ' + name, '',
      '**' + decision.label + '.** ' + pooled.matched + ' matched pairs. ' + pooled.wins +
      ' gained passes and ' + pooled.losses + ' lost passes. The owner-approved path answered ' + pooled.local.direct +
      ' locally with ' + pooled.local.incorrectDirect + ' incorrect answers.');
    table(['Group', 'Tries each', 'Source seen', 'Correct', 'Gained', 'Lost', 'Model calls', 'Known tokens'],
      parts.map(([group, v]) => [group, v.baseline.attempts, change(v, 'source'), change(v, 'successes'),
        v.wins, v.losses, change(v, 'calls'), change(v, 'tokens')]));
    lines.push('', '### Cost per correct extraction', '',
      'Each estimate divides all spend by correct answers. A zero in the local column means the host answered the entire group without paid calls. Rates per million tokens are $1 fresh, $4 generated, $1.25 cache write and either $0.10 or $1 cache read. Setup over 200 uses and local tools have no provider fees.');
    table(['Group', 'Baseline', 'With APE', 'Change', 'Baseline, full reads', 'APE, full reads', 'Change, full reads'],
      parts.map(([label, v]) => [label, usd(v.baseline.costPerSuccess), usd(v.local.costPerSuccess), pct(v.savings),
        usd(v.baseline.fullCostPerSuccess), usd(v.local.fullCostPerSuccess), pct(v.fullSavings)]));
    lines.push('', '### Metered usage and failures');
    table(['Setup', 'Fresh input', 'Cache read', 'Cache write', 'Generated', 'Known USD', 'Known USD, full reads'],
      arms.map(key => {
        const v = pooled[key];
        return [key, v.input, v.cacheRead, v.cacheWrite, v.output, usd(v.knownCost), usd(v.knownFullCost)];
      }));
    table(['Setup', 'Complete', 'Exit', 'Limit', 'Unknown usage', 'Failed', 'Success changed between repeats'],
      arms.map(key => {
        const v = pooled[key], s = v.statuses;
        return [key, s.complete, s.exit, s.limit, s.unmetered, v.attempts - v.successes,
          variation[key].successChanged + '/' + variation[key].pairs];
      }));
  }
  return lines.join('\n') + '\n';
}

function csv(rows) {
  const fields = ['agent', 'repeat', 'arm', 'id', 'language', 'matched', 'direct', 'status', 'source', 'passed'];
  const units = ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost'];
  return [[...fields, 'meteredCalls', ...units].join(','), ...rows.map(r => [
    ...fields.map(k => r[k]), r.calls.length, ...units.map(k => r.calls.reduce((n, c) => n + c[k], 0)),
  ].join(','))].join('\n') + '\n';
}

export async function artifacts(evidence) {
  const study = await protocol();
  assert.deepEqual(Object.keys(evidence).sort(), ['planHash', 'rows']);
  assert.equal(evidence.planHash, study.planHash);
  const summary = summarize(evidence.rows);
  const ordered = study.blocks.flatMap(b => b.projects.flatMap(proj =>
    schedule(b, proj).map(item => [b.agent, b.repeat, b.arm, item.id])));
  assert.deepEqual(evidence.rows.map(r => [r.agent, r.repeat, r.arm, r.id]), ordered);
  const samples = study.items.map(({ project, cases }) => ({
    language: project.language, file: project.file, data: project.rows, example: project.example,
    requests: cases.map(c => c.request),
  }));
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(summary)],
    ['../../../docs/fields/known-query.csv', csv(evidence.rows)],
    ['../../../docs/fields/known-query-data.mjs', 'export default ' + JSON.stringify({ samples, summary }) + ';\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const localRun = process.argv[2] === '--local';
  if (!localRun && process.argv.length !== 2) throw Error('Use --local for a completed local run.');
  const name = localRun ? join(local, 'known-query-evidence.json') : new URL('evidence.json', import.meta.url);
  const files = await artifacts(JSON.parse(await readFile(name, 'utf8')));
  for (const [file, data] of files) await writeFile(new URL(file, import.meta.url), data);
  console.log('Verified 128 starts and wrote', files.size, 'files.');
}
