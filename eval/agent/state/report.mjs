import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { runtimeDigest } from '../../../profiles/semantic-state.mjs';
import { primary, extra, protocol, profile, source, arms } from './panel.mjs';
import { publicRows } from './run.mjs';
import { validation } from './intent.mjs';
import { breakdown, labels, decision, reasons, cost, savings, languages, validRow } from '../../../docs/state/metrics.mjs';

const header = 'agent,round,arm,id,status,changed,passed,matched,input,cacheRead,cacheWrite,output,extraCost';
const fields = header.split(',');
const serialize = rows => header + '\n' + rows.map(r => fields.map(f => r[f]).join(',')).join('\n') + '\n';
const number = n => n === '' ? null : Number(n);
export function parse(csv) {
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines.shift(), header);
  const rows = lines.map(line => {
    const [agent, round, arm, id, status, changed, passed, matched, input, cacheRead, cacheWrite, output, extraCost] = line.split(',');
    return { agent, round: Number(round), arm, id, status, changed: changed === 'true', passed: passed === 'true',
      matched: matched === 'true', input: number(input), cacheRead: number(cacheRead), cacheWrite: number(cacheWrite),
      output: number(output), extraCost: number(extraCost) };
  });
  assert.equal(serialize(rows), csv, 'Unexpected CSV or missing charge');
  return rows;
}

export function validate(studies, rows) {
  const expected = studies.flatMap(s => s.blocks.flatMap(b => b.order.map(t => [b, t])));
  assert.equal(expected.length, 240);
  assert.equal(rows.length, expected.length);
  for (const [i, row] of rows.entries()) {
    const [b, t] = expected[i];
    assert.ok(validRow(row), 'Invalid state attempt ' + (i + 1));
    assert.deepEqual([row.agent, row.round, row.arm, row.id, row.changed],
      [b.agent, b.round, b.arm, t.id, t.changed && b.arm === 'compact']);
  }
  return rows;
}

export async function published() {
  const studies = await Promise.all([protocol(primary), protocol(extra)]);
  const rows = validate(studies, parse(await source('attempts.csv')));
  const [s] = studies;
  const instructions = s.tasks.map(t => t.instruction);
  return { rows, agents: s.plan.agents, intent: await validation(), controls: 16, broadUnsafe: s.unsafe, unsafe: s.boundUnsafe,
    selected: s.tasks.filter(t => t.changed).length, plan: s.planHash, profiles: Object.fromEntries(
      primary.map(agent => [agent, profile(s.plan, agent, instructions)])) };
}

const count = n => n.toLocaleString('en-US');
const unitPrice = (arm, price) => !arm.success ? 'Undefined' : arm.missing ? 'Unknown' : '$' + cost(arm, price).toFixed(7);
export const pct = n => n === null ? 'Undefined' : n === 0 ? 'Same' :
  (100 * Math.abs(n)).toFixed(2) + '% ' + (n > 0 ? 'lower' : 'higher');
const passes = a => a.first + '/' + a.attempts;
export function overview(data) {
  return Object.entries(labels).map(([agent, name]) => {
    const stats = breakdown(data.rows, agent);
    const { original: a, compact: c } = stats;
    const prices = ['discounted', 'full'].map(p => stats.matched ? pct(savings(a, c, p)) : 'Inconclusive');
    return '| ' + [name, passes(a) + ' → ' + passes(c),
      [a, c].map(r => (r.missing ? '≥ ' : '') + count(r.tokens)).join(' → '),
      [a, c].map(r => unitPrice(r, 'discounted')).join(' → '), ...prices].join(' | ') + ' |';
  }).join('\n');
}

export function report(data) {
  const lines = ['# Which tests are still failing?', '',
    '[Interactive comparison](https://dattadhebe.github.io/ape/state/) · [Method](README.md) · [Attempt data](attempts.csv)', '',
    'Each percentage compares estimated cost per success. Every row uses local Qwen3 4B Instruct. Compare each client with itself. Counts include failed replies, with one attempt per task and no retries.', '',
    '| Client | First passes | Total tokens | Cost per pass at 10% reads | Change at 10% | Change at full price |',
    '|---|---:|---:|---:|---:|---:|', overview(data), '',
    'The overview compares the original project to APE with state selection. Below, the middle setup isolates the guide. Original, installed and compact are three independent calls. The last two columns show savings or increases from the original. A zero-pass result has no unit price. A missing charge makes spending unknown. An unmatched comparison is inconclusive.', '',
    '## Decisions', ''];
  const price = (a, p) => a[p] == null ? 'Unknown' : '$' + (a[p]/20e6).toFixed(7);
  for (const [agent, title] of Object.entries(labels)) {
    const outcome = decision(data, agent);
    const { vsOriginal: a, vsInstalled: b } = breakdown(data.rows, agent);
    lines.push('- **' + title + '** ' + reasons[outcome.reason] +
      (outcome.against ? ' The comparison uses the ' + outcome.against + ' setup.' : '') +
      ' Against original, ' + a.gained + ' gained and ' + a.lost + ' lost. Against installed, ' +
      b.gained + ' gained and ' + b.lost + ' lost.');
  }
  for (const [agent, title] of Object.entries(labels)) {
    lines.push('', '## ' + title, '', 'Two rounds of eight requests. Each language has two histories in each round.', '',
      '| Slice | Setup | Passed | Fresh / read / write / output | Tokens | Spend at 10% | Cost per pass at 10% | Full cost per pass | Change at 10% | Change at full |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const lang of ['', ...languages]) for (const round of [0,1,2]) {
      const stats = breakdown(data.rows, agent, round, lang);
      const label = (lang || 'All') + (round ? ' · R' + round : '');
      for (const arm of arms) {
        const a = stats[arm];
        const change = p => arm === 'original' ? '—' : stats.matched ? pct(savings(stats.original, a, p)) : 'Inconclusive';
        lines.push('| ' + [label, arm, passes(a), [a.input,a.cacheRead,a.cacheWrite,a.output].map(count).join(' / '),
          (a.missing ? '≥ ' : '') + count(a.tokens), price(a, 'discounted'), unitPrice(a, 'discounted'),
          unitPrice(a, 'full'), change('discounted'), change('full')].join(' | ') + ' |');
      }
    }
  }
  return lines.join('\n') + '\n';
}

// Use the exact same aggregate and comparison code in the site and launcher.
// Include public usage, reviewed phrases and aggregate checks without raw sessions.
export function binding(data) {
  const { agents, ...rest } = data;
  return JSON.stringify({ ...rest, rows: data.rows.filter(r => primary.includes(r.agent)) }) + '\n';
}
export async function files(data) {
  const prefix = '// Generated from the public test-state attempt table. No responses or session logs.\n';
  return {
    'results.md': report(data),
    '../../../docs/state/study.mjs': prefix + 'export default ' + JSON.stringify(data) + ';\n',
    '../../../docs/state/training.mjs': '// From the public classifier training examples.\nexport default ' +
      JSON.stringify(JSON.parse(await source('training.json'))) + ';\n',
    '../../../profiles/state-results.json': binding(data),
    '../../../docs/state/sample.mjs': prefix + 'export default ' + JSON.stringify(JSON.parse(await source('cases.json'))[0]) + ';\n',
  };
}

async function main(mode) {
  if (mode === '--write') {
    const studies = await Promise.all([protocol(primary), protocol(extra)]);
    const rows = validate(studies, (await Promise.all(studies.map(publicRows))).flat());
    await writeFile(new URL('attempts.csv',import.meta.url), serialize(rows));
  } else assert.equal(mode, '--check');
  const data = await published();
  for (const [file, body] of Object.entries(await files(data))) {
    if (mode === '--write') await writeFile(new URL(file,import.meta.url), body);
    else assert.ok(await source(file) === body, 'Stale output ' + file);
  }
  console.log(overview(data));
  console.log('Runtime and evidence', await runtimeDigest());
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(process.argv[2]);
