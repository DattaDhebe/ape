import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../eval/agent/length/report.mjs';

// The scorer accepts an explicit task inventory. These tests need no
// access to the held-out requests, keys or model observations.
const items = ['code', 'extraction', 'classification', 'writing'].flatMap((workload, i) =>
  Array.from({ length: i === 3 ? 12 : 2 }, (_, j) => ({ workload, id: 'item-' + i + '-' + j })));
const plan = { uses: 200, repeats: 2, context: 24576, output: 2048, setup: { baseline: 0, optimized: 0 },
  rates: { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 4 } };
const fee = n => ({ input: n - 4, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
const wrong = { first: false, success: false };
const near = (value, expected) => assert.ok(Math.abs(value - expected) < 1e-12);
function trials() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'optimized']) {
    for (const repeat of [1, 2]) for (const { id } of items) {
      rows.push({ id, agent, arm, repeat, first: true, success: true, status: 'complete',
        calls: [fee(arm === 'baseline' ? 1000 : 500)] });
    }
  }
  return rows;
}
const trial = (rows, index, arm = 'optimized', repeat = 1) =>
  rows.find(r => r.agent === 'codex' && r.arm === arm && r.repeat === repeat && r.id === items[index].id);
const pick = (rows, workload = 'all', repeat = 'all', agent = 'codex') =>
  rows.find(r => r.agent === agent && r.workload === workload && r.repeat === repeat);

test('length scoring covers both clients, four workloads and both repeats without relying on row order', () => {
  const rows = trials();
  const results = summarize(rows, plan, items);
  assert.equal(results.length, 30);
  assert.deepEqual(summarize(rows.toReversed(), plan, items.toReversed()), results);
  assert.ok(results.every(r => r.meetsStretch && r.meetsTarget && !r.inconclusive));
  assert.equal(pick(results).baseline.attempts, 36);
  assert.equal(pick(results, 'writing').optimized.passes, 24);
  assert.equal(pick(results, 'classification', 1, 'claude').baseline.first, 2);
  for (const r of rows) if (r.arm === 'optimized') r.calls = [fee(700)];
  for (const group of summarize(rows, plan, items)) {
    assert.equal(group.savings, 0.3);
    assert.equal(group.fullSavings, 0.3);
    assert.ok(group.meetsTarget && !group.meetsStretch);
  }
});

test('count recovery, failed correction and both charges without counting either draft twice', () => {
  const rows = trials();
  for (const i of [6, 7]) {
    Object.assign(trial(rows, i, 'baseline'), wrong);
    const row = trial(rows, i);
    row.first = false;
    row.calls.push({ input: 11, cacheRead: 40, cacheWrite: 4, output: 4, extraCost: 0 });
  }
  Object.assign(trial(rows, 7), { success: false, status: 'limit' });
  const r = pick(summarize(rows, plan, items), 'writing', 1);
  const b = r.optimized;
  assert.equal(b.attempts, 12);
  assert.equal(b.first, 10);
  assert.equal(b.passes, 11);
  assert.equal(b.firstAttemptAccuracy, 10 / 12);
  assert.equal(b.eventualSuccess, 11 / 12);
  assert.equal(b.calls, 14);
  assert.equal(b.retries, 2);
  assert.equal(b.recovered, 1);
  assert.equal(b.regressed, 0);
  assert.equal(b.input, 12 * 496 + 22);
  assert.equal(b.cacheRead, 80);
  assert.equal(b.cacheWrite, 8);
  assert.equal(b.output, 20);
  near(b.knownCost, 6072 / 1e6);
  near(b.fullKnownCost, 6142 / 1e6);
  near(b.costPerSuccess, 6072 / 11e6);
  near(b.fullCostPerSuccess, 6142 / 11e6);
  near(r.savings, 1 - (6072 / 11) / (12000 / 10));
  near(r.fullSavings, 1 - (6142 / 11) / (12000 / 10));
  assert.deepEqual([r.firstGained, r.firstLost, r.gained, r.lost], [0, 0, 1, 0]);
  assert.ok(r.meetsStretch);
});

test('eventual gains and offsetting first passes cannot hide a matched first loss', () => {
  const rows = trials();
  Object.assign(trial(rows, 6, 'baseline'), wrong);
  Object.assign(trial(rows, 7), { first: false, calls: [fee(100), fee(200)] });
  const results = summarize(rows, plan, items);
  const r = pick(results, 'writing', 1);
  assert.equal(r.baseline.first, r.optimized.first);
  assert.deepEqual([r.firstGained, r.firstLost, r.gained, r.lost], [1, 1, 1, 0]);
  assert.ok(r.savings > 0.5 && !r.meetsTarget);
  assert.ok(pick(results, 'writing', 2).meetsTarget);
  assert.ok(pick(results, 'writing').inconclusive);
  assert.ok(!pick(results).meetsTarget);
});

test('a correct first draft can fail later, even if the other arm never succeeded', () => {
  const rows = trials();
  Object.assign(trial(rows, 6, 'baseline'), wrong);
  Object.assign(trial(rows, 6), { success: false, status: 'exit', calls: [fee(100), fee(300)] });
  const r = pick(summarize(rows, plan, items), 'writing', 1);
  assert.equal(r.optimized.first, 12);
  assert.equal(r.optimized.passes, 11);
  assert.equal(r.optimized.regressed, 1);
  assert.equal(r.optimized.recovered, 0);
  assert.deepEqual([r.firstGained, r.firstLost, r.gained, r.lost], [1, 0, 0, 0]);
  assert.ok(r.savings > 0.5 && !r.meetsTarget);
  assert.ok(r.reasons.some(s => s.includes('draft')));
  Object.assign(trial(rows, 6, 'baseline'), { first: true, success: true });
  const loss = pick(summarize(rows, plan, items), 'writing', 1);
  assert.equal(loss.lost, 1);
  assert.equal(loss.firstLost, 0);
});

test('a missing draft or correction preserves known spend and taints only the affected client cache', () => {
  const rows = trials();
  Object.assign(trial(rows, 6), { status: 'unmetered', success: false });
  Object.assign(trial(rows, 7), { ...wrong, status: 'unmetered', calls: [] });
  const results = summarize(rows, plan, items);
  const r = pick(results, 'writing', 1);
  assert.equal(r.optimized.missing, 2);
  assert.equal(r.optimized.calls, 11);
  assert.equal(r.optimized.regressed, 1);
  assert.equal(r.optimized.retries, 1);
  near(r.optimized.knownCost, 5500 / 1e6);
  assert.equal(r.optimized.costPerSuccess, null);
  assert.equal(r.optimized.fullCostPerSuccess, null);
  assert.equal(r.savings, null);
  assert.equal(r.fullSavings, null);
  assert.ok(r.baseline.costPerSuccess > 0);
  assert.ok(pick(results, 'code', 1).savings > 0);
  for (const group of results) {
    const interrupted = group.agent === 'codex' && group.repeat !== 2;
    assert.equal(group.cacheMismatch, interrupted);
    assert.equal(group.inconclusive, interrupted);
    assert.equal(group.meetsTarget, !interrupted);
  }
});

test('zero successful tasks in a repeat invalidate its price and block pooling', () => {
  for (const arm of ['baseline', 'optimized']) {
    const rows = trials();
    for (const i of [0, 1]) Object.assign(trial(rows, i, arm), wrong);
    const results = summarize(rows, plan, items);
    const r = pick(results, 'code', 1);
    assert.equal(r[arm].passes, 0);
    assert.equal(r[arm].costPerSuccess, null);
    assert.equal(r[arm].fullCostPerSuccess, null);
    assert.equal(r.savings, null);
    assert.equal(r.fullSavings, null);
    assert.ok(r[arm].knownCost > 0 && r.inconclusive);
    assert.ok(!pick(results).meetsTarget && pick(results, 'code').inconclusive);
  }
});

test('a favorable pooled estimate cannot hide a failed price scenario or repeat', () => {
  const rows = trials();
  for (const repeat of [1, 2]) {
    for (const i of [0, 1]) trial(rows, i, 'optimized', repeat).calls = [{ ...fee(4), cacheRead: 996 }];
    for (const i of [2, 3]) trial(rows, i, 'optimized', repeat).calls = [fee(repeat === 1 ? 100 : 900)];
  }
  const results = summarize(rows, plan, items);
  const code = pick(results, 'code');
  assert.ok(code.savings > 0.5 && !code.meetsTarget);
  assert.equal(code.fullSavings, 0);
  const extraction = pick(results, 'extraction');
  assert.equal(extraction.savings, 0.5);
  assert.ok(extraction.inconclusive && !extraction.meetsTarget);
  assert.ok(pick(results).savings > 0.3 && !pick(results).meetsTarget);
});

test('reject invalid schedules, impossible deliveries, extra calls and malformed charges', () => {
  const rows = trials();
  const reject = updates => assert.throws(() => summarize([{ ...rows[0], ...updates }, ...rows.slice(1)], plan, items));
  assert.throws(() => summarize(rows.slice(1), plan, items));
  assert.throws(() => summarize(rows, plan, [items[1], ...items.slice(1)]));
  assert.throws(() => summarize(rows, plan, [{ ...items[0], workload: 'writing' }, ...items.slice(1)]));
  assert.throws(() => summarize(rows, { ...plan, uses: 2 }, items));
  assert.throws(() => summarize(rows, { ...plan, rates: { ...plan.rates, input: NaN } }, items));
  reject(rows[1]);
  for (const change of [{ agent: 'other' }, { repeat: 3 }, { arm: 'other' }, { id: 'other' }, { status: 'other' },
    { first: false }, { status: 'exit' }, { success: 1 }, { calls: [] }, { calls: Array(1) },
    { calls: [fee(500), fee(500)] }, { ...wrong, status: 'unmetered' }]) reject(change);
  for (const bad of [{ cacheRead: -1 }, { cacheWrite: 0.5 }, { input: 0 }, { input: 24575 }, { output: 2049 },
    { output: 0 }, { input: Number.MAX_SAFE_INTEGER }, { extraCost: 1 }, { total: 100 }]) {
    reject({ calls: [{ ...fee(500), ...bad }] });
  }
  const optimized = trial(rows, 7);
  optimized.calls = Array(3).fill(fee(100));
  assert.throws(() => summarize(rows, plan, items));
  Object.assign(optimized, { ...wrong, status: 'unmetered', calls: Array(2).fill(fee(100)) });
  assert.throws(() => summarize(rows, plan, items));
});
