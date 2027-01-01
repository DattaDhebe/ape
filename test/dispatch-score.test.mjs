import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, summarize, validate } from '../docs/row-hook/dispatch-score.mjs';
import { categories } from '../eval/agent/checked/diagnose.mjs';

const call = input => ({ input, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
const event = tool => ({ tool, ok: true });
function fixture() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const round of [1, 2]) for (const arm of ['baseline', 'optimized']) {
    const input = arm === 'baseline' ? 96 : agent === 'codex' ? 66 : 46;
    const block = [];
    for (const language of ['en', 'es', 'fr']) {
      for (const task of [1, 'code', 2, 'classification', 3, 'writing', 4]) {
        const lookup = typeof task === 'number', edit = task === 'code';
        block.push({
          agent, round, arm, workload: lookup ? 'extraction' : task, language,
          id: lookup ? language + '-' + task : task + '-' + language,
          matched: true, active: arm === 'optimized' && lookup && task < 4,
          status: 'complete', failure: null, passed: true, edited: edit, working: edit, verified: edit,
          calls: Array.from({ length: edit ? 3 : 1 }, () => call(input)),
          tools: edit ? [event('write_file'), event('check')] : [],
        });
      }
    }
    rows.push(...(round === 1 ? block : block.reverse()));
  }
  return rows;
}
const find = (rows, match) => rows.find(r => Object.keys(match).every(k => r[k] === match[k]));
const close = (n, expected) => assert.ok(Math.abs(n - expected) < 1e-12);
const all = { agent: 'codex', workload: 'all', round: 0 };
const writing = { ...all, workload: 'writing', round: 1 };
const answer = { ...writing, arm: 'optimized', id: 'writing-fr' };
const gap = { status: 'unmetered', failure: 'timeout', passed: false };

test('all 168 sessions count, with round and pooled results at both thresholds', () => {
  const rows = fixture();
  assert.equal(validate(rows), true);
  const stats = summarize(rows), changes = compare(rows);
  assert.equal(stats.length, 96);
  assert.equal(changes.length, 48);
  assert.deepEqual(summarize(rows.reverse()), stats);
  assert.deepEqual(compare(rows), changes);
  assert.deepEqual(find(stats, { ...all, arm: 'optimized' }), {
    ...all, arm: 'optimized', attempts: 42, passed: 42, matched: true, active: 18,
    nCalls: 54, nTools: 12, tokens: 54 * 67, spend: 0.00378, fullSpend: 0.00378,
    unit: 0.00378 / 42, fullUnit: 0.00378 / 42,
  });
  for (const lang of ['en', 'es', 'fr']) {
    const slice = find(stats, { ...all, workload: 'extraction-' + lang, arm: 'optimized' });
    assert.equal(slice.attempts, 8);
    assert.equal(slice.active, 6);
  }
  for (const change of changes) {
    close(change.saved, change.agent === 'codex' ? 0.3 : 0.5);
    assert.equal(change.saved, change.fullSaved);
    assert.equal(change.decision, change.agent === 'codex' ? 'target' : 'stretch');
  }
});

test('failed attempts retain every charge and tool event, zero passes have no unit price', () => {
  const rows = fixture(), row = find(rows, answer);
  Object.assign(row, { passed: false, status: 'limit' });
  row.calls.push({ input: 4, cacheRead: 20, cacheWrite: 8, output: 7, extraCost: 0.001 });
  row.tools.push(event('search'), { tool: 'invalid', ok: false });
  const key = { ...writing, arm: 'optimized' };
  const stats = find(summarize(rows), key);
  assert.equal(stats.nCalls, 4);
  assert.equal(stats.nTools, 2);
  assert.equal(stats.tokens, 3 * 67 + 4 + 20 + 8 + 7);
  assert.equal(stats.passed, 2);
  close(stats.unit, ((210 + 4 + 2 + 10 + 28) / 1e6 + 0.001) / 2);
  close(stats.fullUnit, stats.unit + 9 / 1e6);
  for (const r of rows.filter(r => r.workload === 'writing' && r.arm === 'optimized')) r.passed = false;
  const failed = find(summarize(rows), key);
  assert.ok(failed.spend > 0);
  assert.equal(failed.unit, null);
  assert.equal(find(compare(rows), writing).fullSaved, null);
});

test('one lost first pass blocks equal pooled accuracy, even with a replacement gain in another round', () => {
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

test('both rates, rounds and core workloads gate the decision, language views are descriptive', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'optimized')) for (const c of r.calls) c.input = 16;
  const changed = find(rows, answer).calls[0];
  changed.cacheRead = 180;
  const rates = compare(rows), first = find(rates, writing);
  assert.ok(first.saved > 0.5 && first.fullSaved < 0.3);
  assert.equal(first.decision, 'inconclusive');
  assert.equal(find(rates, { ...writing, round: 2 }).decision, 'stretch');
  assert.equal(find(rates, { ...writing, round: 0 }).decision, 'inconclusive');
  assert.equal(find(rates, all).decision, 'inconclusive');
  changed.cacheRead = 0;
  changed.input = 186;
  const split = compare(rows);
  assert.equal(find(split, writing).decision, 'miss');
  assert.ok(find(split, { ...writing, round: 0 }).saved >= 0.5);
  assert.equal(find(split, all).decision, 'inconclusive');
  changed.input = 16;
  for (const r of rows.filter(r => r.active && r.language === 'fr')) r.calls[0].input = 96;
  const languages = compare(rows);
  assert.equal(find(languages, { ...all, workload: 'extraction-fr' }).decision, 'miss');
  assert.equal(find(languages, { ...all, workload: 'extraction' }).decision, 'stretch');
  assert.equal(find(languages, all).decision, 'stretch');
});

test('missing usage and divergent restarts suppress comparisons across the shared block only', () => {
  const rows = fixture(), code = { ...all, workload: 'code' };
  Object.assign(find(rows, answer), gap);
  const stats = summarize(rows);
  const missing = find(stats, { ...writing, arm: 'optimized' });
  assert.equal(missing.nCalls, 4);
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
  Object.assign(find(rows, { ...answer, arm: 'baseline', id: 'writing-en' }), gap);
  assert.equal(find(compare(rows), code).saved, null);
  Object.assign(find(rows, { ...answer, id: 'writing-en' }), gap);
  Object.assign(find(rows, { ...answer, arm: 'baseline' }), gap);
  const paired = compare(rows.reverse());
  assert.equal(find(paired, code).decision, 'target');
  assert.equal(find(paired, writing).saved, null);
});

test('public rows admit only the defined task grid, diagnostic categories and numeric charge records', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /168/);
  assert.throws(() => compare([rows[1], ...rows.slice(1)]), /Duplicate/);
  const changed = patch => validate([{ ...rows[0], ...patch }, ...rows.slice(1)]);
  const { failure, ...incomplete } = rows[0];
  assert.throws(() => validate([incomplete, ...rows.slice(1)]));
  for (const category of [...categories, 'timeout', 'http', 'transport']) {
    assert.equal(changed({ ...gap, failure: category }), true);
    assert.throws(() => changed({ failure: category }));
  }
  for (const patch of [{ answer: 'private' }, { arm: 'adapter' }, { id: 'en-5' }, { language: 'fr' }, { active: true },
    { ...gap, failure }, { ...gap, failure: 'private' }, { ...gap, passed: true }, { matched: 1 }, { calls: [] },
    { ...gap, calls: Array(6).fill(call(1)) }, { tools: [event('other')] }, { tools: [event('invalid')] },
    { tools: [{ ...event('read_file'), path: 'private' }] }]) assert.throws(() => changed(patch));
  for (const patch of [{ text: 'private' }, { output: 0 }, { input: 0 }, { cacheRead: -1 }, { cacheWrite: 0.1 },
    { extraCost: NaN }, { extraCost: -1 }, { output: Number.MAX_SAFE_INTEGER }]) {
    assert.throws(() => changed({ calls: [{ ...call(1), ...patch }] }), /charge/);
  }
  find(rows, { arm: 'optimized', id: 'en-1' }).active = false;
  assert.throws(() => validate(rows), /activation/);
});

test('opening mismatches suppress claims, repairs require checks after the final edit', () => {
  const rows = fixture();
  find(rows, answer).matched = false;
  assert.throws(() => validate(rows), /Conflicting/);
  find(rows, { ...answer, arm: 'baseline' }).matched = false;
  assert.equal(find(compare(rows), writing).saved, null);
  assert.equal(find(compare(rows), all).decision, 'inconclusive');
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
