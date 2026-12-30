import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../eval/agent/refresh/score.mjs';

function pair(meta = {}, baseline = {}, local = {}) {
  const common = { agent: 'codex', scenario: 'stable', round: 1, language: 'en', workload: 'extraction',
    id: 'a', matched: true, pass: true, status: 'client', cacheRead: 0, cacheWrite: 0, output: 0, extraCost: 0, ...meta };
  return [{ ...common, arm: 'baseline', input: 100, ...baseline }, { ...common, arm: 'local', input: 50, ...local }];
}

function select(rows, keys = {}) {
  const filter = { agent: 'codex', scenario: 'stable', round: 'all', language: 'all', workload: 'all', route: 'all', ...keys };
  const found = summarize(rows).filter(group => Object.keys(filter).every(k => group[k] === filter[k]));
  assert.equal(found.length, 1);
  return found[0];
}

test('pair by project, task, client, scenario and round, independent of input order', () => {
  const rows = ['codex', 'claude'].flatMap(agent => ['stable', 'changed'].flatMap(scenario =>
    [1, 2].flatMap(round => ['en', 'es'].flatMap(language => pair({ agent, scenario, round, language })))));
  const reversed = rows.toReversed();
  assert.equal(select(reversed).baseline.attempts, 4);
  assert.equal(select(reversed, { agent: 'claude', scenario: 'changed', round: 2 }).local.attempts, 2);
  assert.equal(select(reversed, { language: 'es', workload: 'extraction' }).local.attempts, 2);
  assert.equal(select(reversed, { route: 'fallback' }).delta.decision, null);
  assert.throws(() => summarize(rows.slice(1)), /matching/);
  assert.throws(() => summarize(rows.concat(rows[0])), /matching/);
  for (const mismatch of [{ arm: 'baseline' }, { workload: 'writing' }, { matched: false }, { language: 'fr' }]) {
    assert.throws(() => summarize([rows[0], { ...rows[1], ...mismatch }]), /matching/);
  }
});

test('costs include metered failures, all token types and dollar charges once, even with paired gains and losses', () => {
  const rows = [
    ...pair({}, { status: 'metered-exit', pass: false, input: 1e6, cacheRead: 1e6, cacheWrite: 2e6, output: 1e6, extraCost: 0.4 },
      { status: 'local', input: 0 }),
    ...pair({ id: 'b' }, { input: 1e6 }, { status: 'metered-exit', pass: false, input: 3e6 }),
  ];
  const { baseline, local, delta } = select(rows);
  assert.equal(baseline.tokens, 6e6);
  assert.equal(baseline.attempts, 2);
  assert.equal(baseline.successes, 1);
  assert.equal(baseline.firstPct, 50);
  assert.equal(local.eventualPct, 50);
  assert.deepEqual(baseline.discounted, { cost: 9, perSuccess: 9 });
  assert.deepEqual(baseline.full, { cost: 9.9, perSuccess: 9.9 });
  assert.equal(local.full.cost, 3);
  assert.equal(delta.gained, 1);
  assert.equal(delta.lost, 1);
  assert.equal(delta.accuracyPoints, 0);
  assert.equal(delta.tokenSavingsPct, 50);
  assert.equal(delta.discountedPct, 600 / 9);
  assert.ok(Math.abs(delta.fullPct - 690 / 9.9) < 1e-10);
  const direct = select(rows, { route: 'direct', workload: 'extraction' });
  assert.equal(direct.baseline.discounted.perSuccess, null);
  assert.equal(direct.delta.discountedPct, null);
  assert.equal(direct.local.full.perSuccess, 0);
  const fallback = select(rows, { route: 'fallback' });
  assert.equal(fallback.local.full.perSuccess, null);
  assert.equal(fallback.delta.fullPct, null);
  assert.equal(fallback.delta.localErrors, 0);
});

test('gate both read rates and rounds, keep zero-success or unmatched comparisons inconclusive', () => {
  const run = (first, second = first, meta = {}) => select([
    ...pair(meta, {}, first), ...pair({ ...meta, round: 2 }, {}, second),
  ]).delta;
  assert.equal(run({ input: 50 }).decision, 'stretch');
  assert.equal(run({ input: 0 }, { input: 70 }).decision, 'target');
  assert.equal(run({ input: 0 }, { input: 71 }).decision, 'below');
  assert.equal(run({ input: 30, cacheRead: 60 }).decision, 'below');
  assert.equal(run({ pass: false }, { pass: true }).decision, 'inconclusive');
  const unmatched = run({}, {}, { matched: false });
  assert.equal(unmatched.unmatched, 2);
  assert.equal(unmatched.decision, 'inconclusive');
  assert.equal(select(pair()).delta.decision, 'inconclusive');
  assert.ok(Math.abs(run({ input: 150 }).fullPct + 50) < 1e-10);
});

test('compare pooled spend per success, even if the total token count does not change', () => {
  const rows = [1, 2].flatMap(round => [
    ...pair({ round }, { pass: false }, { input: 100 }),
    ...pair({ round, id: 'b' }, {}, { input: 100 }),
  ]);
  const { baseline, local, delta } = select(rows);
  assert.equal(baseline.full.perSuccess, 0.0002);
  assert.equal(local.full.perSuccess, 0.0001);
  assert.equal(delta.tokenSavingsPct, 0);
  assert.equal(delta.fullPct, 50);
  assert.equal(delta.decision, 'stretch');
});

test('pooled gains cannot hide a workload regression, even for a single round, or a failed direct result', () => {
  const rows = [1, 2].flatMap(round => [
    ...pair({ round }, { pass: false }, { status: 'local', input: 0 }),
    ...pair({ round, id: 'b', workload: 'code' }, {}, { pass: round === 2, input: 5 }),
    ...pair({ round, id: 'c', workload: 'code' }, { pass: round === 1 }, { input: 5 }),
  ]);
  assert.equal(select(rows).delta.decision, 'below');
  assert.equal(select(rows, { workload: 'code' }).delta.accuracyPoints, 0);
  assert.equal(select(rows, { workload: 'code' }).delta.decision, 'below');
  const errors = [1, 2].flatMap(round => [
    ...pair({ round }, {}, { status: 'local', input: 0, pass: false }),
    ...pair({ round, id: 'b' }, { pass: false }, { status: 'verified' }),
  ]);
  assert.equal(select(errors).delta.localErrors, 2);
  assert.equal(select(errors).delta.decision, 'below');
});

test('unknown usage invalidates all and only the affected totals without dropping failed attempts', () => {
  const unknown = { status: 'unknown', pass: false, input: null, cacheRead: null, cacheWrite: null, output: null, extraCost: null };
  for (const name of ['baseline', 'local']) {
    const rows = [...pair({ matched: false }, name === 'baseline' ? unknown : {}, name === 'local' ? unknown : {}),
      ...pair({ round: 2 })];
    const result = select(rows);
    const arm = result[name];
    assert.equal(arm.attempts, 2);
    assert.equal(arm.firstPct, 50);
    for (const field of ['input', 'cacheRead', 'cacheWrite', 'output', 'extraCost', 'tokens']) assert.equal(arm[field], null);
    assert.deepEqual(arm.discounted, { cost: null, perSuccess: null });
    assert.deepEqual(arm.full, { cost: null, perSuccess: null });
    assert.ok(result[name === 'baseline' ? 'local' : 'baseline'].tokens > 0);
    assert.equal(result.delta.decision, 'inconclusive');
    assert.equal(result.delta.tokenSavingsPct, null);
    assert.equal(result.delta.discountedPct, null);
    assert.equal(result.delta.fullPct, null);
    assert.equal(select(rows, { round: 1 }).delta.decision, 'inconclusive');
    assert.ok(select(rows, { round: 2 }).delta.fullPct > 0);
  }
});
