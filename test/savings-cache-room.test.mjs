import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../savings/periods.mjs';
import view from '../docs/savings/app.js';

const now = new Date(2027, 1, 1).getTime(); // Monday, also the first of the month.
const usage = { input: 100, output: 20, cacheRead: 100, cacheWrite: 40, extraCost: 0.00006 };
const tag = { at: now, session: 'one', attempt: 1, task: 1 };
const paid = { ...tag, kind: 'usage', usage };
const pass = { ...tag, kind: 'pass' };
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-13);

test('only paid fresh inputs of tasks opened in the period affect its theoretical ceiling', () => {
  const events = [
    { ...paid, at: now - 1 }, { ...tag, kind: 'retry' },
    { ...paid, attempt: 2 }, { ...pass, attempt: 2 },
    { ...paid, task: 2 }, { ...pass, kind: 'fail', task: 2 },
    { ...paid, task: 3, kind: 'reuse' }, { ...pass, task: 3 },
    { ...paid, session: 'two' }, { ...pass, session: 'two' },
    { at: now, session: 'one', kind: 'usage', usage }, // Unrated native turn.
  ];
  const data = summarize(events, { now });
  assert.ok(view.valid(data));
  const { session, week, month } = data.periods;
  assert.deepEqual(week.quality, month.quality);
  for (const [row, calls] of [[session,3],[week,2],[month,2]]) {
    const q = row.quality;
    assert.equal(q.passed,2);
    assert.equal(q.freshInput,100*calls);
    close(q.spend,0.0003*calls);
    const limit = view.cacheCeiling(q,data.rates);
    // Only the fresh-input price changes, while all outputs, reads, writes
    // and per-call fees still count, even for the failed task and retry.
    const repriced = (10 + 80 + 10 + 50 + 60) * calls / 1e6;
    close(q.costPerSuccess - limit.perSuccess,repriced / 2);
    assert.equal(limit.percent,'30%');
    assert.match(limit.goal,/threshold/);
  }
});

test('a custom discount is bounded by actual spend and cannot be negative', () => {
  for (const [input, cacheRead, expected] of [[2,.25,.000175], [1,1,0], [1,4,0], [0,0,0]]) {
    const rates = { ...view.example.rates, input, cacheRead };
    const data = summarize([paid,pass], { now,rates });
    assert.ok(view.valid(data));
    const q = data.periods.session.quality;
    const limit = view.cacheCeiling(q,rates);
    close(limit.perSuccess, expected);
    assert.ok(limit.perSuccess >= 0 && limit.perSuccess <= q.costPerSuccess);
    assert.match(limit.goal,expected ? /within/ : /falls short/);
  }
  const rates = { input: 0.001, output: 0, cacheRead: 0, cacheWrite: 0 };
  const data = summarize([{ ...paid, usage: { ...usage, extraCost: 0 } },pass], { now,rates });
  const q = data.periods.session.quality;
  assert.equal(view.cacheCeiling(q,rates).percent,'100%');
  assert.equal(view.cacheCeiling({ ...q, spend: 0, costPerSuccess: 0 },rates),null);
});

test('invalid counters, incompatible spend and unsupported rates invalidate new snapshots', () => {
  for (const change of [
    q => q.freshInput = -1, q => q.freshInput = 1.5, q => q.freshInput = null,
    q => q.freshInput = '100', q => q.freshInput = NaN, q => q.freshInput = Infinity,
    q => q.freshInput = Number.MAX_SAFE_INTEGER + 1, q => q.freshInput = 261,
    q => q.replays = 1, q => q.spend = q.costPerSuccess = 0.00009,
    q => q.fullInputSpend = q.fullInputPerSuccess = 0.00009,
    (_,rates) => rates.input = -1, (_,rates) => rates.cacheRead = 1e7,
  ]) {
    const data = summarize([paid,pass], { now });
    assert.ok(view.valid(data));
    change(data.periods.week.quality, data.rates);
    assert.equal(view.valid(data),false);
  }
});
