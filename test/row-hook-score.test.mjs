import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, summarize, compare } from '../docs/row-hook/score.mjs';

const event = (tool, ok = true) => ({ tool, ok });
const call = input => ({ input, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
function fixture() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const round of [1, 2]) for (const arm of ['baseline', 'optimized']) {
    for (const workload of ['code', 'extraction', 'classification', 'writing']) {
      const edit = workload === 'code', extract = workload === 'extraction';
      for (const language of extract ? ['en', 'es', 'fr'] : ['en', 'es']) {
        for (const n of extract ? [1, 2, 3, 4] : [1]) {
          const input = arm === 'baseline' ? 96 : agent === 'codex' ? 66 : 46;
          rows.push({ agent, round, arm, workload, language, id: extract ? language + '-' + n : workload + '-' + language,
            matched: true, active: arm === 'optimized' && extract && n < 4, status: 'complete', passed: true,
            edited: edit, working: edit, verified: edit, calls: edit ? [call(input), call(input), call(input)] : [call(input)],
            tools: edit ? [event('write_file'), event('check')] : [] });
        }
      }
    }
  }
  return rows;
}
const find = (rows, keys) => rows.find(r => Object.keys(keys).every(k => r[k] === keys[k]));
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-12);
const writing = { agent: 'codex', workload: 'writing', round: 1 };
const answer = { ...writing, arm: 'optimized', id: 'writing-en' };
const overall = { agent: 'codex', workload: 'all', round: 0 };

test('row hook counts every attempt and compares both clients at the exact 30% and 50% cutoffs', () => {
  const rows = fixture();
  assert.equal(validate(rows), true);
  const stats = summarize(rows), changes = compare(rows);
  assert.equal(stats.length, 96);
  assert.equal(changes.length, 48);
  assert.deepEqual(summarize(rows.reverse()), stats);
  assert.deepEqual(compare(rows), changes);
  assert.deepEqual(find(stats, { ...overall, arm: 'optimized' }), {
    ...overall, arm: 'optimized', attempts: 36, passed: 36, active: 18, matched: true, nCalls: 44, nTools: 8,
    tokens: 44 * 67, spend: 0.00308, fullSpend: 0.00308, unit: 0.00308 / 36, fullUnit: 0.00308 / 36,
  });
  for (const lang of ['en', 'es', 'fr']) {
    const key = { ...overall, workload: 'extraction-' + lang };
    assert.equal(find(stats, { ...key, arm: 'baseline' }).active, 0);
    const after = find(stats, { ...key, arm: 'optimized' });
    assert.equal(after.attempts, 8);
    assert.equal(after.active, 6);
  }
  for (const c of changes) {
    close(c.saved, c.agent === 'codex' ? 0.3 : 0.5);
    assert.equal(c.fullSaved, c.saved);
    assert.equal(c.decision, c.agent === 'codex' ? 'target' : 'stretch');
  }
});

test('failed attempts still incur all calls, cache charges, USD fees and tool attempts', () => {
  const rows = fixture(), row = find(rows, answer);
  Object.assign(row, { passed: false, status: 'limit' });
  row.calls.push({ input: 4, cacheRead: 20, cacheWrite: 8, output: 7, extraCost: 0.001 });
  row.tools.push(event('list_files'), event('search'), event('read_file'), event('invalid', false));
  const stats = find(summarize(rows), { ...writing, arm: 'optimized' });
  assert.equal(stats.nCalls, 3);
  assert.equal(stats.nTools, 4);
  assert.equal(stats.tokens, 2 * 67 + 4 + 20 + 8 + 7);
  assert.equal(stats.passed, 1);
  assert.equal(stats.unit, stats.spend);
  close(stats.unit, (140 + 4 + 2 + 10 + 28) / 1e6 + 0.001);
  close(stats.fullUnit, stats.unit + 18 / 1e6);
  assert.ok(find(compare(rows), writing).saved < 0);
});

test('matching by round and task detects a lost pass even when another pass replaces it', () => {
  const rows = fixture();
  find(rows, answer).passed = false;
  find(rows, { ...answer, arm: 'baseline', round: 2 }).passed = false;
  const changes = compare(rows.reverse());
  for (const key of [{ ...writing, round: 0 }, overall]) {
    const pooled = find(changes, key);
    assert.equal(pooled.lost, 1);
    assert.equal(pooled.gained, 1);
    close(pooled.saved, 0.3);
    assert.equal(pooled.decision, 'miss');
  }
});

test('both prices, both rounds and every core workload gate a claim, language slices are descriptive', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'optimized')) for (const c of r.calls) c.input = 16;
  const changed = find(rows, answer).calls[0];
  changed.cacheRead = 120;
  const prices = compare(rows);
  const first = find(prices, writing);
  assert.ok(first.saved > 0.5 && first.fullSaved < 0.3);
  assert.equal(first.decision, 'inconclusive');
  assert.equal(find(prices, { ...writing, round: 2 }).decision, 'stretch');
  assert.equal(find(prices, { ...writing, round: 0 }).decision, 'inconclusive');
  assert.equal(find(prices, overall).decision, 'inconclusive');
  changed.cacheRead = 0;
  changed.input = 136;
  const split = compare(rows);
  assert.equal(find(split, writing).decision, 'miss');
  assert.ok(find(split, { ...writing, round: 0 }).saved >= 0.5);
  assert.equal(find(split, overall).decision, 'inconclusive');
  changed.input = 16;
  for (const r of rows.filter(r => r.active && r.language === 'fr')) r.calls[0].input = 96;
  const languages = compare(rows);
  assert.equal(find(languages, { ...overall, workload: 'extraction-fr' }).decision, 'miss');
  assert.equal(find(languages, { ...overall, workload: 'extraction' }).decision, 'stretch');
  assert.equal(find(languages, overall).decision, 'stretch');
});

test('missing charges, zero passes and unmatched openings suppress affected comparisons', () => {
  const rows = fixture(), key = { ...writing, arm: 'optimized' };
  Object.assign(find(rows, answer), { passed: false, status: 'unmetered' });
  const missing = find(summarize(rows), key);
  assert.equal(missing.nCalls, 3);
  assert.equal(missing.passed, 1);
  for (const k of ['tokens', 'spend', 'unit', 'fullSpend', 'fullUnit']) assert.equal(missing[k], null);
  const view = compare(rows);
  assert.equal(find(view, overall).saved, null);
  assert.equal(find(view, { ...writing, round: 2 }).decision, 'target');
  assert.equal(find(view, { ...overall, agent: 'claude' }).decision, 'stretch');

  const zero = fixture();
  for (const row of zero.filter(r => r.workload === 'writing' && r.arm === 'optimized')) row.passed = false;
  const failed = find(summarize(zero), key);
  assert.ok(failed.spend > 0 && failed.tokens > 0);
  assert.equal(failed.unit, null);
  assert.equal(find(compare(zero), writing).fullSaved, null);

  const unmatched = fixture();
  find(unmatched, answer).matched = false;
  assert.throws(() => validate(unmatched), /Conflicting/);
  find(unmatched, { ...answer, arm: 'baseline' }).matched = false;
  const summary = find(summarize(unmatched), key);
  assert.ok(!summary.matched && summary.unit > 0);
  assert.equal(find(compare(unmatched), writing).saved, null);
  assert.equal(find(compare(unmatched), overall).decision, 'inconclusive');
});

test('public records require the exact task grid, stable activation, numeric usage and no extra fields', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /144/);
  assert.throws(() => compare([rows[1], ...rows.slice(1)]), /Duplicate/);
  const changed = patch => validate([{ ...rows[0], ...patch }, ...rows.slice(1)]);
  for (const patch of [{ prompt: 'private' }, { arm: 'original' }, { matched: 1 }, { language: 'fr', id: 'code-fr' },
    { active: true }, { round: 0 }, { agent: 'other' }, { status: 'other' }, { id: 'code-es' }, { calls: [] },
    { calls: Array(7).fill(call(1)) }, { calls: Array(6).fill(call(1)), passed: false, status: 'unmetered' },
    { tools: null }, { tools: [event('other')] }, { tools: [event('check', 1)] }, { tools: [event('invalid')] },
    { tools: [{ ...event('check'), path: 'private' }] }]) assert.throws(() => changed(patch));
  for (const patch of [{ content: 'private' }, { output: 0 }, { input: 0 }, { input: -1 }, { cacheRead: 0.1 },
    { cacheWrite: null }, { extraCost: NaN }, { extraCost: -1 }, { output: Number.MAX_SAFE_INTEGER }]) {
    assert.throws(() => changed({ calls: [{ ...call(1), ...patch }] }), /charge/);
  }
  for (const patch of [{ id: 'en-5' }, { language: 'es' }, { active: false }]) {
    const bad = fixture();
    Object.assign(find(bad, { id: 'en-1', arm: 'optimized' }), patch);
    assert.throws(() => validate(bad));
  }
  const huge = fixture();
  find(huge, answer).calls[0].extraCost = Number.MAX_VALUE;
  assert.throws(() => compare(huge), /overflow/);
});

test('code requires a working, verified final save and non-code must never record an edit', () => {
  const rows = fixture();
  const changed = patch => validate([{ ...rows[0], ...patch }, ...rows.slice(1)]);
  const write = event('write_file'), check = event('check');
  for (const patch of [{ status: 'exit' }, { passed: false }, { edited: false }, { working: false }, { verified: false },
    { tools: [event('write_file', false), check] }, { tools: [check, write] }, { tools: [write, check, write] },
    { tools: [write, event('check', false)] }]) assert.throws(() => changed(patch));
  assert.equal(changed({ tools: [write, check, event('write_file', false)] }), true);
  assert.equal(changed({ tools: [write], verified: false, passed: false }), true);
  for (const patch of [{ verified: true }, { working: true }, { status: 'invalid' },
    { passed: false, edited: true, tools: [write] }]) {
    const bad = fixture();
    Object.assign(find(bad, answer), patch);
    assert.throws(() => validate(bad));
  }
});
