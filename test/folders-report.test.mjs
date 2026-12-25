import assert from 'node:assert/strict';
import test from 'node:test';
import requests from '../eval/agent/scoped/requests.json' with { type: 'json' };
import { summarize } from '../eval/agent/folders/report.mjs';

const plan = { repeats: 2, uses: 200, limit: 8, context: 24576, output: 2048,
  rates: { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 4 } };
const fee = n => ({ input: n - 4, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
function trials() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'optimized']) {
    for (const repeat of [1, 2]) for (const { id } of requests) {
      rows.push({ id, agent, arm, repeat, pass: true, status: 'complete',
        calls: [fee(arm === 'baseline' ? 1000 : 500)] });
    }
  }
  return rows;
}
const pick = (rows, workload = 'all', repeat = 'all', agent = 'codex') =>
  rows.find(r => r.agent === agent && r.workload === workload && r.repeat === repeat);
const trial = (rows, id, arm = 'baseline', repeat = 1) =>
  rows.find(r => r.agent === 'codex' && r.arm === arm && r.repeat === repeat && r.id === id);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12);

test('folder study uses both agents, all matched attempts and inclusive price thresholds', () => {
  const rows = trials();
  assert.equal(rows.length, 144);
  const results = summarize(rows, plan);
  assert.equal(results.length, 30);
  assert.deepEqual(summarize(rows.toReversed(), plan), results);
  assert.ok(results.every(r => r.meetsStretch && r.meetsTarget && !r.inconclusive && !r.reasons.length));
  assert.equal(pick(results).baseline.attempts, 36);
  assert.equal(pick(results, 'code').baseline.passes, 12);
  for (const r of rows) if (r.arm === 'optimized') r.calls = [fee(700)];
  for (const group of summarize(rows, plan)) {
    assert.equal(group.savings, 0.3);
    assert.equal(group.fullSavings, 0.3);
    assert.ok(group.meetsTarget && !group.meetsStretch);
  }
});

test('failed tasks and all internal tool turns still contribute their disjoint token charges', () => {
  const rows = trials();
  const failed = trial(rows, 'extraction-01');
  Object.assign(failed, { status: 'exit', pass: false });
  failed.calls.push({ input: 11, cacheRead: 40, cacheWrite: 4, output: 4 });
  const r = pick(summarize(rows, plan), 'extraction', 1);
  const b = r.baseline;
  assert.equal(b.attempts, 4);
  assert.equal(b.passes, 3);
  assert.equal(b.firstAttemptAccuracy, 0.75);
  assert.equal(b.eventualSuccess, 0.75);
  assert.equal(b.calls, 5);
  assert.equal(b.missing, 0);
  assert.equal(b.input, 4 * 996 + 11);
  assert.equal(b.output, 8);
  assert.equal(b.cacheRead, 40);
  assert.equal(b.cacheWrite, 4);
  near(b.knownCost, 4036 / 1e6);
  near(b.fullKnownCost, 4071 / 1e6);
  near(b.costPerSuccess, 4036 / 3e6);
  near(b.fullCostPerSuccess, 4071 / 3e6);
  near(r.savings, 1 - 500 / (4036 / 3));
  near(r.fullSavings, 1 - 500 / (4071 / 3));
  assert.equal(r.gained, 1);
  assert.equal(r.lost, 0);
});

test('zero passes invalidate prices and block pooled decisions even with other successful repeats', () => {
  for (const arm of ['baseline', 'optimized']) {
    const rows = trials();
    for (const r of rows) if (r.arm === arm && r.id.startsWith('code-') && r.repeat === 1) r.pass = false;
    const results = summarize(rows, plan);
    const group = pick(results, 'code', 1);
    assert.equal(group[arm].costPerSuccess, null);
    assert.equal(group[arm].fullCostPerSuccess, null);
    assert.equal(group.savings, null);
    assert.equal(group.fullSavings, null);
    assert.equal(group[arm].attempts, 6);
    assert.ok(group[arm].knownCost > 0);
    assert.ok(group.inconclusive && !group.meetsTarget);
    assert.ok(pick(results, 'code').inconclusive && !pick(results).meetsTarget);
    assert.ok(pick(results, 'code', 2).meetsTarget);
  }
});

test('missing charges keep prior spend, invalidate affected prices and break only the relevant cache history', () => {
  const rows = trials();
  Object.assign(trial(rows, 'writing-01'), { status: 'unmetered', pass: false });
  Object.assign(trial(rows, 'writing-02'), { status: 'unmetered', pass: false, calls: [] });
  const results = summarize(rows, plan);
  const w = pick(results, 'writing');
  assert.equal(w.baseline.missing, 2);
  assert.equal(w.baseline.calls, 7);
  assert.equal(w.baseline.knownCost, 0.007);
  assert.equal(w.baseline.costPerSuccess, null);
  assert.equal(w.baseline.fullCostPerSuccess, null);
  assert.equal(w.savings, null);
  assert.equal(w.fullSavings, null);
  assert.ok(w.optimized.costPerSuccess > 0);
  assert.ok(pick(results, 'code', 1).savings > 0);
  for (const r of results) {
    const affected = r.agent === 'codex' && r.repeat !== 2;
    assert.equal(r.cacheMismatch, affected);
    assert.equal(r.inconclusive, affected);
    assert.equal(r.meetsTarget, !affected);
  }
});

test('a matched loss, inconsistent repeats or an unsupported full price blocks qualification', () => {
  const rows = trials();
  trial(rows, 'code-01').pass = false;
  trial(rows, 'code-02', 'optimized').pass = false;
  for (const r of rows) {
    if (r.arm !== 'optimized') continue;
    if (r.id.startsWith('writing-')) r.calls = [fee(r.repeat === 1 ? 100 : 900)];
    if (r.id.startsWith('classification-')) r.calls = [{ ...fee(4), cacheRead: 996 }];
  }
  const results = summarize(rows.toReversed(), plan);
  const code = pick(results, 'code');
  assert.equal(code.gained, 1);
  assert.equal(code.lost, 1);
  assert.ok(!code.meetsTarget && code.baseline.passes === code.optimized.passes);
  const writing = pick(results, 'writing');
  near(writing.savings, 0.5);
  assert.ok(!writing.meetsTarget && writing.inconclusive);
  const labels = pick(results, 'classification');
  assert.ok(labels.savings > 0.5 && !labels.meetsTarget);
  assert.equal(labels.fullSavings, 0);
  assert.ok(!pick(results).meetsTarget && !pick(results).meetsStretch);
});

test('an aggregate cannot hide one workload missing the target in both repeats', () => {
  const rows = trials();
  for (const r of rows) if (r.arm === 'optimized' && r.id.startsWith('writing-')) r.calls = [fee(800)];
  const all = pick(summarize(rows, plan));
  assert.ok(all.savings > 0.3 && !all.meetsTarget);
  assert.equal(all.inconclusive, false);
  assert.ok(all.reasons.some(reason => reason.includes('workload')));
});

test('reject absent, duplicate, unpaired, unpriced and malformed folder study observations', () => {
  const rows = trials();
  const reject = updates => assert.throws(() => summarize([{ ...rows[0], ...updates }, ...rows.slice(1)], plan));
  assert.throws(() => summarize(rows.slice(1), plan));
  assert.throws(() => summarize(rows, { ...plan, uses: 1 }));
  assert.throws(() => summarize(rows, { ...plan, rates: { ...plan.rates, output: NaN } }));
  reject(rows[1]);
  for (const updates of [{ id: 'code-07' }, { repeat: 3 }, { agent: 'other' }, { arm: 'other' },
    { status: 'error' }, { status: 'limit' }, { pass: 1 }, { calls: [] }, { calls: Array(1) },
    { status: 'unmetered', pass: false, calls: Array(8).fill(fee(500)) }]) reject(updates);
  for (const bad of [{ cacheRead: 1.5 }, { cacheWrite: -1 }, { input: 0 }, { input: 24575 },
    { input: Number.MAX_SAFE_INTEGER }, { output: 0 }, { output: 2049 }, { extraCost: 1 },
    { total: 501 }, { output: null }, { input: undefined }]) reject({ calls: [{ ...fee(500), ...bad }] });
});
