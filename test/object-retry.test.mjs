import assert from 'node:assert/strict';
import test from 'node:test';
import { readText } from '../eval/run.mjs';
import { published } from '../eval/agent/installed/evidence.mjs';
import { report } from '../eval/agent/object-retry/run.mjs';

const scores = await report();
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12);

test('the original charged path and all three unaffected workloads match the frozen study', async () => {
  const { results } = await published();
  for (const agent of ['codex', 'claude']) for (const band of ['observed', 'full']) {
    const prior = results[agent][band], view = scores[agent][band];
    for (const key of ['code', 'writing', 'classification']) {
      assert.deepEqual(view[key], prior[key]);
      assert.deepEqual(view[key].baseline, view[key].optimized);
    }
    const { wrong, tokens, ...baseline } = view.extraction.baseline;
    assert.deepEqual(baseline, prior.retry.baseline);
    assert.equal(wrong, agent === 'codex' ? 2 : 0);
    assert.equal(tokens, baseline.input + baseline.output + baseline.cacheRead + baseline.cacheWrite);
  }
});

test('the object consumer avoids 43 retries while accepting two more wrong values and losing one success', () => {
  for (const [agent, expected] of [
    ['codex', [[24, 8, 13, 15, 1, 1, 128713, 85734], [21, 9, 12, 14, 0, 0, 112694, 85853]]],
    ['claude', [[31, 1, 2, 15, 1, 0, 52427, 26948], [31, 1, 4, 16, 0, 0, 52406, 26948]]],
  ]) {
    for (const band of ['observed', 'full']) {
      const r = scores[agent][band].extraction;
      assert.deepEqual(r.byRepeat.map(({ baseline: b, optimized: o, lost }) =>
        [b.calls, b.first, b.success, o.first, o.stillWrong, lost, b.tokens, o.tokens]), expected);
      assert.equal(r.lost, agent === 'codex' ? 1 : 0);
      assert.equal(r.optimized.stillWrong, 1);
      for (const v of [r, ...r.byRepeat]) {
        const { baseline: b, optimized: o } = v;
        assert.equal(o.first, o.success);
        assert.equal(o.calls, o.attempts);
        assert.equal(o.changed, b.calls - o.calls);
        assert.equal(o.wrong, o.attempts - o.success);
        assert.equal(o.cacheRead, 0);
        for (const side of [b, o]) {
          const spend = (side.input + 4 * side.output + (band === 'observed' ? 0.1 : 1) * side.cacheRead) / 1e6;
          assert.equal(side.cacheWrite + side.extraCost, 0);
          close(side.variableCost, spend);
          close(side.costPerSuccess, spend / side.success);
        }
        close(v.savings, 1 - o.costPerSuccess / b.costPerSuccess);
      }
    }
    const { observed, full } = scores[agent];
    assert.equal(observed.extraction.meetsTarget, agent === 'claude');
    assert.ok(full.extraction.meetsTarget);
    assert.equal(observed.extraction.optimized.variableCost, agent === 'codex' ? 0.174977 : 0.057292);
  }
});

test('the additional evidence admits only the 37 recorded boolean pairs', async () => {
  const rows = JSON.parse(await readText(new URL('../eval/agent/object-retry/observations.json', import.meta.url)));
  assert.equal(rows.length, 37);
  assert.ok(rows.every(pair => pair.length === 2 && pair.every(v => typeof v === 'boolean')));
  for (const edit of [
    data => data.pop(),
    data => data[0].push('unapproved'),
    data => { data[0][1] = !data[0][1]; },
  ]) {
    const copy = structuredClone(rows);
    edit(copy);
    await assert.rejects(report(copy), /Inconsistent/);
  }
});
