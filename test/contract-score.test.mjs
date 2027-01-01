import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compare, summarize } from '../docs/scope/contract-score.mjs';

const plan = JSON.parse(readFileSync(new URL('../eval/agent/reply-contract/plan.json', import.meta.url)));
const call = input => ({ input, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
function fixture() {
  const rows = [];
  for (const agent of Object.keys(plan.agents)) for (let round = 1; round <= plan.rounds; round++) {
    for (const arm of plan.arms) for (const id of plan.order) {
      const [workload, language] = id.split('-');
      const input = { original: 96, repeat: 96, current: 76, conditional: agent === 'codex' ? 66 : 46 }[arm];
      const kind = workload === 'code' ? 'plain' : workload === 'writing' ? 'prose' : 'exact';
      rows.push({ agent, arm, round, workload, language, id, matched: true, passed: true,
        status: 'complete', calls: [call(input)], kind, working: workload === 'code' });
    }
  }
  return rows;
}
const find = (rows, key) => rows.find(r => Object.keys(key).every(k => r[k] === key[k]));
const close = (n, expected) => assert.ok(Math.abs(n - expected) < 1e-12);
const all = { agent: 'codex', workload: 'all', round: 0 };
const writing = { ...all, workload: 'writing', round: 1 };
const reply = { ...writing, arm: 'conditional', id: 'writing-ja' };
const gap = { status: 'unmetered', kind: 'failed', passed: false, calls: [] };

test('all four setups use the frozen grid in deterministic order, independent of trial order', () => {
  const rows = fixture(), stats = summarize(rows), changes = compare(rows);
  assert.equal(rows.length, 512);
  const keys = [];
  for (const agent of ['codex', 'claude']) for (const workload of ['code', 'extraction', 'classification', 'writing', 'all']) {
    for (const round of [1, 2, 3, 4, 0]) keys.push({ agent, workload, round });
  }
  assert.deepEqual(stats.map(({ agent, workload, round, arm }) => ({ agent, workload, round, arm })),
    keys.flatMap(key => plan.arms.map(arm => ({ ...key, arm }))));
  assert.deepEqual(changes.map(({ agent, workload, round }) => ({ agent, workload, round })), keys);
  assert.deepEqual(summarize(rows.reverse()), stats);
  assert.deepEqual(compare(rows), changes);
  assert.deepEqual(find(stats, { ...all, arm: 'original' }), {
    ...all, arm: 'original', attempts: 64, passed: 64, matched: true, measured: 64, missing: 0,
    input: 6144, read: 0, write: 0, output: 64, tokens: 6208, spend: 0.0064, fullSpend: 0.0064,
    unit: 0.0001, fullUnit: 0.0001,
  });
  for (const change of changes) {
    assert.equal(change.baseline, 'original');
    assert.equal(change.optimized, 'conditional');
    assert.equal(change.gained, 0);
    assert.equal(change.lost, 0);
    close(change.saved, change.agent === 'codex' ? 0.3 : 0.5);
    assert.equal(change.fullSaved, change.saved);
    assert.equal(change.decision, change.agent === 'codex' ? 'target' : 'stretch');
  }
});

test('each comparison uses only its two named arms, in the requested direction', () => {
  const rows = fixture();
  Object.assign(find(rows, { ...reply, arm: 'repeat' }), gap);
  assert.equal(find(compare(rows), all).decision, 'target');
  assert.equal(find(compare(rows, 'repeat'), all).decision, 'inconclusive');
  const change = find(compare(rows, 'current', 'conditional'), all);
  assert.equal(change.baseline, 'current');
  assert.equal(change.decision, 'miss');
  close(change.saved, 0.125);
  close(find(compare(rows, 'conditional', 'current'), all).saved, 1 - 80 / 70);
  assert.throws(() => compare(rows, 'current', 'current'), /arm/);
  assert.throws(() => compare(rows, 'other'), /arm/);
  assert.throws(() => compare(rows, 'current', 'other'), /arm/);
});

test('charge failed attempts once at both cache prices and keep zero-success unit costs undefined', () => {
  const rows = fixture(), row = find(rows, reply), key = { ...writing, arm: 'conditional' };
  Object.assign(row, { status: 'limit', kind: 'failed', passed: false,
    calls: [{ input: 4, cacheRead: 20, cacheWrite: 8, output: 7, extraCost: 0.001 }] });
  const stats = find(summarize(rows), key);
  assert.equal(stats.attempts, 4);
  assert.equal(stats.measured, 4);
  assert.equal(stats.passed, 3);
  assert.equal(stats.tokens, 3 * 67 + 39);
  close(stats.unit, ((210 + 4 + 2 + 10 + 28) / 1e6 + 0.001) / 3);
  close(stats.fullUnit, stats.unit + 18 / 3e6);
  for (const r of rows.filter(r => r.workload === 'writing' && r.arm === 'conditional')) {
    Object.assign(r, { status: 'exit', kind: 'failed', passed: false });
  }
  const failed = find(summarize(rows), key);
  assert.ok(failed.spend > 0);
  assert.equal(failed.unit, null);
  assert.equal(failed.fullUnit, null);
  for (const result of [compare(rows), compare(rows, 'conditional', 'original')]) {
    const change = find(result, writing);
    assert.equal(change.saved, null);
    assert.equal(change.fullSaved, null);
    assert.equal(change.decision, 'inconclusive');
  }
});

test('missing charges and unmatched conditions block dependent comparisons', () => {
  const rows = fixture();
  Object.assign(find(rows, reply), gap);
  const stats = find(summarize(rows), { ...all, arm: 'conditional' });
  assert.equal(stats.measured, 63);
  assert.equal(stats.missing, 1);
  for (const k of ['input', 'read', 'write', 'output', 'tokens', 'spend', 'fullSpend', 'unit', 'fullUnit']) {
    assert.equal(stats[k], null);
  }
  const unmatched = fixture();
  for (const arm of plan.arms) find(unmatched, { ...reply, arm }).matched = false;
  assert.equal(find(summarize(unmatched), { ...all, arm: 'current' }).matched, false);
  for (const changes of [compare(rows), compare(unmatched)]) {
    for (const key of [writing, { ...writing, round: 0 }, { ...all, round: 1 }, all]) {
      const change = find(changes, key);
      assert.equal(change.decision, 'inconclusive');
      assert.equal(change.saved, null);
      assert.equal(change.fullSaved, null);
    }
    assert.equal(find(changes, { ...writing, round: 2 }).decision, 'target');
    assert.equal(find(changes, { ...all, agent: 'claude' }).decision, 'stretch');
  }
});

test('first-pass losses stay visible even if a different language or round gains a pass', () => {
  const rows = fixture();
  find(rows, reply).passed = false;
  for (const round of [1, 2]) {
    const original = find(rows, { ...reply, arm: 'original', id: 'writing-fr', round });
    original.passed = false;
    const changes = compare(rows.reverse());
    for (const key of [{ ...writing, round: 0 }, all]) {
      const pooled = find(changes, key);
      assert.equal(pooled.gained, 1);
      assert.equal(pooled.lost, 1);
      close(pooled.saved, 0.3);
      assert.equal(pooled.decision, 'miss');
    }
    original.passed = true;
  }
});

test('savings must hold at both prices, for each round and each workload', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'conditional')) r.calls[0].input = 16;
  const c = find(rows, reply).calls[0];
  c.cacheRead = 240;
  const rates = compare(rows), first = find(rates, writing);
  assert.ok(first.saved > 0.5 && first.fullSaved < 0.3);
  assert.equal(first.decision, 'inconclusive');
  assert.equal(find(rates, all).decision, 'inconclusive');
  c.cacheRead = 0;
  c.input = 256;
  const split = compare(rows);
  assert.equal(find(split, writing).decision, 'miss');
  for (const key of [{ ...writing, round: 0 }, { ...all, round: 1 }, all]) {
    const pooled = find(split, key);
    assert.ok(pooled.saved >= 0.5);
    assert.equal(pooled.decision, 'inconclusive');
  }
  assert.equal(find(split, { ...all, agent: 'claude' }).decision, 'stretch');
});

test('reject incomplete, duplicate, inconsistent or invalid rows before aggregation', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /512/);
  assert.throws(() => compare([rows[1], ...rows.slice(1)]), /Duplicate/);
  const changed = patch => summarize([{ ...rows[0], ...patch }, ...rows.slice(1)]);
  assert.throws(() => changed({ matched: false }), /match/);
  for (const patch of [{ agent: 'other' }, { arm: 'other' }, { round: 0 }, { workload: 'all' },
    { language: 'de' }, { id: 'code-fr' }, { matched: 1 }, { passed: 'true' }, { working: 1 },
    { status: 'unknown' }, { kind: 'unknown' }, { status: 'exit' }, { ...gap, passed: true },
    { calls: [] }, { ...gap, calls: [call(1)] }, { calls: [call(1), call(2)] }]) {
    assert.throws(() => changed(patch));
  }
  for (const patch of [{ input: 0 }, { output: 0 }, { cacheRead: 0.5 }, { cacheWrite: -1 },
    { extraCost: Infinity }, { extraCost: -1 }, { tokens: 5 }, { input: Number.MAX_SAFE_INTEGER }]) {
    assert.throws(() => changed({ calls: [{ ...call(1), ...patch }] }));
  }
});
