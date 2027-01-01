import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, summarize, compare } from '../docs/catalog/score.mjs';

function fixture() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const workload of ['code', 'extraction', 'classification', 'writing']) {
    for (const round of [1, 2]) for (const language of ['en', 'es']) for (const arm of ['original', 'installed', 'packed']) {
      const edit = workload === 'code';
      const input = arm === 'original' ? 96 : arm === 'installed' ? 76 : agent === 'codex' ? 66 : 46;
      const calls = (edit ? ['edit', 'check', 'final'] : ['final']).map(action =>
        ({ input, output: 1, cacheRead: 0, cacheWrite: 0, extraCost: 0, action }));
      rows.push({ agent, workload, language, round, arm, matched: true, missing: false, status: 'complete',
        edited: edit, firstWorking: edit, working: edit, verified: edit, passed: true, calls });
    }
  }
  return rows;
}

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12);
const slice = (rows, keys) => rows.find(r => Object.keys(keys).every(k => r[k] === keys[k]));
const writing = { agent: 'codex', workload: 'writing' };
const answer = { ...writing, round: 1, language: 'en', arm: 'packed' };
const change = { ...writing, round: 0, baseline: 'original' };

test('catalog compares setups independently by agent, workload and round, including exact thresholds', () => {
  const rows = fixture();
  assert.equal(validate(rows), true);
  const stats = summarize(rows), prices = compare(rows);
  assert.equal(stats.length, 90);
  assert.equal(prices.length, 60);
  assert.deepEqual(summarize(rows.reverse()), stats);
  assert.deepEqual(compare(rows), prices);
  assert.deepEqual(slice(stats, { ...writing, round: 0, arm: 'packed' }), {
    ...writing, round: 0, arm: 'packed', attempts: 4, passed: 4, matched: true,
    tokens: 268, spend: 0.00028, unit: 0.00007, fullSpend: 0.00028, fullUnit: 0.00007,
  });
  for (const c of prices) {
    const amount = c.agent === 'codex' ? 70 : 50;
    close(c.saved, 1 - amount / (c.baseline === 'original' ? 100 : 80));
    assert.equal(c.fullSaved, c.saved);
    assert.equal(c.decision, c.agent === 'codex' ?
      (c.baseline === 'original' ? 'target' : 'miss') : (c.baseline === 'original' ? 'stretch' : 'target'));
  }
});

test('all calls on failed sessions count, including cache writes, reads and fees', () => {
  const rows = fixture();
  const row = slice(rows, answer);
  Object.assign(row, { passed: false, status: 'limit' });
  row.calls[0].action = 'read';
  row.calls.push({ action: 'limit', input: 4, output: 1024, cacheRead: 20, cacheWrite: 8, extraCost: 0.001 });
  const stats = slice(summarize(rows), { ...writing, round: 1, arm: 'packed' });
  assert.equal(stats.tokens, 134 + 4 + 1024 + 20 + 8);
  assert.equal(stats.passed, 1);
  assert.equal(stats.unit, stats.spend);
  close(stats.unit, (140 + 4 + 4096 + 2 + 10) / 1e6 + 0.001);
  close(stats.fullUnit, stats.unit + 18 / 1e6);
  assert.ok(slice(compare(rows), change).saved < 0);
});

test('catalog never credits a pooled gain that masks a lost pass, even with another pass gained', () => {
  const rows = fixture();
  slice(rows, answer).passed = false;
  slice(rows, { ...answer, arm: 'original', round: 2 }).passed = false;
  const pooled = slice(compare(rows), change);
  assert.equal(pooled.lost, 1);
  assert.equal(pooled.gained, 1);
  close(pooled.saved, 0.3);
  assert.equal(pooled.decision, 'miss');
});

test('catalog checks both cache prices, each round and each workload before a combined claim', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'packed')) r.calls.forEach(c => { c.input = 26; });
  slice(rows, answer).calls[0].cacheRead = 90;
  const view = compare(rows);
  const round = slice(view, { ...change, round: 1 });
  assert.ok(round.saved > 0.5 && round.fullSaved < 0.3);
  assert.equal(round.decision, 'inconclusive');
  assert.equal(slice(view, change).decision, 'inconclusive');
  assert.equal(slice(view, { ...change, workload: 'all' }).decision, 'inconclusive');
  assert.equal(slice(view, { ...change, workload: 'code' }).decision, 'stretch');
});

test('unmetered calls, unmatched openings and zero passes have distinct accounting', () => {
  const rows = fixture();
  const key = { ...writing, arm: 'packed', round: 1 };
  const row = slice(rows, answer);
  Object.assign(row, { calls: [], status: 'unmetered', missing: true, passed: false });
  const missing = slice(summarize(rows), key);
  assert.equal(missing.passed, 1);
  for (const k of ['tokens', 'spend', 'unit', 'fullSpend', 'fullUnit']) assert.equal(missing[k], null);
  assert.equal(slice(compare(rows), change).saved, null);
  assert.equal(slice(compare(rows), { ...change, round: 2 }).decision, 'target');

  const zero = fixture();
  for (const r of zero.filter(r => r.workload === 'writing' && r.arm === 'original')) r.passed = false;
  const failed = slice(summarize(zero), { ...key, arm: 'original' });
  assert.ok(failed.spend > 0 && failed.tokens > 0);
  assert.equal(failed.unit, null);
  assert.equal(slice(compare(zero), change).fullSaved, null);

  const unknown = fixture();
  slice(unknown, answer).matched = false;
  assert.throws(() => validate(unknown), /Conflicting/);
  for (const arm of ['original', 'installed']) slice(unknown, { ...answer, arm }).matched = false;
  const mismatch = slice(summarize(unknown), key);
  assert.ok(!mismatch.matched && mismatch.unit > 0);
  const result = slice(compare(unknown), change);
  assert.equal(result.saved, null);
  assert.equal(result.decision, 'inconclusive');
});

test('catalog refuses missing tasks, private fields, invalid usage and impossible grades', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /96/);
  assert.throws(() => compare([rows[1], ...rows.slice(1)]), /Duplicate/);
  const changed = patch => validate([{ ...rows[0], ...patch }, ...rows.slice(1)]);
  for (const patch of [{ prompt: 'private' }, { arm: 'baseline' }, { matched: 1 }, { language: 'unknown' },
    { missing: true }, { status: 'exit' }, { passed: false }, { working: false }, { edited: false },
    { firstWorking: false }, { verified: false }, { calls: null }, { calls: [] }, { calls: rows[0].calls.slice(1) },
    { calls: rows[0].calls.slice(0, 2) }, { calls: rows[0].calls.filter(c => c.action !== 'check') },
    { calls: Array(3).fill(rows[0].calls).flat() }]) assert.throws(() => changed(patch));
  for (const patch of [{ response: 'private' }, { output: 0 }, { output: 1024 }, { input: -1 }, { input: 16383 },
    { cacheRead: null }, { cacheWrite: 1.5 }, { extraCost: NaN }, { action: 'unknown' }]) {
    assert.throws(() => changed({ calls: [{ ...rows[0].calls[0], ...patch }, ...rows[0].calls.slice(1)] }), /charge/);
  }
  for (const patch of [{ status: 'invalid' }, { edited: true, calls: rows[0].calls }]) {
    const bad = fixture();
    Object.assign(slice(bad, answer), patch);
    assert.throws(() => compare(bad), /grade/);
  }
});
