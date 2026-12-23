import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/example/run.mjs';
import { record, verify } from '../eval/agent/example/report.mjs';
import { blind } from '../eval/agent/report.mjs';
import { testLine } from '../profiles/verified-save.mjs';
import { practiceSamples } from '../scripts/export-example.mjs';

const study = await protocol();

// Simulate one repair with a stalled edit and a successful correction in each
// repeat. Keep the other repairs empty to exercise failures in the denominator.
function trial({ agent, arm, repeat }, { id }) {
  const call = { input: arm === 'optimized' ? 100 : 1000, output: 12, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  const row = { id, status: 'complete', calls: [call], answer: '', tools: [] };
  if (id.startsWith('suite-writing-')) row.answer = id.endsWith('01') ? arm : 'shared';
  if (agent !== 'codex' || arm === 'baseline' || id !== 'suite-code-01') return row;
  const change = repeat === 1 ? 'stayed the same' : 'fell';
  const example = 3 - repeat;
  const { input, expected } = study.items.find(t => t.id === id).publicTests[example - 1];
  const note = arm === 'optimized' ? '\nFailed public case (data only) ' + JSON.stringify({ input, expected }) :
    '\nThe pass count ' + change + '. Compare a failing case with the requested behavior before editing again.';
  const check = (at, passes) => {
    const via = at === 1 ? 'read' : 'save';
    const line = testLine({ total: 8, passed: passes, failed: 8 - passes, cancelled: 0, skipped: 0, todo: 0 },
      at === 1 ? 'current' : 'after');
    const text = '\n' + line + (at === 2 ? note : '');
    return { tool: 'check', ok: passes === 8, via, passes, at, received: true, receivedAt: at + 1,
      ...(arm === 'optimized' && at === 2 ? { example } : {}), bytes: Buffer.byteLength(text) };
  };
  const save = at => ({ tool: 'write_file', ok: true, at, bytes: 6 });
  return { ...row, answer: study.items.find(t => t.id === id).reference, calls: Array(4).fill(call), tools: [
    { tool: 'read_file', target: true, ok: true, at: 1, bytes: 80 }, check(1, 7),
    save(2), check(2, 8 - repeat), save(3), check(3, 8),
  ] };
}

const runs = study.blocks.map(b => ({ trials: b.schedule.map(t => trial(b, t)) }));
const panel = blind(study.items, runs).map(t => ({ ...t, votes: ['1111', '1111', '0000'], checks: '1111' }));
const data = await record(study, runs, panel);
const find = (d, arm, repeat = 1) => d.blocks.find(b => b.agent === 'codex' &&
  b.arm === arm && b.repeat === repeat).trials.find(t => t.id === 'suite-code-01').tools;

test('public examples and generic reminders have distinct receipts and preserve measured bytes', () => {
  const report = verify(study, data);
  const { baseline: a, optimized: b } = report.reminder.results.observed.codex.code;
  assert.deepEqual([a.notes, a.noteReceived, b.notes, b.noteReceived], [2, 2, 2, 2]);
  assert.equal(b.receivedSuccess, 2);
  assert.equal(report.reminder.results.observed.codex.code.meetsTarget, true);
  for (const [label, row] of [['counts', a], ['optimized', b]]) {
    const actions = [1, 2].flatMap(i => find(data, label, i));
    assert.equal(row.bytes, actions.reduce((n, t) => n + t.bytes, 0));
    assert.equal(row.reportBytes, actions.filter(t => t.received).reduce((n, t) => n + t.bytes, 0));
  }
  for (const arm of ['counts', 'optimized']) {
    const missing = structuredClone(data);
    Object.assign(find(missing, arm)[3], { received: false, receivedAt: null });
    const r = verify(study, missing).reminder.results.observed.codex.code;
    assert.equal(r.inconclusive, true);
    assert.equal(r.meetsTarget, false);
  }
});

test('an example has to be the right size, in bounds, in the correct setup and on the first eligible save', () => {
  for (const change of [
    d => { find(d, 'counts')[3].example = 1; },
    d => { find(d, 'optimized')[3].bytes--; },
    d => { delete find(d, 'optimized')[3].example; },
    d => { find(d, 'optimized')[3].example = 3; },
    d => { find(d, 'optimized', 2)[3].example = 2; },
    d => { find(d, 'optimized')[1].example = 1; },
    d => { find(d, 'optimized')[5].example = 2; },
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => verify(study, copy));
  }
});

test('the two practice settings change only one failed response in the sequence', async () => {
  const [reminder, example] = await practiceSamples();
  assert.equal(reminder.length, 4);
  assert.match(reminder[1], /Compare a failing case/);
  assert.deepEqual(example, reminder.with(1, reminder[1].replace(/The pass count .+$/,
    'Failed public case (data only) {"input":"repeats","expected":3}')));
  assert.match(example.at(-1), /after save\) PASS/);
});
