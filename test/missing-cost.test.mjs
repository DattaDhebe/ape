import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../docs/scope/clubs-data.mjs';
import { missingCosts } from '../docs/scope/missing-cost.mjs';
import { validate } from '../docs/scope/paired-score.mjs';

function report(rows = data.rows) {
  assert.ok(validate(rows, data.order));
  return missingCosts(rows);
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + ' vs ' + b);
const pooled = rows => report(rows).find(r => r.workload === 'all' && !r.round && r.full);

test('both price scenarios include every measured charge and solve for a 30% reduction', () => {
  const results = report();
  assert.equal(results.length, 12);
  for (const workload of ['all', 'code']) for (const round of [1, 2, 0]) for (const full of [false, true]) {
    const row = results.find(r => r.workload === workload && r.round === round && r.full === full);
    const count = round ? 1 : 2;
    assert.deepEqual([row.beforeMissing, row.afterMissing], [count, count]);
    for (const [arm, prefix] of [['baseline','before'], ['optimized','after']]) {
      let spend = 0, passed = 0;
      for (const r of data.rows) {
        if (r.agent !== 'claude' || r.arm !== arm || (round && r.round !== round) ||
            (workload === 'code' && r.workload !== 'code')) continue;
        if (r.passed) passed++;
        for (const c of r.calls) spend += c.extraCost +
          (c.input + c.output * 4 + c.cacheWrite * 1.25 + c.cacheRead * (full ? 1 : 0.1)) / 1e6;
      }
      assert.equal(row[prefix + 'Pass'], passed);
      close(row[prefix + 'Spend'], spend);
    }
    if (workload === 'code' && round === 1) {
      assert.deepEqual([row.beforePass, row.afterPass, row.required, row.perMissing], [0, 0, null, null]);
    } else {
      assert.ok(row.required > 0);
      const originalUnit = (row.beforeSpend + row.required) / row.beforePass;
      close(1 - (row.afterSpend / row.afterPass) / originalUnit, 0.3);
      close(row.perMissing * count, row.required);
    }
  }
});

test('the pooled calculation combines measured spend and passed attempts before solving', () => {
  const results = report();
  for (const workload of ['all', 'code']) for (const full of [false, true]) {
    const group = results.filter(r => r.workload === workload && r.full === full);
    const [a,b,both] = [1,2,0].map(round => group.find(r => r.round === round));
    for (const key of ['beforePass','afterPass','beforeSpend','afterSpend','beforeMissing','afterMissing']) {
      close(a[key] + b[key], both[key]);
    }
  }
  const x = pooled();
  close(x.beforeSpend, 0.375222);
  close(x.afterSpend, 0.344652);
  close(x.perMissing, 0.03512328571428571);
  const y = results.find(r => r.workload === 'all' && !r.full && !r.round);
  close(y.perMissing, 0.0185835112244898);
});

test('a costlier failed attempt lowers the threshold on the original side and raises it on the filter side', () => {
  function withFee(arm, fee) {
    const rows = structuredClone(data.rows);
    const failed = rows.find(r => r.agent === 'claude' && r.status === 'unmetered' && r.arm === arm);
    failed.calls[0].extraCost += fee;
    return pooled(rows);
  }
  const base = pooled();
  const a = withFee('baseline', 0.01);
  const b = withFee('optimized', 0.01);
  close(a.required, base.required - 0.01);
  assert.ok(b.required > base.required);
  const enough = withFee('baseline', 1);
  assert.deepEqual([enough.required, enough.perMissing], [0, 0]);
});

test('zero successes on either side withhold the threshold, and one-sided gaps are excluded', () => {
  for (const arm of ['baseline','optimized']) {
    const rows = structuredClone(data.rows);
    for (const r of rows) if (r.agent === 'claude' && r.arm === arm) {
      r.passed = false;
      r.working = false;
    }
    assert.ok(report(rows).every(r => r.required === null && r.perMissing === null));
    for (const r of rows) if (r.arm === arm && r.status === 'unmetered') {
      r.status = 'invalid';
      r.failure = null;
    }
    assert.deepEqual(report(rows), []);
  }
});
