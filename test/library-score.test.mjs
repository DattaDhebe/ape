import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, summarize, validate } from '../docs/row-hook/library-score.mjs';

const call = input => ({ input, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
const event = (tool, ok = true) => ({ tool, ok });
const arms = ['baseline', 'scoped', 'optimized'];
function fixture() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const round of [1, 2]) for (const arm of arms) {
    const input = arm === 'baseline' ? 96 : arm === 'scoped' ? 86 : agent === 'codex' ? 66 : 46;
    for (const workload of ['code', 'extraction', 'classification', 'writing']) for (const language of ['en', 'es', 'fr']) {
      const edit = workload === 'code', active = arm !== 'baseline';
      const tools = active ? [event('read_file')] : [];
      if (edit) tools.push(event('write_file'), event('check'));
      rows.push({
        agent, round, arm, workload, language, id: workload + '-' + language, matched: true, active,
        status: 'complete', failure: null, passed: true, edited: edit, working: edit, verified: edit,
        calls: Array.from({ length: edit ? 4 : 2 }, () => call(input)), tools, references: Number(active),
      });
    }
  }
  return rows;
}
const find = (rows, match) => rows.find(r => Object.keys(match).every(k => r[k] === match[k]));
const close = (n, expected) => assert.ok(Math.abs(n - expected) < 1e-12);
const all = { agent: 'codex', workload: 'all', round: 0 };
const writing = { ...all, workload: 'writing', round: 1 };
const answer = { ...writing, arm: 'optimized', id: 'writing-en' };
const gap = { status: 'unmetered', failure: 'timeout', passed: false };

test('144 trials yield separate client, workload, round and pooled totals and three comparisons', () => {
  const rows = fixture();
  assert.equal(validate(rows), true);
  const stats = summarize(rows), primary = compare(rows);
  assert.equal(stats.length, 90);
  assert.equal(primary.length, 30);
  assert.deepEqual(summarize(rows.reverse()), stats);
  assert.deepEqual(compare(rows), primary);
  assert.deepEqual(find(stats, { ...all, arm: 'optimized' }), {
    ...all, arm: 'optimized', attempts: 24, passed: 24, matched: true, active: 24,
    nCalls: 60, nTools: 36, references: 24, tokens: 60 * 67, spend: 0.0042, fullSpend: 0.0042,
    unit: 0.0042 / 24, fullUnit: 0.0042 / 24,
  });
  for (const change of primary) {
    close(change.saved, change.agent === 'codex' ? 0.3 : 0.5);
    assert.equal(change.saved, change.fullSaved);
    assert.equal(change.decision, change.agent === 'codex' ? 'target' : 'stretch');
  }
  const scoped = find(compare(rows, 'baseline', 'scoped'), all);
  assert.equal(scoped.optimized, 'scoped');
  close(scoped.saved, 0.1);
  assert.equal(scoped.decision, 'miss');
  const incremental = find(compare(rows, 'scoped', 'optimized'), all);
  assert.equal(incremental.baseline, 'scoped');
  close(incremental.saved, 1 - 70 / 90);
  assert.equal(incremental.decision, 'miss');
  for (const pair of [['scoped', 'scoped'], ['optimized', 'baseline'], ['other', 'optimized'], ['baseline', 'other']]) {
    assert.throws(() => compare(rows, ...pair), /comparison/);
  }
});

test('failed attempts retain charges and reads, zero successes leave unit costs undefined', () => {
  const rows = fixture(), row = find(rows, answer);
  Object.assign(row, { passed: false, status: 'limit', references: 2 });
  row.calls.push({ input: 4, cacheRead: 20, cacheWrite: 8, output: 7, extraCost: 0.001 });
  row.tools.push(event('read_file'), event('read_file', false), event('invalid', false));
  const key = { ...writing, arm: 'optimized' }, stats = find(summarize(rows), key);
  assert.equal(stats.nCalls, 7);
  assert.equal(stats.nTools, 6);
  assert.equal(stats.references, 4);
  assert.equal(stats.tokens, 6 * 67 + 4 + 20 + 8 + 7);
  assert.equal(stats.passed, 2);
  close(stats.unit, ((420 + 4 + 2 + 10 + 28) / 1e6 + 0.001) / 2);
  close(stats.fullUnit, stats.unit + 9 / 1e6);
  for (const r of rows.filter(r => r.workload === 'writing' && r.arm === 'optimized')) r.passed = false;
  const failed = find(summarize(rows), key);
  assert.ok(failed.spend > 0);
  assert.equal(failed.unit, null);
  assert.equal(find(compare(rows), writing).fullSaved, null);
});

test('a replacement gain in another round cannot offset a lost paired first pass', () => {
  const rows = fixture();
  find(rows, answer).passed = false;
  find(rows, { ...answer, arm: 'baseline', round: 2 }).passed = false;
  const changes = compare(rows.reverse());
  for (const key of [{ ...writing, round: 0 }, all]) {
    const pooled = find(changes, key);
    assert.equal(pooled.gained, 1);
    assert.equal(pooled.lost, 1);
    close(pooled.saved, 0.3);
    assert.equal(pooled.decision, 'miss');
  }
});

test('both prices, both rounds and all workloads gate the decision for each client', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'optimized')) for (const c of r.calls) c.input = 16;
  const changed = find(rows, answer).calls[0];
  changed.cacheRead = 360;
  const rates = compare(rows), first = find(rates, writing);
  assert.ok(first.saved > 0.5 && first.fullSaved < 0.3);
  assert.equal(first.decision, 'inconclusive');
  assert.equal(find(rates, { ...writing, round: 2 }).decision, 'stretch');
  assert.equal(find(rates, { ...writing, round: 0 }).decision, 'inconclusive');
  assert.equal(find(rates, all).decision, 'inconclusive');
  changed.cacheRead = 0;
  changed.input = 356;
  const split = compare(rows);
  assert.equal(find(split, writing).decision, 'miss');
  assert.ok(find(split, { ...writing, round: 0 }).saved >= 0.5);
  assert.equal(find(split, all).decision, 'inconclusive');
  assert.equal(find(split, { ...all, agent: 'claude' }).decision, 'stretch');
});

test('unknown charges and unmatched restarts block only dependent pairs and blocks', () => {
  const rows = fixture(), code = { ...all, workload: 'code' };
  Object.assign(find(rows, answer), gap);
  const stats = summarize(rows), missing = find(stats, { ...writing, arm: 'optimized' });
  assert.equal(missing.nCalls, 7);
  assert.equal(missing.passed, 2);
  for (const k of ['tokens', 'spend', 'unit', 'fullSpend', 'fullUnit']) assert.equal(missing[k], null);
  assert.ok(find(stats, { ...code, arm: 'optimized' }).unit > 0);
  const changes = compare(rows);
  for (const key of [writing, code, { ...code, round: 1 }, all]) {
    const change = find(changes, key);
    assert.equal(change.saved, null);
    assert.equal(change.fullSaved, null);
    assert.equal(change.decision, 'inconclusive');
  }
  assert.equal(find(changes, { ...code, round: 2 }).decision, 'target');
  assert.equal(find(changes, { ...all, agent: 'claude' }).decision, 'stretch');
  close(find(compare(rows, 'baseline', 'scoped'), all).saved, 0.1);
  Object.assign(find(rows, { ...answer, arm: 'baseline' }), gap);
  const paired = compare(rows.reverse());
  assert.equal(find(paired, code).decision, 'target');
  assert.equal(find(paired, writing).saved, null);
  assert.equal(find(compare(rows, 'scoped', 'optimized'), code).saved, null);
  Object.assign(find(rows, { ...answer, arm: 'scoped', id: 'writing-es' }), gap);
  assert.equal(find(compare(rows, 'scoped', 'optimized'), code).saved, null);
});

test('public trials require the exact grid, activation, sanitized tools, references and valid charges', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /144/);
  assert.throws(() => compare([rows[1], ...rows.slice(1)]), /Duplicate/);
  const row = find(rows, answer);
  const changed = patch => validate(rows.map(r => r === row ? { ...r, ...patch } : r));
  for (const references of [-1, 0.5, 2, null, '1']) assert.throws(() => changed({ references }), /reference/);
  assert.throws(() => changed({ tools: [event('read_file', false), event('search')] }), /reference/);
  assert.equal(changed({ references: 0 }), true);
  for (const patch of [{ text: 'private' }, { arm: 'other' }, { id: 'en-1' }, { language: 'fr' }, { active: false },
    { ...gap, failure: 'unknown' }, { ...gap, passed: true }, { matched: 1 }, { calls: [] },
    { ...gap, calls: Array(6).fill(call(1)) }, { tools: [event('other')] }, { tools: [event('invalid')] },
    { tools: [{ ...event('read_file'), path: 'private' }] }]) assert.throws(() => changed(patch));
  for (const patch of [{ text: 'private' }, { output: 0 }, { input: 0 }, { cacheRead: -1 }, { cacheWrite: 0.1 },
    { extraCost: NaN }, { extraCost: -1 }, { output: Number.MAX_SAFE_INTEGER }]) {
    assert.throws(() => changed({ calls: [{ ...call(1), ...patch }] }), /charge/);
  }
  for (const arm of arms) {
    const trial = find(rows, { arm });
    trial.active = !trial.active;
    assert.throws(() => validate(rows));
    trial.active = !trial.active;
  }
});

test('opening mismatches suppress savings and repairs require verification after the last edit', () => {
  const rows = fixture();
  find(rows, answer).matched = false;
  assert.throws(() => validate(rows), /Conflicting/);
  for (const arm of arms) find(rows, { ...answer, arm }).matched = false;
  assert.equal(find(compare(rows), writing).saved, null);
  assert.equal(find(compare(rows, 'scoped', 'optimized'), all).decision, 'inconclusive');
  const repair = find(rows, { id: 'code-fr' });
  repair.tools.push(event('write_file'));
  assert.throws(() => validate(rows), /save/);
  repair.verified = false;
  assert.throws(() => validate(rows), /grade/);
  repair.passed = false;
  assert.equal(validate(rows), true);
  find(rows, { ...answer, round: 2 }).calls[0].extraCost = Number.MAX_VALUE;
  assert.throws(() => compare(rows), /overflow/);
});
