import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { readText } from '../../run.mjs';
import { metered } from '../../../docs/row-hook/coverage.mjs';
import { ledger, setup } from './run.mjs';
import { fromLedger, verify, recovered } from './verify.mjs';
import { summaries } from './account.mjs';

const source = name => new URL(name, import.meta.url);
const client = { codex: 'Codex', claude: 'Claude Code' };
const arm = { learn: 'Learn', baseline: 'Original', adaptive: 'Adaptive' };
const group = n => n.toLocaleString('en-US');
const money = n => n === null ? 'Unknown' : '$' + n.toFixed(8);
const unit = (r, value) => r.passed ? money(value) : 'Undefined';
const line = cells => '| ' + cells.join(' | ') + ' |';
const label = r => [client[r.agent], arm[r.arm], r.round || 'Both'].join(' · ');

function markdown(evidence) {
  const { rows, learned } = evidence;
  const counts = metered(rows);
  const stats = summaries(rows);
  const pairs = rows.filter(r => r.arm === 'adaptive');
  const wins = recovered(rows);
  const lines = [
    '# Repeated tool errors and one larger output allowance', '',
    '[Protocol](plan.json) · [Public counters](evidence.json) · [CSV](../../../docs/scope/headroom.csv) · [Methods](README.md)', '',
    'This diagnostic used three retired repair tasks. It leaves all charges in the [original comparison](../clubs/results.md#missing-charges) unchanged.', '',
    rows.length + ' fresh sessions issued ' + (counts.measured + counts.missing) + ' model calls. ' +
      counts.measured + ' returned counters and ' + counts.missing + ' had unknown usage. ' +
      learned + ' request prefixes qualified after the two learning rounds.', '',
    learned ? 'The adaptive setup changed ' + pairs.filter(r => r.active).length + ' of ' + pairs.length +
      ' attempts. The two setups reached the same qualifying input in ' + pairs.filter(r => r.prefixMatched).length +
      ' pairs. The higher allowance returned a charge where the original call lacked one in ' + wins.length +
      ' pairs. Of those, ' + wins.filter(r => r.passed).length + ' finished with a verified repair.' :
      'No prefix qualified, so the study stopped before comparisons. No adaptive benefit was measured.', '',
    '## Results by client and round', '',
    'Each setup gets one attempt per request in each round. No separate retries were allowed, so first and eventual passes coincide. Tokens and spend below cover measured calls only. Every failed attempt remains in the denominator for accuracy. Unknown calls leave total spend unknown.', '',
    '| Client · setup · round | Passed | Changed | Metered | Missing | Known tokens | Known spend | Known failed spend | Setup share | USD per pass |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...stats.map(r => line([label(r), r.passed + '/' + r.attempts, r.active, r.measured, r.missing, group(r.tokens),
      money(r.spend), money(r.failedSpend), money(r.setup), unit(r, r.unit)])), '',
    'Each agent’s adaptive setup uses its own two learning rounds. Charge that one-time setup over 200 future attempts. Do not add the learning rows again. Learning and original unit costs use their own calls alone. A missing learning charge prevents pricing the corresponding adaptive unit cost. Zero passes leave unit cost undefined.', '',
    'Per million tokens, the estimates use $1 for fresh input, $4 for output, $1.25 for cache writes and $0.10 for reads. The next table prices reads at $1. There was no provider bill. All available tool-turn charges count. The tools themselves and local matching have zero provider fees. Grading, probes, hardware, time and electricity are excluded.', '',
    '### Full-price cache reads', '',
    '| Client · setup · round | Known spend | Known failed spend | Setup share | USD per pass |',
    '|---|---:|---:|---:|---:|---:|',
    ...stats.map(r => line([label(r), money(r.fullSpend), money(r.failedFullSpend), money(r.fullSetup), unit(r, r.fullUnit)])), '',
  ];
  if (pairs.length) {
    lines.push('## Matched attempts', '',
      'The opening column compares all initial content. A matching prefix requires both setups to reach the learned step with the same inputs through that point. A dash means the step was never reached in that setup. A question mark means the step lacked a final charge.', '',
      '| Client | Repair | Round | Opening matched | Prefix matched | Output tokens at learned step, original → adaptive | Pass, original → adaptive |',
      '|---|---|---:|---|---|---|---|');
    const at = r => !r.eligibleAt ? '—' : r.calls[r.eligibleAt - 1]?.output ?? '?';
    for (const b of pairs) {
      const a = rows.find(t => t.arm === 'baseline' && t.agent === b.agent && t.id === b.id && t.round === b.round);
      lines.push(line([client[b.agent], b.id, b.round, b.matched ? 'Yes' : 'No',
        b.prefixMatched ? 'Yes' : a.eligibleAt || b.eligibleAt ? 'No' : '—',
        at(a) + ' → ' + at(b), Number(a.passed) + ' → ' + Number(b.passed)]));
    }
    lines.push('');
  }
  lines.push('## Session outcomes', '',
    'A working file passes all ten tests. Verification requires a successful public check after the last save. Both and a delivered reply are required for a pass. The observed status describes the session, independently of grading.', '',
    '| Client · setup · round | Repair | Status | Working file | Verified | Passed | Known tokens | Known spend | Missing |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|');
  for (const r of rows) {
    const m = metered([r]);
    lines.push(line([label(r), r.id, r.failure || r.status, +r.working, +r.verified, +r.passed,
      group(m.tokens), money(m.spend), m.missing]));
  }
  return lines.join('\n') + '\n';
}

function csv(rows) {
  const names = ['agent','id','arm','round','status','failure','repeated','eligibleAt','active','matched',
    'prefixMatched','edited','working','verified','passed'];
  const lines = [[...names,'measured','missing','input','cacheRead','cacheWrite','output','knownTokens',
    'knownSpend','knownFullSpend','tokens','spend','fullSpend'].join(',')];
  for (const r of rows) {
    const m = metered([r]);
    const values = [m.tokens, m.spend.toFixed(8), m.fullSpend.toFixed(8)];
    lines.push([...names.map(k => r[k]), m.measured, m.missing, m.input, m.read, m.write, m.output,
      ...values, ...(m.missing ? ['', '', ''] : values)].join(','));
  }
  return lines.join('\n') + '\n';
}

export function artifacts(study, evidence) {
  verify(study, evidence);
  return new Map([
    ['evidence.json', JSON.stringify(evidence, null, 2) + '\n'],
    ['results.md', markdown(evidence)],
    ['../../../docs/scope/headroom.csv', csv(evidence.rows)],
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  assert.ok(['--local','--check'].includes(mode));
  const study = await setup();
  const evidence = mode === '--local' ? fromLedger(study, (await readText(ledger)).trim().split('\n').map(JSON.parse)) :
    JSON.parse(await readText(source('evidence.json')));
  for (const [name, text] of artifacts(study, evidence)) {
    if (mode === '--check') assert.equal(await readText(source(name)), text, 'Stale ' + name);
    else await writeFile(source(name), text);
  }
  console.log(mode === '--check' ? 'Verified' : 'Generated', evidence.rows.length, 'public repair attempts.');
}
