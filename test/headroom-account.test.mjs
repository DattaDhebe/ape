import assert from 'node:assert/strict';
import test from 'node:test';
import { summaries } from '../eval/agent/headroom/account.mjs';

// Each synthetic call costs $0.0005 at discounted rates and $0.0014 at full rates.
const charge = { input: 100, cacheRead: 1000, cacheWrite: 80, output: 25, extraCost: 0.0001 };
function trial(arm, round, calls, options = {}) {
  return { agent: 'codex', id: 'code-es', arm, round, status: 'complete',
    passed: true, active: false, calls: Array(calls).fill(charge), ...options };
}
const find = (report, arm, round = 0, agent = 'codex') =>
  report.find(r => r.agent === agent && r.arm === arm && r.round === round);
const near = (actual, expected) => assert.ok(typeof actual === 'number' &&
  Math.abs(actual - expected) < 1e-12, String(actual) + ' vs ' + expected);

test('first and pooled units allocate both learning rounds across 200 uses including fallbacks', () => {
  const report = summaries([
    trial('learn', 1, 1), trial('learn', 2, 3, { passed: false }),
    trial('baseline', 1, 2), trial('baseline', 2, 1),
    trial('adaptive', 1, 1, { active: true }),
    trial('adaptive', 1, 2, { id: 'code-fr', passed: false, status: 'limit' }),
    trial('adaptive', 2, 1),
  ]);
  assert.equal(report.length, 9);
  for (const arm of ['learn', 'baseline']) {
    for (const round of [1, 2, 0]) {
      const r = find(report, arm, round);
      assert.equal(r.setup, 0);
      assert.equal(r.fullSetup, 0);
    }
  }
  const pooled = find(report, 'adaptive');
  assert.deepEqual([pooled.attempts, pooled.passed, pooled.active, pooled.measured, pooled.missing, pooled.tokens],
    [3, 2, 1, 4, 0, 4820]);
  near(pooled.spend, 0.002);
  near(pooled.fullSpend, 0.0056);
  near(pooled.failedSpend, 0.001);
  near(pooled.failedFullSpend, 0.0028);
  near(pooled.setup, 0.00003);
  near(pooled.fullSetup, 0.000084);
  near(pooled.unit, 0.001015);
  near(pooled.fullUnit, 0.002842);
  near(find(report, 'adaptive', 1).unit, 0.00152);
  near(find(report, 'adaptive', 2).fullUnit, 0.001428);
  near(find(report, 'baseline').unit, 0.00075);
  near(find(report, 'learn').unit, 0.002);
  assert.equal(find(report, 'learn', 2).unit, null);
  assert.equal(find(report, 'learn', 2).fullUnit, null);
});

test('a missing final charge preserves all earlier costs and withholds only affected units', () => {
  const report = summaries([
    trial('learn', 1, 1), trial('learn', 2, 1),
    trial('adaptive', 1, 2, { passed: false, status: 'unmetered', active: true }),
    trial('adaptive', 1, 1, { id: 'code-en' }), trial('adaptive', 2, 1),
  ]);
  for (const round of [1, 0]) {
    const r = find(report, 'adaptive', round);
    assert.equal(r.missing, 1);
    assert.equal(r.measured, round ? 3 : 4);
    assert.equal(r.tokens, r.measured * 1205);
    near(r.spend, r.measured * 0.0005);
    near(r.fullSpend, r.measured * 0.0014);
    near(r.failedSpend, 0.001);
    near(r.failedFullSpend, 0.0028);
    near(r.setup, r.attempts * 0.000005);
    assert.equal(r.unit, null);
    assert.equal(r.fullUnit, null);
  }
  near(find(report, 'adaptive', 2).unit, 0.000505);
});

test('unknown learning costs follow only the affected client into both adaptive rounds', () => {
  const rows = ['codex', 'claude'].flatMap(agent => [
    trial('learn', 1, 2, { agent }),
    trial('learn', 2, 1, { agent, passed: false, status: agent === 'claude' ? 'unmetered' : 'complete' }),
    trial('baseline', 1, 1, { agent }), trial('baseline', 2, 1, { agent }),
    trial('adaptive', 1, 1, { agent }), trial('adaptive', 2, 1, { agent }),
  ]);
  const report = summaries(rows.toReversed());
  assert.equal(report.length, 18);
  for (const round of [1, 2, 0]) {
    const r = find(report, 'adaptive', round, 'claude');
    assert.deepEqual([r.setup, r.fullSetup, r.unit, r.fullUnit], [null, null, null, null]);
    assert.equal(r.missing, 0);
    near(r.spend, r.attempts * 0.0005);
    near(find(report, 'baseline', round, 'claude').unit, 0.0005);
    near(find(report, 'adaptive', round).unit, 0.0005075);
  }
});

test('learning-only runs omit unobserved arms and absent training cannot count as free', () => {
  assert.deepEqual(summaries([]), []);
  const only = summaries([trial('learn', 1, 1), trial('learn', 2, 1)]);
  assert.deepEqual(only.map(r => [r.agent, r.arm, r.round]), [1, 2, 0].map(n => ['codex', 'learn', n]));
  const r = find(summaries([trial('adaptive', 1, 1), trial('adaptive', 2, 1)]), 'adaptive');
  assert.deepEqual([r.setup, r.fullSetup, r.unit, r.fullUnit], [null, null, null, null]);
});
