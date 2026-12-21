import assert from 'node:assert/strict';
import test from 'node:test';
import { ceilings } from '../eval/agent/precheck/sensitivity.mjs';
import { frozen, published } from '../eval/agent/precheck/evidence.mjs';
import { source } from '../eval/agent/precheck/run.mjs';

const sum = (rows, field) => rows.reduce((n, row) => n + row[field], 0);
function close(actual, expected) {
  if (expected === null) return assert.equal(actual, null);
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-11);
}

test('the first-read public comparison reconciles all attempts and charges independently at both prices', async () => {
  const study = await frozen();
  const { blocks } = JSON.parse(await source('evidence.json'));
  const { results, qualifies } = await published();
  assert.equal(blocks.length, 8);
  assert.equal(blocks.flatMap(b => b.trials).length, 144);
  for (const [i, { trials }] of blocks.entries()) {
    assert.deepEqual(trials.map(t => t.id), study.blocks[i].schedule.map(t => t.id));
  }
  assert.deepEqual(qualifies, { codex: false, claude: false });
  for (const agent of ['codex', 'claude']) for (const price of ['observed', 'cold']) {
    for (const workload of ['code', 'extraction', 'classification', 'writing']) {
      const items = study.items.filter(t => t.workload === workload);
      const group = results[price][agent][workload];
      for (const row of [...group.byRepeat, group]) {
        const costs = [];
        for (const arm of ['baseline', 'optimized']) {
          const records = blocks.filter(b => b.agent === agent && b.arm === arm &&
            (row === group || b.repeat === row.repeat)).flatMap(b => b.trials)
            .filter(t => items.some(item => item.id === t.id));
          const total = row[arm];
          const n = items.length * (row === group ? 2 : 1);
          const wins = records.filter(t => t.pass).length;
          const known = records.filter(t => t.status !== 'unmetered');
          const calls = records.flatMap(t => t.calls);
          assert.deepEqual([records.length, total.attempts, total.first, total.success, total.calls, total.unknownCalls],
            [n, n, wins, wins, calls.length, n - known.length]);
          assert.equal(total.firstAccuracy, wins / n);
          assert.equal(total.eventualAccuracy, wins / n);
          assert.equal(total.setup, 0);
          assert.equal(total.shown, records.filter(t => t.shownAt !== null).length);
          assert.equal(total.publicFailed, known.filter(t => t.publicPassed === false).length);
          assert.equal(total.publicPassed, known.filter(t => t.publicPassed === true).length);
          if (workload !== 'code' || arm === 'baseline') assert.equal(total.shown, 0);
          for (const trial of known) {
            const item = items.find(t => t.id === trial.id);
            const saved = trial.tools.some(t => t.tool === 'write_file' && t.ok && t.bytes > 0);
            assert.equal(trial.pass, trial.status === 'complete' && trial.grade &&
              (workload === 'code' ? saved && trial.publicPassed === true : item.inline || trial.consulted));
          }
          for (const k of ['input', 'output', 'cacheRead', 'cacheWrite', 'extraCost']) {
            assert.equal(total[k], sum(calls, k));
          }
          const spend = calls.reduce((n, c) => n + c.extraCost +
            (c.input + 4 * c.output + (price === 'observed' ?
              c.cacheRead / 10 + c.cacheWrite * 1.25 : c.cacheRead + c.cacheWrite)) / 1e6, 0);
          close(total.variableCost, spend);
          close(total.projectedCost, known.length < n ? null : spend * 200 / n);
          const perPass = wins && known.length === n ? spend / wins : null;
          close(total.costPerSuccess, perPass);
          costs.push(perPass);
        }
        const [a, b] = costs;
        close(row.savings, a && b !== null ? 1 - b / a : null);
        if (workload !== 'code' || !row.optimized.shown || row.savings === null || row.savings < 0.3 ||
            row.optimized.first < row.baseline.first) assert.equal(row.meetsTarget, false);
      }
    }
  }
});

test('a ceiling streak counts once per attempt and never crosses sessions or shorter calls', () => {
  const task = (pass, ...counts) => ({ pass, calls: counts.map(output => ({ output })) });
  const trials = [
    task(true, 5, 10), task(false, 10, 8, 10),
    task(true, 2, 10, 10, 10, 9), task(false, 10, 10),
    { status: 'unmetered', calls: [] },
  ];
  assert.deepEqual(ceilings([{ trials }], 10), {
    attempts: 5, incomplete: 1, hit: 4, hitPass: 2, streak: 2, streakPass: 1, laterCalls: 2, laterOutput: 19,
  });
  assert.throws(() => ceilings([{ trials }], 9), /Out-of-range/);
  assert.throws(() => ceilings([], null), /limit/);
});

test('leaving out a repair removes its sessions on both sides in both repeats', async () => {
  const { blocks } = JSON.parse(await source('evidence.json'));
  const { results } = await published();
  for (const [price, band] of Object.entries(results)) for (const [agent, { code }] of Object.entries(band)) {
    assert.deepEqual(code.omissions.map(r => r.omitted), Array.from({ length: 6 }, (_, i) => 'precheck-code-0' + (i + 1)));
    for (const subset of code.omissions) {
      const values = [];
      for (const arm of ['baseline', 'optimized']) {
        const kept = blocks.filter(b => b.agent === agent && b.arm === arm).flatMap(b => b.trials)
          .filter(t => t.id.startsWith('precheck-code-') && t.id !== subset.omitted);
        const spend = kept.flatMap(t => t.calls).reduce((n, c) => n + c.extraCost +
          (c.input + c.output * 4 + (price === 'observed' ? c.cacheRead / 10 + c.cacheWrite * 1.25 :
            c.cacheRead + c.cacheWrite)) / 1e6, 0);
        const first = kept.filter(t => t.pass).length;
        const expected = first && kept.every(t => t.status !== 'unmetered') ? spend / first : null;
        assert.equal(kept.length, 10);
        assert.equal(subset[arm].attempts, kept.length);
        assert.equal(subset[arm].first, first);
        close(subset[arm].costPerSuccess, expected);
        values.push(expected);
      }
      const [a, b] = values;
      close(subset.savings, a && b !== null ? 1 - b / a : null);
    }
  }
});
