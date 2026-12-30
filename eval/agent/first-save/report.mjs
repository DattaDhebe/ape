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
const arms = ['baseline', 'guide'];
const clients = { codex: 'Codex', claude: 'Claude Code' };
const groups = data => [
  ['Both rounds', data.pooled], ...data.rounds.map((view, i) => ['Round ' + (i + 1), view]),
  ...Object.entries(data.languages).map(([key, view]) => [{ en: 'English', es: 'Spanish', fr: 'French', ja: 'Japanese' }[key], view]),
];

// Diagnostics only. No new exclusions or changes to the frozen score.
// A check action is a model request. It need not have run successfully.
function breakdown(summary, rows) {
  const { rates } = summary;
  const spend = calls => calls.reduce((n, c) => n + c.extraCost +
    Object.keys(rates).reduce((amount, key) => amount + rates[key] * c[key], 0) / 1e6, 0);
  function group(agent, arm) {
    const sessions = rows.filter(r => r.agent === agent && r.arm === arm);
    const failures = sessions.filter(r => !(r.status === 'complete' && r.working && r.verified));
    const before = sessions.flatMap(r => r.calls.filter((c, i) =>
      c.action === 'check' && (!r.firstSave || i + 1 < r.firstSave)));
    const failedCost = spend(failures.flatMap(r => r.calls));
    const total = summary[agent].pooled[arm].cost;
    return { failedCost, failedShare: total ? failedCost / total : null, preChecks: before.length,
      preCost: spend(before) };
  }
  return Object.fromEntries(Object.keys(clients).map(agent => [agent,
    Object.fromEntries(arms.map(arm => [arm, group(agent, arm)]))]));
}

function markdown(summary, diagnostics) {
  const lines = [
    '# From first save to verified delivery',
    '',
    '[Protocol and limitations](README.md) · [Replay a pair](https://dattadhebe.github.io/ape/reporter/nearby.html#first-save) · [32 attempts as CSV](../../../docs/reporter/first-save.csv) · [Per-call usage](evidence.json)',
    '',
    'Read each pair as original → editor guide. Four repairs, each attempted twice in a fresh session per setup. Each language has one distinct task. The same 11 checks grade the first and final saved file after the client exits. No save fails both grades. Delivery also requires a completed response and a passing project check received after the last change. Each session counts once, so first-attempt accuracy and eventual success coincide.',
    '',
    'Tokens include every known input, cache read, cache write and output, including failures. Money values are estimates in USD. Totals with missing usage are lower bounds. Incomplete usage or zero deliveries leaves cost per delivery undefined. Savings compare the cost per delivery at each cache price. Unmatched openings or inconsistent rounds disqualify a target claim.',
  ];
  function table(head, rows) {
    lines.push('', '| ' + head.join(' | ') + ' |', '|---|' + '---:|'.repeat(head.length - 1));
    for (const values of rows) lines.push('| ' + values.join(' | ') + ' |');
  }
  for (const [agent, name] of Object.entries(clients)) {
    const data = summary[agent], { pooled, variation } = data;
    const each = keys => arms.map(arm => [arm, ...keys.map(k => pooled[arm][k])]);
    lines.push('', '## ' + name, '',
      '**' + data.decision.label + '.** ' + pooled.matched + ' of 8 pairs had matching opening inputs. The guide gained ' +
      pooled.wins + ' deliveries and lost ' + pooled.losses + '.');
    table(['Group', 'Attempts each', 'Saved', 'First fix passed', 'Final fix passed', 'Delivered', 'Known tokens'],
      groups(data).map(([group, { baseline: a, guide: b }]) => [group, a.attempts,
        ...['saved', 'firstWorking', 'working', 'successes', 'tokens'].map(k => count(a, b, k))]));
    lines.push('', '### Estimated cost per delivery', '',
      'Each price includes all failed attempts. Both setups have zero paid setup calls and zero tool charges. Setup is allocated over 200 uses.');
    table(['Group', 'Original', 'Guide', 'Discounted reads', 'Original, full price', 'Guide, full price', 'Full-price reads'],
      groups(data).map(([label, v]) => [label, usd(v.baseline.costPerSuccess), usd(v.guide.costPerSuccess), percent(v.savings),
        usd(v.baseline.fullCostPerSuccess), usd(v.guide.fullCostPerSuccess), percent(v.fullSavings)]));
    table(['Setup', 'Forwarded', 'Metered', 'Refused locally', 'Fresh', 'Read', 'Write', 'Output', 'Known USD', 'Known USD, full'],
      arms.map(k => {
        const v = pooled[k];
        return [k, v.forwarded, v.calls, v.rejected, v.input, v.cacheRead, v.cacheWrite, v.output,
          usd(v.knownCost), usd(v.knownFullCost)];
      }));
    lines.push('', '### Where sessions changed', '',
      'Reads count sessions with the complete result in a forwarded request. Both before save includes sessions that read both files but never saved. An editor call can fail to change the source. Recovery and regression compare the first saved grade with the final one within a session.');
    table(['Setup', 'Source read', 'Test read', 'Both before save', 'Guide shown', 'Editor calls', 'Saved changes', 'Sessions with revisions'],
      each(['sourceReads', 'testReads', 'pairedReads', 'cues', 'editCalls', 'edits', 'revised']));
    table(['Setup', 'No save', 'Recovered', 'Regressed', 'Passing check received', 'Delivered'],
      each(['noSave', 'recovered', 'regressed', 'verified', 'successes']));
    table(['Setup', 'Completed', 'Exit', 'Limit', 'Invalid', 'Missing usage'],
      arms.map(k => [k, ...['complete', 'exit', 'limit', 'invalid', 'unmetered'].map(s => pooled[k].statuses[s])]));
    lines.push('', '### Spend on failed attempts', '',
      'These descriptive subsets overlap. Never add them to the totals. Costs use observed usage and discounted cache reads. Pre-save checks count model calls requesting just the check tool before a first save, including sessions without a save. They can include unsuccessful requests.');
    table(['Setup', 'Known USD on failures', 'Share of spend', 'Pre-save checks', 'USD on these calls'],
      arms.map(k => {
        const v = diagnostics[agent][k];
        return [k, usd(v.failedCost), v.failedShare === null ? 'undefined' : (v.failedShare * 100).toFixed(1) + '%',
          v.preChecks, usd(v.preCost)];
      }));
    lines.push('', '### Variation with the same setup', '',
      'Each difference counts tasks whose outcome changed between rounds. Task order and cache history also changed. The final two columns restrict the comparison to tasks saved in both rounds.');
    table(['Setup', 'Tasks', 'Save differed', 'First grade differed', 'Final grade differed', 'Delivery differed', 'Saved twice', 'First differed among these', 'Final differed among these'],
      arms.map(k => [k, ...['pairs', 'savedChanged', 'firstChanged', 'workingChanged', 'successChanged', 'bothSaved',
        'firstChangedWhenBothSaved', 'workingChangedWhenBothSaved'].map(field => variation[k][field])]));
  }
  return lines.join('\n') + '\n';
}

function csv(rows) {
  const fields = ['agent', 'arm', 'repeat', 'id', 'language', 'status', 'matched', 'sourceRead', 'testRead', 'cue', 'editCalls', 'edits',
    'firstSave', 'firstWorking', 'working', 'verified', 'forwarded', 'rejected'];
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
  const { planHash, plan, blocks } = await protocol();
  assert.deepEqual(Object.keys(evidence).sort(), ['planHash', 'rows']);
  assert.equal(evidence.planHash, planHash);
  const summary = summarize(evidence.rows);
  const order = blocks.flatMap(b => b.schedule.map(item => [b.agent, b.repeat, b.arm, item.id]));
  assert.deepEqual(evidence.rows.map(r => [r.agent, r.repeat, r.arm, r.id]), order);
  for (const r of evidence.rows) {
    assert.ok(r.calls.length <= plan.limit && r.calls.every(c => c.extraCost === 0 &&
      c.output > 0 && c.input + c.cacheRead + c.cacheWrite > 0));
    assert.ok(!r.verified && !r.working || r.edits > 0);
  }
  const diagnostics = breakdown(summary, evidence.rows);
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(summary, diagnostics)],
    ['../../../docs/reporter/first-save.csv', csv(evidence.rows)],
    ['../../../docs/reporter/first-save-data.js', 'window.apeFirstSave = ' + JSON.stringify({ summary, diagnostics, rows: evidence.rows }) + ';\n'],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const localRun = process.argv[2] === '--local';
  if (!localRun && process.argv.length !== 2) throw Error('Use --local for a finished collection.');
  const path = localRun ? join(local, 'first-save-evidence.json') : new URL('evidence.json', import.meta.url);
  const files = await artifacts(JSON.parse(await readFile(path, 'utf8')));
  for (const [file, data] of files) await writeFile(new URL(file, import.meta.url), data);
  console.log('Rebuilt', files.size, 'files from 32 repair attempts.');
}
