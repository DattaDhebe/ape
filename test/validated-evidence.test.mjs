import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/validated/run.mjs';
import { verify } from '../eval/agent/validated/score.mjs';

const { study, data, results, qualified } = await published();
const close = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-12);

test('public results cover both rounds and pair by client, round and task regardless of row order', () => {
  assert.deepEqual(study.screen, { selected: 3, wrong: 0, falseSelections: 3 });
  assert.deepEqual(qualified, { codex: false, claude: false });
  assert.equal(data.rows.length, 128);
  assert.equal(results.length, 30);
  assert.deepEqual(verify(study, { ...data, rows: [...data.rows].reverse() }), results);
  const winners = results.filter(r => r.repeat === 'all' && r.meetsTarget);
  assert.deepEqual(winners.map(r => [r.agent, r.workload]), [['codex', 'extraction'], ['claude', 'extraction']]);
});

test('both cost estimates count failed calls and divide by eventual successes in every group', () => {
  for (const r of results) {
    for (const arm of ['baseline', 'optimized']) {
      const rows = data.rows.filter(t => t.agent === r.agent && t.arm === arm &&
        (r.repeat === 'all' || t.repeat === r.repeat) && (r.workload === 'all' || t.id.startsWith(r.workload + '-')));
      const calls = rows.flatMap(t => t.calls);
      const passes = rows.filter(t => t.calls.at(-1).pass).length;
      const total = r[arm];
      assert.equal(total.attempts, rows.length);
      assert.equal(total.calls, calls.length);
      assert.equal(total.first, rows.filter(t => t.calls[0].pass).length);
      assert.equal(total.success, passes);
      assert.equal(total.tokens, calls.reduce((n, c) => n + c.input + c.cacheRead + c.cacheWrite + c.output, 0));
      for (const [read, spend, unit] of [[0.1, total.spend, total.costPerSuccess],
        [1, total.fullSpend, total.fullCostPerSuccess]]) {
        const expected = calls.reduce((n, c) => n + c.input + read * c.cacheRead + 4 * c.output, 0) / 1e6;
        close(spend, expected);
        if (passes) close(unit, expected / passes);
        else assert.equal(unit, null);
      }
    }
    for (const [unit, savings] of [['costPerSuccess', r.savings], ['fullCostPerSuccess', r.fullSavings]]) {
      const before = r.baseline[unit], after = r.optimized[unit];
      if (before === null || after === null) {
        assert.equal(savings, null);
        assert.equal(r.meetsTarget, false);
      } else close(savings, 1 - after / before);
    }
  }
});

test('public verification rejects incomplete pairs, invalid charges, unplanned edits and inconsistent grades', () => {
  for (const corrupt of [
    d => d.hash = '0'.repeat(64),
    d => d.rows.pop(),
    d => d.rows[1] = d.rows[0],
    d => d.rows.find(r => r.selected).selected = null,
    d => d.rows[0].calls[0].input = -1,
    d => d.rows[0].calls[0].output = study.plan.context,
    d => d.rows[0].calls[0].cacheRead = 0.5,
    d => d.rows[0].calls[0].extraCost = 1,
    d => d.rows[0].calls[0].answer = 'unexpected field',
    d => d.rows[0].first = !d.rows[0].first,
    d => d.rows[0].success = !d.rows[0].success,
    d => d.rows.find(r => !r.selected).changed = true,
    d => {
      const row = d.rows.find(r => !r.selected);
      row.calls.push(row.calls[0]);
    },
    d => d.reviews.push(d.reviews[0]),
    d => d.reviews[0].votes.pop(),
    d => d.reviews[0].id = 'wrong-task',
  ]) {
    const copy = structuredClone(data);
    corrupt(copy);
    assert.throws(() => verify(study, copy), String(corrupt));
  }
});

test('a passing writing grade needs the word range and a majority on each criterion', () => {
  const copy = structuredClone(data);
  const row = copy.rows.find(r => r.success && r.id.startsWith('writing-'));
  const review = copy.reviews[row.calls[0].review];
  const { lo, hi } = study.items.find(t => t.id === row.id);
  review.votes = ['0111', '1011', '1101'];
  review.words = lo;
  assert.doesNotThrow(() => verify(study, copy));
  review.words = hi + 1;
  assert.throws(() => verify(study, copy));
  review.words = hi;
  review.votes[1] = '0111';
  assert.throws(() => verify(study, copy));
});

// Use passing grades and costs of $0.001 vs $0.0007 per task.
// Keep the public pair identities and selector decisions.
function extraction() {
  const copy = structuredClone(data);
  const rows = copy.rows.filter(r => r.agent === 'codex' && r.id.startsWith('extraction-'));
  for (const row of rows) {
    row.first = row.success = true;
    row.calls = [{ ...row.calls[0], input: row.arm === 'baseline' ? 800 : 500, cacheRead: 0, output: 50, pass: true }];
  }
  const score = repeat => verify(study, copy).find(r =>
    r.agent === 'codex' && r.workload === 'extraction' && r.repeat === repeat);
  return { rows, score };
}

test('zero successes on either side leave savings undefined while failed calls still cost money', () => {
  for (const arm of ['baseline', 'optimized']) {
    const { rows, score } = extraction();
    for (const t of rows.filter(t => t.arm === arm)) t.first = t.success = t.calls[0].pass = false;
    const r = score(1);
    assert.ok(r[arm].spend > 0 && r[arm].fullSpend > 0);
    assert.equal(r[arm].costPerSuccess, null);
    assert.equal(r[arm].fullCostPerSuccess, null);
    assert.equal(r.savings, null);
    assert.equal(r.fullSavings, null);
    assert.equal(r.meetsTarget, false);
  }
});

test('30% passes at the boundary but pooled savings cannot rescue a single failed price in one round', () => {
  const { rows, score } = extraction();
  assert.equal(score(1).savings, 0.3);
  assert.equal(score('all').meetsTarget, true);
  for (const r of rows.filter(t => t.selected)) {
    if (r.repeat === 1) Object.assign(r.calls[0], { input: 400, cacheRead: 101 });
    else r.calls[0].input = 300;
  }
  const first = score(1), pooled = score('all');
  assert.ok(first.savings > 0.3 && first.fullSavings < 0.3);
  assert.equal(first.meetsTarget, false);
  assert.ok(pooled.savings > 0.3 && pooled.fullSavings > 0.3);
  assert.equal(pooled.meetsTarget, false);
});

test('matched losses veto equal accuracy even when a paid fallback repairs the first answer', () => {
  const { rows, score } = extraction();
  const [lost, gained] = rows.filter(r => r.repeat === 1 && r.selected);
  const baseline = rows.find(r => r.repeat === 1 && r.arm === 'baseline' && r.id === gained.id);
  baseline.first = baseline.success = baseline.calls[0].pass = false;
  lost.first = lost.calls[0].pass = false;
  lost.calls.push({ ...lost.calls[0], pass: true });
  const r = score(1);
  assert.equal(r.baseline.first, r.optimized.first);
  assert.deepEqual([r.gained, r.lost, r.eventualGained, r.eventualLost], [1, 1, 1, 0]);
  assert.equal(r.optimized.calls, 5);
  close(r.optimized.costPerSuccess, 5 * 700 / 1e6 / 4);
  assert.ok(r.savings > 0.3 && r.fullSavings > 0.3);
  assert.equal(r.meetsTarget, false);
});

test('a fallback losing a good draft blocks qualification even when the baseline failed that task', () => {
  const { rows, score } = extraction();
  const row = rows.find(t => t.repeat === 1 && t.selected);
  const baseline = rows.find(t => t.repeat === 1 && t.arm === 'baseline' && t.id === row.id);
  baseline.first = baseline.success = baseline.calls[0].pass = false;
  for (const t of rows.filter(t => t.arm === 'optimized')) t.calls[0].input = 200;
  row.success = false;
  row.calls.push({ ...row.calls[0], pass: false });
  const r = score(1);
  assert.deepEqual([r.lost, r.eventualLost, r.optimized.fallbackLost], [0, 0, 1]);
  assert.ok(r.savings > 0.3 && r.fullSavings > 0.3);
  assert.equal(r.meetsTarget, false);
});
