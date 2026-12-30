import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../eval/agent/local-files/score.mjs';

const charge = input => ({ input, output: 1, cacheRead: 0, cacheWrite: 0, extraCost: 0 });
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12);
function fixture(directCount = 0) {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'local']) {
    const input = arm === 'baseline' ? 16 : agent === 'codex' ? 10 : 6;
    for (const repeat of [1, 2]) for (let i = 0; i < 12; i++) {
      const direct = arm === 'local' && i < directCount;
      rows.push({ agent, arm, repeat, id: 'local-' + String(i + 1).padStart(2, '0'),
        language: ['en', 'es', 'fr', 'ja'][i % 4], status: 'complete', direct,
        source: true, passed: true, matched: true, calls: direct ? [] : [charge(input)] });
    }
  }
  return rows;
}

test('both inclusive thresholds require two rounds and both prices for each client separately', () => {
  const rows = fixture();
  const result = summarize(rows);
  assert.deepEqual(summarize(rows.reverse()), result);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assert.equal(result.uses, 200);
  assert.equal(result.setupCalls, 0);
  assert.deepEqual(result.rates, { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 });
  assert.equal(result.fullCacheRead, 1);
  assert.deepEqual(result.codex.decision, { inconclusive: false, meets: true, stretch: false, label: 'Reached 30%' });
  assert.deepEqual(result.claude.decision, { inconclusive: false, meets: true, stretch: true, label: 'Reached 50%' });
  assert.deepEqual(result.codex.rounds.map(v => v.local.attempts), [12, 12]);
  assert.deepEqual(result.codex.pooled, result.codex.fallback);
  assert.equal(result.codex.direct, null);
  assert.equal(result.codex.pooled.matched, 24);
  assert.deepEqual(Object.keys(result.claude.languages), ['en', 'es', 'fr', 'ja']);
  for (const group of Object.values(result.claude.languages)) {
    assert.equal(group.baseline.attempts, 6);
    assert.equal(group.local.successes, 6);
    assert.equal(group.local.calls, 6);
    close(group.savings, 0.50);
    close(group.fullSavings, 0.50);
  }
});

test('pair zero-cost direct sessions with the right baselines, retain every fallback', () => {
  const rows = fixture(8);
  rows[0].calls.push(charge(12));
  const { pooled, direct, fallback } = summarize(rows).codex;
  assert.equal(direct.baseline.attempts, 16);
  assert.equal(direct.baseline.calls, 17);
  assert.equal(direct.local.direct, 16);
  assert.equal(direct.local.source, 16);
  assert.equal(direct.local.successes, 16);
  assert.equal(direct.local.calls, 0);
  assert.equal(direct.local.costPerSuccess, 0);
  assert.equal(direct.savings, 1);
  assert.equal(direct.fullSavings, 1);
  assert.equal(fallback.local.direct, 0);
  assert.equal(fallback.local.calls, 8);
  assert.equal(fallback.baseline.calls, 8);
  close(fallback.savings, 0.30);
  assert.equal(pooled.baseline.calls, 25);
  assert.equal(pooled.local.direct, 16);
  assert.equal(pooled.local.calls, 8);
  close(pooled.local.costPerSuccess, 8 * 14 / 24e6);
  close(pooled.savings, 1 - 8 * 14 / (24 * 20 + 16));
});

test('failures and every metered call enter the numerator exactly once', () => {
  const rows = fixture();
  Object.assign(rows[0], { passed: false, status: 'exit', source: false });
  Object.assign(rows[1], { passed: false, status: 'limit' });
  rows[1].calls.push({ input: 4, output: 16, cacheRead: 180, cacheWrite: 12, extraCost: 0 });
  const { rounds, variation } = summarize(rows).codex;
  const v = rounds[0].baseline;
  assert.deepEqual(v.statuses, { complete: 10, exit: 1, limit: 1, unmetered: 0 });
  assert.equal(v.successes, 10);
  assert.equal(v.accuracy, 10 / 12);
  assert.equal(v.eventualSuccess, 10 / 12);
  assert.equal(v.source, 11);
  assert.equal(v.calls, 13);
  assert.equal(v.tokens, 12 * 17 + 4 + 16 + 180 + 12);
  close(v.cost, (12 * 20 + 4 + 64 + 18 + 15) / 1e6);
  close(v.costPerSuccess, v.cost / 10);
  close(v.fullCostPerSuccess, (v.cost + 162 / 1e6) / 10);
  assert.deepEqual(variation.baseline, { pairs: 12, directChanged: 0, sourceChanged: 1, successChanged: 2 });
});

test('one lost paired pass disqualifies a gain elsewhere even when accuracy holds', () => {
  const rows = fixture(8);
  rows[0].passed = false;
  rows[32].passed = false;
  const { pooled, decision } = summarize(rows).codex;
  assert.equal(pooled.wins, 1);
  assert.equal(pooled.losses, 1);
  assert.equal(pooled.accuracyHeld, true);
  assert.equal(pooled.local.incorrectDirect, 0);
  assert.ok(pooled.savings > 0.5);
  assert.equal(decision.label, 'Inconclusive');
  assert.equal(decision.meets, false);
});

test('an incorrect direct answer disqualifies even a paired failure', () => {
  const rows = fixture(8);
  rows[0].passed = rows[24].passed = false;
  const { pooled, decision } = summarize(rows).codex;
  assert.equal(pooled.losses, 0);
  assert.equal(pooled.local.incorrectDirect, 1);
  assert.equal(decision.meets, false);
  assert.equal(decision.stretch, false);
});

test('missing charges retain measured subtotals but invalidate costs only in affected groups', () => {
  const rows = fixture(8);
  Object.assign(rows[0], { status: 'unmetered', passed: false, calls: [] });
  Object.assign(rows[1], { status: 'unmetered', passed: false });
  const result = summarize(rows);
  const { pooled, rounds, decision } = result.codex;
  assert.equal(pooled.baseline.statuses.unmetered, 2);
  assert.equal(pooled.baseline.calls, 23);
  close(pooled.baseline.knownCost, 23 * 20 / 1e6);
  assert.equal(pooled.baseline.cost, null);
  assert.equal(pooled.baseline.fullCostPerSuccess, null);
  assert.equal(pooled.savings, null);
  assert.equal(pooled.fullSavings, null);
  assert.ok(rounds[1].savings > 0.30);
  assert.equal(decision.inconclusive, true);
  assert.equal(decision.meets, false);
  assert.equal(result.claude.decision.meets, true);
});

test('zero successful attempts or a free baseline leave the relative reduction undefined', () => {
  for (const arm of ['baseline', 'local']) {
    const rows = fixture();
    for (const r of rows.filter(r => r.agent === 'codex' && r.arm === arm)) r.passed = false;
    const { pooled, decision } = summarize(rows).codex;
    assert.ok(pooled[arm].cost > 0);
    assert.equal(pooled[arm].costPerSuccess, null);
    assert.equal(pooled[arm].fullCostPerSuccess, null);
    assert.equal(pooled.savings, null);
    assert.equal(decision.inconclusive, true);
  }
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'baseline')) r.calls = [{ ...charge(0), output: 0 }];
  assert.equal(summarize(rows).codex.pooled.savings, null);
});

test('disagreement across prices or rounds and missing matches block target claims', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'local')) r.calls = [{ ...charge(0), cacheRead: 20 }];
  const priced = summarize(rows).codex;
  assert.ok(priced.pooled.savings > 0.5 && priced.pooled.fullSavings < 0);
  assert.equal(priced.decision.inconclusive, true);
  const trials = fixture(8);
  trials[32].calls = [charge(150)];
  const split = summarize(trials).codex;
  assert.ok(split.pooled.savings >= 0.30 && split.rounds[0].savings < 0.30);
  assert.equal(split.decision.inconclusive, true);
  const mismatched = fixture(8);
  mismatched[0].matched = mismatched[24].matched = false;
  const unmatched = summarize(mismatched).codex;
  assert.equal(unmatched.pooled.matched, 23);
  assert.equal(unmatched.decision.inconclusive, true);
});

test('reject invalid pairings, impossible paths, unsafe counts and unforeseen public fields', () => {
  for (const change of [
    rows => rows.pop(), rows => { rows[0] = rows[1]; }, rows => { rows[0].matched = false; },
    rows => { rows[0].agent = 'other'; }, rows => { rows[0].repeat = 0; },
    rows => { rows[0].language = 'ja'; }, rows => { rows[0].status = 'done'; },
    rows => { rows[0].id = 'local-13'; }, rows => { rows[0].source = false; },
    rows => { rows[0].passed = 1; }, rows => { rows[0].status = 'limit'; },
    rows => { rows[0].calls = []; }, rows => { rows[0].calls = Array(9).fill(charge(0)); },
    rows => { rows[24].calls = [charge(1)]; },
    rows => { Object.assign(rows[24], { passed: false, source: false }); },
    rows => { Object.assign(rows[24], { passed: false, status: 'exit' }); },
    rows => { Object.assign(rows[0], { direct: true, calls: [] }); },
    rows => { Object.assign(rows[32], { direct: true, calls: [] }); },
    rows => { rows[0].calls[0].extraCost = 1; }, rows => { rows[0].calls[0].output = 1.5; },
    rows => { rows[0].calls[0].cacheRead = -1; }, rows => { rows[0].calls[0].cacheWrite = Infinity; },
    rows => { rows[0].calls[0].input = Number.MAX_SAFE_INTEGER; },
    rows => { rows[0].prompt = 'unexpected'; }, rows => { rows[0].calls[0].reply = 'unexpected'; },
  ]) {
    const rows = fixture(8);
    change(rows);
    assert.throws(() => summarize(rows), Error, String(change));
  }
});
