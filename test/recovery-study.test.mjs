import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/recovery/run.mjs';
import { day, pinDay } from '../eval/agent/recovery/transport.mjs';
import { record, verify } from '../eval/agent/recovery/report.mjs';
import { blind } from '../eval/agent/report.mjs';
import { testLine } from '../profiles/verified-save.mjs';

const study = await protocol();

test('each client runs all projects in three setups, reversing project and setup order', () => {
  const { blocks, items, plan } = study;
  assert.equal(plan.uses, 200);
  assert.equal(blocks.flatMap(b => b.schedule).length, 216);
  const order = ['baseline', 'counts', 'optimized'];
  assert.deepEqual(blocks.map(b => b.arm), [...order, ...order.toReversed(), ...order, ...order.toReversed()]);
  const first = blocks[0].schedule;
  assert.deepEqual(new Set(first.map(t => t.id)), new Set(items.map(t => t.id)));
  for (const [i, b] of blocks.entries()) {
    assert.equal(b.agent, i < 3 || i >= 9 ? 'codex' : 'claude');
    assert.equal(b.repeat, i < 6 ? 1 : 2);
    assert.deepEqual(b.schedule, i < 6 ? first : first.toReversed());
  }
});

test('only the native calendar changes, even if the request or a later result looks like metadata', () => {
  for (const [agent, key, role, text] of [
    ['codex', 'input', 'user', '<environment_context>\n<current_date>2026-12-23</current_date>'],
    ['claude', 'messages', 'system', "# Environment\nToday's date is 2026-12-23."],
  ]) {
    const request = text + '\nPreserve this date.';
    const date = { role, content: [{ text }] };
    const rest = [{ role: 'user', content: request }, { role: 'assistant', content: text }, structuredClone(date)];
    const body = { [key]: structuredClone([date, ...rest]) };
    assert.equal(pinDay(agent, body, request), 1);
    assert.deepEqual(body[key], [{ role, content: [{ text: text.replace('2026-12-23', day) }] }, ...rest]);
    assert.throws(() => pinDay(agent, { [key]: [date, structuredClone(date)] }, request), /Ambiguous/);
  }
});

// Simulate one repair with a stalled edit and a successful correction in each
// repeat. Keep the other repairs empty to exercise failures in the denominator.
function trial({ agent, arm, repeat }, { id }) {
  const call = { input: arm === 'optimized' ? 100 : 1000, output: 12, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  const row = { id, status: 'complete', calls: [call], answer: '', tools: [] };
  if (id.startsWith('suite-writing-')) row.answer = id.endsWith('01') ? arm : 'shared';
  if (agent !== 'codex' || arm === 'baseline' || id !== 'suite-code-01') return row;
  const change = repeat === 1 ? 'stayed the same' : 'fell';
  const note = '\nThe pass count ' + change + '. Compare a failing case with the requested behavior before editing again.';
  const check = (at, passes) => {
    const via = at === 1 ? 'read' : 'save';
    const line = testLine({ total: 8, passed: passes, failed: 8 - passes, cancelled: 0, skipped: 0, todo: 0 },
      at === 1 ? 'current' : 'after');
    const text = '\n' + line + (arm === 'optimized' && at === 2 ? note : '');
    return { tool: 'check', ok: passes === 8, via, passes, at, received: true, receivedAt: at + 1,
      bytes: Buffer.byteLength(text) };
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
const firstBlock = (d, arm) => d.blocks.find(b => b.arm === arm).trials;

test('three paired views reuse identical grades, calls and reviews and isolate the reminder', () => {
  const { results, counts, reminder } = verify(study, data);
  assert.equal(data.reviews.length, 6);
  for (const price of ['observed', 'cold']) {
    const c = counts.results[price].codex.code;
    const primary = results[price].codex.code;
    const r = reminder.results[price].codex.code;
    assert.deepEqual(c.baseline, primary.baseline);
    assert.deepEqual(c.optimized, r.baseline);
    assert.deepEqual(primary.optimized, r.optimized);
    assert.equal(primary.baseline.costPerSuccess, null);
    assert.equal(primary.savings, null);
    assert.equal(r.baseline.eligible, 2);
    assert.equal(r.baseline.notes, 0);
    assert.equal(r.optimized.noteReceived, 2);
    assert.equal(r.optimized.laterCalls, 4);
    assert.equal(r.optimized.receivedSuccess, 2);
    assert.equal(r.optimized.attempts, 12);
    assert.equal(r.meetsTarget, true);
    assert.equal(reminder.results[price].codex.writing.inconclusive, true);
  }
});

test('wrong note length, placement, arm, final grade or writing vote index invalidates the evidence', () => {
  for (const change of [
    t => { t.tools[3].bytes--; },
    t => { t.tools[5].bytes++; },
    (_, d) => { firstBlock(d, 'counts')[0].tools[3].bytes++; },
    t => { t.publicPassed = false; },
    (_, d) => { d.blocks[1].arm = 'optimized'; },
    (_, d) => { d.blocks[0].trials[3].review = -1; },
    (_, d) => { d.reviews.push(d.reviews[0]); },
  ]) {
    const copy = structuredClone(data);
    change(firstBlock(copy, 'optimized')[0], copy);
    assert.throws(() => verify(study, copy));
  }
});

test('lost credit, unreceived reminders and unknown charges independently veto cheap runs', () => {
  for (const [change, check] of [
    [t => ({ ...t, status: 'exit', pass: false }), r => {
      assert.equal(r.lost, 1);
      assert.ok(r.reasons.includes('A matched first pass was lost.'));
    }],
    [t => ({ ...t, tools: t.tools.with(3, { ...t.tools[3], received: false, receivedAt: null }) }), r => {
      assert.equal(r.optimized.notes, 2);
      assert.equal(r.optimized.noteReceived, 1);
      assert.ok(r.inconclusive);
    }],
    [({ id, calls }) => ({ id, calls, status: 'unmetered', problem: 'no-final' }), r => {
      assert.equal(r.optimized.unknownCalls, 1);
      assert.equal(r.optimized.calls, 18);
      assert.equal(r.optimized.costPerSuccess, null);
      assert.equal(r.savings, null);
    }],
  ]) {
    const copy = structuredClone(data);
    const trials = firstBlock(copy, 'optimized');
    trials[0] = change(trials[0]);
    const r = verify(study, copy).reminder.results.observed.codex.code;
    assert.equal(r.meetsTarget, false);
    check(r);
  }
});
