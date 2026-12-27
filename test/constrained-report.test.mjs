import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/constrained/run.mjs';
import { csv, saving, summarize, validate } from '../eval/agent/constrained/report.mjs';

const study = await protocol();
const trial = (arm, { language, task, id }) => ({ language, task, id, pass: true, status: 'complete',
  charge: { input: arm === 'baseline' ? 900 : 300, cacheRead: 100, cacheWrite: 0, output: 10, extraCost: 0 } });
const data = study.blocks.map(({ agent, arm, repeat, schedule }) => ({
  hash: study.hash, agent, arm, repeat, trials: schedule.map(t => trial(arm, t)),
}));
const select = (data, arm, repeat, index = 0) => {
  const t = data.find(b => b.agent === 'codex' && b.arm === arm && b.repeat === repeat);
  return t.trials[repeat === 1 ? index : 59 - index];
};

test('two complete price comparisons for every agent, language, task, round and pool', () => {
  assert.equal(study.hash, '389671d50b366b77182dafce17520c80d77554b966bff68182fa8db3a66602fa');
  const rows = summarize(study, data);
  assert.equal(rows.length, 72);
  assert.ok(rows.every(r => r.target && r.stretch));
  assert.deepEqual(rows.map(r => r.repeat).slice(0, 3), [0, 1, 2]);
  assert.equal(rows[0].baseline.discounted, 0.0095);
  assert.equal(rows[0].optimized.full, 0.0044);
  assert.equal(rows[0].baseline.passes, 10);
  assert.equal(rows[0].optimized.tokens, 4100);
  assert.equal(csv(rows).trim().split('\n').length, 145);
});

test('a single paired loss prevents a target even with equal counts and strong savings', () => {
  const copy = structuredClone(data);
  select(copy, 'baseline', 2).pass = false;
  select(copy, 'optimized', 2, 2).pass = false;
  const [pool, first, second] = summarize(study, copy);
  assert.deepEqual([pool.lost, pool.gained, first.lost, second.gained], [1, 1, 0, 1]);
  assert.equal(pool.baseline.passes, pool.optimized.passes);
  assert.ok(saving(pool, 'full') > 0.5);
  assert.ok(!pool.target && !first.target && !second.stretch);
});

test('both input prices and each repeat must meet the threshold', () => {
  const copy = structuredClone(data);
  for (let k = 0; k < 10; k += 2) {
    select(copy, 'optimized', 2, k).charge.cacheRead += 800;
  }
  const [pool, first, second] = summarize(study, copy);
  assert.ok(saving(first, 'full') > 0.50);
  assert.ok(saving(second, 'discounted') > 0.30);
  assert.ok(saving(second, 'full') < 0);
  assert.equal(pool.target, false);
});

test('no passes means undefined savings and all failed output still counts', () => {
  const copy = structuredClone(data);
  for (let k = 0; k < 10; k += 2) {
    const r = select(copy, 'baseline', 1, k);
    r.status = 'limit';
    r.pass = false;
    r.charge.output = k ? 128 : 90;
  }
  const rows = summarize(study, copy);
  const [pool, first] = rows;
  assert.equal(pool.target, false);
  assert.equal(first.baseline.output, 602);
  assert.equal(first.baseline.limit, 4);
  assert.equal(first.baseline.incomplete, 1);
  assert.equal(saving(first, 'full'), null);
  const [keys, , , row] = csv(rows).split('\n').map(r => r.split(','));
  assert.equal(row[keys.indexOf('baseline_per_success_usd')], '');
  assert.equal(row[keys.indexOf('savings_pct')], '');
});

test('replay rejects private content, extra attempts, gaps and impossible usage', () => {
  for (const change of [
    d => d.pop(), d => d[0].trials.reverse(), d => d[0].trials.push({}),
    d => { d[0].trials[0].answer = 'example'; },
    d => { d[0].trials[0].charge.input = -1; },
    d => { d[0].trials[0].charge.output = 129; },
    d => { d[0].trials[0].charge.output = 128; },
    d => { d[0].trials[0].status = 'exit'; },
    d => { d[0].trials[0].charge.extraCost = 2; },
    d => { d[0].hash = 'x'; },
  ]) {
    const copy = structuredClone(data);
    change(copy);
    assert.throws(() => validate(study, copy));
  }
});
