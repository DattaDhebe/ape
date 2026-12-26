import test from 'node:test';
import assert from 'node:assert/strict';
import math from '../docs/repeat/math.js';
import { decision } from '../scripts/export-repeat.mjs';

const { compare } = math;
const usage = { input: 100, output: 20, cacheRead: 90, cacheWrite: 4, extraCost: 0 };
const rates = { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 };
const agent = 'codex';
const generated = (id, pass) => ({ id, pass, status: 'generated', usage: { ...usage } });
const replay = (id, pass) => ({ id, pass, status: 'reused', usage: null });
const data = () => ({
  rates, workloads: { a: 'code', b: 'classification' },
  blocks: [
    { agent, arm: 'original', repeat: 1,
      trials: [generated('a', false), generated('b', true), generated('a', true), generated('b', false)] },
    { agent, arm: 'reuse', repeat: 1,
      trials: [generated('a', false), generated('b', true), replay('a', false), replay('b', true)] },
    { agent, arm: 'reuse', repeat: 2,
      trials: [generated('b', true), generated('a', true), replay('b', true), replay('a', true)] },
    { agent, arm: 'original', repeat: 2,
      trials: [generated('b', true), generated('a', false), generated('b', true), generated('a', true)] },
  ],
});

test('duplicate calls can be free and wrong, and offsetting matched changes are still losses', () => {
  const sample = data();
  const r = compare(sample, { agent, repeat: 1 });
  assert.deepEqual(r.arm, { attempts: 4, passed: 2, calls: 2, replayed: 2, wrongReplays: 1,
    input: 200, output: 40, cacheRead: 180, cacheWrite: 8, unmetered: 0, cost: 0.000388, perSuccess: 0.000194 });
  assert.equal(r.base.passed, 2);
  assert.deepEqual([r.gained, r.lost, r.savings], [1, 1, 0.5]);
  assert.match(decision(sample, agent, 'all', 'all'), /lost pass/);
  assert.match(decision(sample, agent, 'all', 'first'), /below 30%/);
  const d = compare(sample, { agent, repeat: 1, part: 'duplicates' });
  assert.deepEqual([d.arm.cost, d.arm.perSuccess, d.savings], [0, 0, 1]);
  assert.equal(compare(sample, { agent, base: 'reuse', arm: 'original', part: 'duplicates' }).savings, null);
  const code = compare(sample, { agent, repeat: 1, part: 'duplicates', workload: 'code' });
  assert.deepEqual([code.arm.cost, code.arm.perSuccess, code.savings], [0, null, null]);
  assert.equal(compare(sample, { agent, repeat: 1, part: 'first', workload: 'code' }).savings, null);
});

test('full-price input counts reads and writes once, and pooled savings use ratios of totals', () => {
  const sample = data();
  const r = compare(sample, { agent, price: 'full' });
  assert.equal(r.base.cost, 8 * 274 / 1e6);
  assert.equal(r.arm.cost, 4 * 274 / 1e6);
  assert.equal(r.gained, 2);
  assert.equal(r.lost, 1);
  assert.equal(r.arm.passed, 6);
  assert.equal(r.base.passed, 5);
  assert.ok(Math.abs(r.savings - (1 - 5 / 12)) < 1e-12);
  sample.blocks[0].trials[0].usage.extraCost = 1;
  assert.equal(compare(sample, { agent }).base.cost, 1 + 8 * 194 / 1e6);
});

test('unknown charges invalidate the affected totals and never become free calls', () => {
  const sample = data();
  Object.assign(sample.blocks[0].trials[0], { usage: null, status: 'unmetered' });
  const { base, savings } = compare(sample, { agent });
  assert.deepEqual([base.calls, base.unmetered, base.cost, base.perSuccess, savings], [8, 1, null, null, null]);
  assert.ok(compare(sample, { agent, repeat: 2 }).base.cost > 0);
  assert.match(decision(sample, agent, 'classification', 'all'), /unknown charge/);
});

test('unpaired, omitted or ambiguous subsets cannot silently change a comparison', () => {
  for (const options of [{ workload: 'other' }, { price: 'custom' }, { part: 'recent' }, { repeat: 3 }]) {
    assert.throws(() => compare(data(), { agent, ...options }));
  }
  const sample = data();
  sample.blocks[1].trials.reverse();
  assert.throws(() => compare(sample, { agent }), /Unpaired/);
  sample.blocks[1].trials.pop();
  assert.throws(() => compare(sample, { agent }), /Unpaired/);
  sample.blocks.splice(1, 1);
  assert.throws(() => compare(sample, { agent }), /Missing/);
});

test('a target needs both prices and rounds, regardless of pooled savings', () => {
  const sample = data();
  for (const b of sample.blocks) for (const t of b.trials) {
    t.pass = true;
    if (t.usage) t.usage = { ...usage, input: b.arm === 'original' ? 996 : 696, output: 1, cacheRead: 0, cacheWrite: 0 };
  }
  assert.equal(decision(sample, agent, 'all', 'all'), '≥50%');
  assert.equal(decision(sample, agent, 'all', 'first'), '≥30%');
  sample.blocks[1].trials[0].usage.cacheRead = 1;
  assert.equal(decision(sample, agent, 'all', 'first'), 'below 30%');
  sample.blocks[1].trials[0].usage.cacheRead = 900;
  assert.match(decision(sample, agent, 'all', 'first'), /opposite signs/);
});
