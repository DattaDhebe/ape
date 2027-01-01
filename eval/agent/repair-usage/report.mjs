import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readText } from '../../run.mjs';
import { categories } from '../checked/diagnose.mjs';
import { ledger, setup } from './run.mjs';
import { allowance } from './measure.mjs';
import { metered } from '../../../docs/row-hook/coverage.mjs';
import original from '../../../docs/row-hook/data.mjs';

const failures = [...categories, 'timeout', 'http', 'transport'];
const tools = ['list_files', 'read_file', 'search', 'write_file', 'check', 'invalid'];
const fields = ['status', 'missing', 'calls', 'working', 'verified', 'passed', 'tools'];
const keys = (value, names) => assert.deepEqual(Object.keys(value).sort(), [...names].sort());
const source = name => new URL(name, import.meta.url);

// Strip local opening digests. Pair only the two allowances for the same
// client, task and round. All public shapes are checked before writing.
export function fromLedger(study, records) {
  const take = () => records.shift();
  assert.deepEqual(take(), { version: study.version });
  const trials = study.schedule.map(block => {
    assert.deepEqual(take(), { started: block });
    const charges = [];
    let missing = null;
    while (records[0]?.dispatch) {
      const turn = charges.length + 1;
      assert.deepEqual(take(), { dispatch: turn, budget: allowance(turn, block.cap) });
      if (records[0]?.missing) {
        missing = take().missing;
        break;
      }
      charges.push(take().charge);
    }
    const { row } = take();
    keys(row, ['first', ...fields]);
    assert.match(row.first, /^[0-9a-f]{64}$/);
    assert.deepEqual(charges, row.calls);
    assert.equal(missing, row.missing);
    return { ...block, ...row };
  });
  assert.deepEqual(take(), { complete: study.version });
  assert.equal(records.length, 0);
  const rows = trials.map(({ first, ...r }) => {
    const other = trials.find(t => t.agent === r.agent && t.id === r.id && t.round === r.round && t.cap !== r.cap);
    return { ...r, matched: first === other.first };
  });
  const result = { version: study.version, rows };
  verify(study, result);
  return result;
}

export function verify(study, evidence) {
  keys(evidence, ['version', 'rows']);
  assert.equal(evidence.version, study.version);
  const { rows } = evidence;
  assert.ok(Array.isArray(rows) && rows.length === study.schedule.length);
  for (const [i, r] of rows.entries()) {
    const block = study.schedule[i];
    keys(r, [...Object.keys(block), ...fields, 'matched']);
    for (const [k, v] of Object.entries(block)) assert.equal(r[k], v);
    assert.ok(['limit', 'invalid', 'exit', 'unmetered', 'complete'].includes(r.status));
    assert.ok(r.status === 'unmetered' ? failures.includes(r.missing) : r.missing === null);
    const count = r.calls.length + Number(!!r.missing);
    assert.ok(Array.isArray(r.calls) && count > 0 && count <= 6);
    for (const [j, c] of r.calls.entries()) {
      keys(c, ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost']);
      assert.ok(Object.values(c).every(n => Number.isSafeInteger(n) && n >= 0));
      assert.ok(!c.extraCost && c.output && c.input + c.cacheRead + c.cacheWrite);
      if (c.output >= allowance(j + 1, r.cap) || c.output + c.input + c.cacheRead + c.cacheWrite >= study.plan.context) {
        assert.ok(j + 1 === count && r.status === 'limit');
      }
    }
    assert.ok(Array.isArray(r.tools));
    let edited = false, checked = false;
    for (const t of r.tools) {
      keys(t, ['tool', 'ok']);
      assert.ok(tools.includes(t.tool) && typeof t.ok === 'boolean' && !(t.tool === 'invalid' && t.ok));
      if (t.tool === 'write_file' && t.ok) { edited = true; checked = false; }
      if (t.tool === 'check' && t.ok && edited) checked = true;
    }
    assert.equal(typeof r.matched, 'boolean');
    assert.equal(typeof r.working, 'boolean');
    assert.ok(!r.working || edited);
    assert.equal(r.verified, checked);
    assert.equal(r.passed, r.status === 'complete' && checked && r.working);
    const other = rows.find(t => t.id === r.id && t.agent === r.agent && t.round === r.round && t.cap !== r.cap);
    assert.equal(other.matched, r.matched);
  }
}

const route = r => r.tools.slice(0, 2).map(t => t.tool + (t.ok ? '' : ' failed')).join(' → ');
const outputs = r => r.calls.slice(0, 2).map(c => c.output).join(' / ');
const third = r => r.calls[2]?.output ?? (r.missing && r.calls.length === 2 ? r.missing : 'No call');
const titles = { claude: 'Claude Code', codex: 'Codex' };

// A larger limit alone is insufficient. Check the direction, exact failure,
// matched openings, prior tool path, and that the new call used the headroom.
export function reproduced(before, after) {
  return before.agent === after.agent && before.id === after.id && before.round === after.round &&
    before.cap === 512 && after.cap === 2048 && before.matched && after.matched &&
    route(before) === 'list_files → read_file' && route(after) === route(before) &&
    third(before) === 'tool-json' && third(after) > 512 && third(after) < 2048;
}

export function report(study, data) {
  verify(study, data);
  const { rows } = data;
  const known = metered(rows);
  const lines = [
    '# Does the third call need more room?', '',
    '[Diagnostic design](plan.json) · [All charge records](evidence.json) · [Original study](../row-hook/results.md)', '',
    'These are separate development runs on two retired repair tasks. Every session started cold. Only the third call could use the extra output allowance. All other calls kept the 512-token cap. Neither setup installed a hook.', '',
    'The new sessions issued ' + (known.measured + known.missing) + ' calls. ' + known.measured +
      ' had final counters covering ' + known.tokens.toLocaleString('en-US') + ' tokens. ' +
      rows.filter(r => r.passed).length + ' of 16 sessions delivered verified repairs. No original charge was replaced.', '',
    '| Client | Task | Round | Openings | Third output at 512 | Third output at 2,048 | Reproduced in pair |',
    '|---|---|---:|---|---:|---:|---|',
  ];
  for (const r of rows.filter(r => r.cap === 512)) {
    const h = rows.find(t => t.agent === r.agent && t.round === r.round && t.id === r.id && t.cap === 2048);
    lines.push('| ' + [titles[r.agent], r.id, r.round, r.matched ? 'Matched' : 'Mismatch', third(r), third(h),
      reproduced(r, h) ? 'Yes' : 'No'].join(' | ') + ' |');
  }
  lines.push('', 'Both rounds must show a tool argument JSON error without a charge at 512 and a metered third response above 512 and below 2,048 at the higher allowance. Each pair must match at opening and start with successful file listing and reading. A positive result would show a possible failure mechanism. It could never recover missing usage.', '',
    '## Every attempt in order', '',
    'The output columns show tokens generated on calls one and two. Tool order covers the first two actions. A pass requires a nonempty completion, a changed file passing ten tests and a successful check after the final edit. The token column includes fresh input, cache reads, cache writes and output. Unknown usage prevents a total.', '',
    '| Client | Task | Round | Third cap | First tools | First outputs | Calls | Tokens | Outcome | Working file | Checked | Passed |',
    '|---|---|---:|---:|---|---|---:|---:|---|---|---|---|');
  for (const r of rows) {
    const total = metered([r]);
    lines.push('| ' + [titles[r.agent], r.id, r.round, r.cap, route(r) || 'None', outputs(r) || 'None',
      total.measured + total.missing, total.missing ? 'Unknown' : total.tokens.toLocaleString('en-US'),
      r.missing ? r.missing + ' on call ' + (total.measured + 1) : r.status,
      ...[r.working, r.verified, r.passed].map(b => b ? 'Yes' : 'No')].join(' | ') + ' |');
  }
  const previous = original.rows.filter(t => t.agent === 'claude' && t.id === 'code-es');
  const current = rows.filter(t => t.agent === 'claude' && t.id === 'code-es');
  const match = current.filter(r => previous.some(p => route(p) === route(r) && outputs(p) === outputs(r)));
  lines.push('', '## Comparison with the earlier failure', '',
    'In the earlier Claude Code Spanish repair, the first two actions were ' + route(previous[0]) +
    ' with ' + outputs(previous[0]) + ' output tokens. ' + match.length + ' of ' + current.length +
    ' new attempts matched those counts and actions. Identical counts alone cannot establish identical content. The original cause remains unverified.', '');
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const study = await setup(), mode = process.argv[2];
  assert.ok(['--local', '--check'].includes(mode));
  const data = mode === '--local' ?
    fromLedger(study, (await readText(ledger)).trim().split('\n').map(line => JSON.parse(line))) :
    JSON.parse(await readText(source('evidence.json')));
  const results = report(study, data);
  if (mode === '--local') {
    await writeFile(source('evidence.json'), JSON.stringify(data, null, 2) + '\n');
    await writeFile(source('results.md'), results);
  } else assert.equal(await readText(source('results.md')), results);
  console.log('Verified', data.rows.length, 'repair diagnostics.');
}
