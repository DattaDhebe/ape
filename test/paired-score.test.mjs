import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, summarize, validate } from '../docs/scope/paired-score.mjs';

const order = ['en', 'es', 'fr'].flatMap(lang => [
  'code-' + lang, 'extraction-' + lang + '-1', 'writing-' + lang,
  'extraction-' + lang + '-2', 'classification-' + lang,
]);
const call = input => ({ input, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 });
const event = (tool, ok = true) => ({ tool, ok });
function fixture(ids = order) {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const round of [1, 2]) for (const arm of ['baseline', 'optimized']) {
    const input = arm === 'baseline' ? 96 : agent === 'codex' ? 66 : 46;
    for (const id of ids) {
      const [workload, language] = id.split('-'), edit = workload === 'code';
      const tools = edit ? [event('write_file'), event('check')] : workload === 'extraction' ? [event('read_file')] : [];
      rows.push({
        agent, round, arm, workload, language, id, matched: true, active: arm === 'optimized' && id.endsWith('-1'),
        status: 'complete', failure: null, passed: true, edited: edit, working: edit, verified: edit,
        calls: Array.from({ length: tools.length + 1 }, () => call(input)), tools, references: Number(workload === 'extraction'),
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

test('complete two-arm panels score per agent, workload and round regardless of row order', () => {
  const rows = fixture();
  assert.equal(validate(rows, order), true);
  const stats = summarize(rows, order), changes = compare(rows, order);
  assert.equal(stats.length, 60);
  assert.equal(changes.length, 30);
  assert.deepEqual(summarize(rows.reverse(), order), stats);
  assert.deepEqual(compare(rows, order), changes);
  assert.deepEqual(find(stats, { ...all, arm: 'optimized' }), {
    ...all, arm: 'optimized', attempts: 30, passed: 30, matched: true, active: 6,
    nCalls: 54, nTools: 24, references: 12, tokens: 54 * 67, spend: 0.00378, fullSpend: 0.00378,
    unit: 0.00378 / 30, fullUnit: 0.00378 / 30,
  });
  for (const change of changes) {
    assert.equal(change.baseline, 'baseline');
    assert.equal(change.optimized, 'optimized');
    assert.equal(change.lost, 0);
    assert.equal(change.gained, 0);
    close(change.saved, change.agent === 'codex' ? 0.3 : 0.5);
    assert.equal(change.saved, change.fullSaved);
    assert.equal(change.decision, change.agent === 'codex' ? 'target' : 'stretch');
  }
  const extended = [...order, 'extraction-en-3', 'extraction-es-3', 'extraction-fr-3'];
  const extra = summarize(fixture(extended), extended);
  assert.equal(find(extra, { ...all, workload: 'extraction' }).attempts, 18);
});

test('failed attempts include calls, cache, extras and tools even when cost per success is undefined', () => {
  const rows = fixture(), row = find(rows, answer);
  Object.assign(row, { status: 'limit', passed: false, references: 1 });
  row.calls.push({ input: 4, cacheRead: 20, cacheWrite: 8, output: 7, extraCost: 0.001 });
  row.tools.push(event('read_file'), event('read_file', false), event('invalid', false));
  const key = { ...writing, arm: 'optimized' }, stats = find(summarize(rows, order), key);
  assert.equal(stats.nCalls, 4);
  assert.equal(stats.nTools, 3);
  assert.equal(stats.references, 1);
  assert.equal(stats.tokens, 3 * 67 + 4 + 20 + 8 + 7);
  assert.equal(stats.passed, 2);
  close(stats.unit, ((210 + 4 + 2 + 10 + 28) / 1e6 + 0.001) / 2);
  close(stats.fullUnit, stats.unit + 9 / 1e6);
  for (const r of rows.filter(r => r.workload === 'writing' && r.arm === 'optimized')) r.passed = false;
  const failed = find(summarize(rows, order), key), change = find(compare(rows, order), writing);
  assert.ok(failed.spend > 0);
  assert.equal(failed.unit, null);
  assert.equal(failed.fullUnit, null);
  assert.equal(change.saved, null);
  assert.equal(change.fullSaved, null);
  assert.equal(change.decision, 'inconclusive');
});

test('a gain on another extraction ID or round cannot offset a lost first pass', () => {
  const rows = fixture(), extraction = { ...all, workload: 'extraction' };
  find(rows, { ...extraction, round: 1, arm: 'optimized', id: 'extraction-en-1' }).passed = false;
  find(rows, { ...extraction, round: 2, arm: 'baseline', id: 'extraction-en-2' }).passed = false;
  const changes = compare(rows.reverse(), order);
  for (const key of [extraction, all]) {
    const pooled = find(changes, key);
    assert.equal(pooled.gained, 1);
    assert.equal(pooled.lost, 1);
    close(pooled.saved, 0.3);
    assert.equal(pooled.decision, 'miss');
  }
  find(rows, { ...extraction, round: 2, arm: 'baseline', id: 'extraction-en-2' }).passed = true;
  find(rows, { ...extraction, round: 1, arm: 'baseline', id: 'extraction-en-2' }).passed = false;
  const first = find(compare(rows, order), { ...extraction, round: 1 });
  assert.equal(first.gained, 1);
  assert.equal(first.lost, 1);
  assert.equal(first.decision, 'miss');
});

test('both read prices, both rounds and all workloads gate a savings claim', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'optimized')) for (const c of r.calls) c.input = 16;
  const changed = find(rows, answer).calls[0];
  changed.cacheRead = 180;
  const rates = compare(rows, order), first = find(rates, writing);
  assert.ok(first.saved > 0.5 && first.fullSaved < 0.3);
  assert.equal(first.decision, 'inconclusive');
  assert.equal(find(rates, { ...writing, round: 2 }).decision, 'stretch');
  assert.equal(find(rates, { ...writing, round: 0 }).decision, 'inconclusive');
  assert.equal(find(rates, all).decision, 'inconclusive');
  find(rows, { ...answer, round: 2 }).passed = false;
  assert.equal(find(compare(rows, order), all).decision, 'miss');
  find(rows, { ...answer, round: 2 }).passed = true;
  changed.cacheRead = 0;
  changed.input = 186;
  const split = compare(rows, order);
  assert.equal(find(split, writing).decision, 'miss');
  assert.ok(find(split, { ...writing, round: 0 }).saved >= 0.5);
  assert.equal(find(split, all).decision, 'inconclusive');
  assert.equal(find(split, { ...all, agent: 'claude' }).decision, 'stretch');
});

test('unknown usage and mismatched restarts block only the dependent groups', () => {
  const rows = fixture(), code = { ...all, workload: 'code' };
  Object.assign(find(rows, answer), gap);
  const stats = summarize(rows, order), missing = find(stats, { ...writing, arm: 'optimized' });
  assert.equal(missing.nCalls, 4);
  assert.equal(missing.passed, 2);
  for (const k of ['tokens', 'spend', 'unit', 'fullSpend', 'fullUnit']) assert.equal(missing[k], null);
  assert.ok(find(stats, { ...code, arm: 'optimized' }).unit > 0);
  const changes = compare(rows, order);
  for (const key of [writing, code, { ...code, round: 1 }, all]) {
    const change = find(changes, key);
    assert.equal(change.saved, null);
    assert.equal(change.fullSaved, null);
    assert.equal(change.decision, 'inconclusive');
  }
  assert.equal(find(changes, { ...code, round: 2 }).decision, 'target');
  assert.equal(find(changes, { ...all, agent: 'claude' }).decision, 'stretch');
  Object.assign(find(rows, { ...answer, arm: 'baseline' }), gap);
  const paired = compare(rows.reverse(), order);
  assert.equal(find(paired, code).decision, 'target');
  assert.equal(find(paired, writing).saved, null);
  Object.assign(find(rows, { ...answer, arm: 'baseline', id: 'writing-es', round: 2 }), gap);
  Object.assign(find(rows, { ...answer, id: 'writing-fr', round: 2 }), gap);
  assert.equal(find(compare(rows, order), code).saved, null);
});

test('the order and the public rows must identify a complete, unique, consistent grid', () => {
  const rows = fixture();
  for (const ids of [null, [], [...order, order[0]], order.slice(1), order.filter(id => !id.startsWith('extraction-fr')),
    [...order, 'extraction-fr-0'], [...order, 'writing-es-1'], [...order, 'code-de'], [...order, 'other-en']]) {
    assert.throws(() => validate(rows, ids), /order/);
  }
  assert.throws(() => summarize(rows.slice(1), order), /120/);
  assert.throws(() => compare([rows[1], ...rows.slice(1)], order), /Duplicate/);
  const row = find(rows, answer);
  const changed = patch => validate(rows.map(r => r === row ? { ...r, ...patch } : r), order);
  for (const patch of [{ text: 'private' }, { arm: 'scoped' }, { id: 'writing-de' }, { language: 'es' },
    { workload: 'code' }, { agent: 'other' }, { round: 3 }, { status: 'unknown' }, { ...gap, failure: 'unknown' },
    { ...gap, passed: true }, { failure: 'timeout' }, { matched: 1 }, { active: 1 }, { calls: [] },
    { ...gap, calls: Array(6).fill(call(1)) }, { tools: [event('other')] }, { tools: [event('invalid')] },
    { tools: [{ ...event('read_file'), path: 'private' }] }]) assert.throws(() => changed(patch));
  for (const references of [-1, 0.5, 1, null, '1']) assert.throws(() => changed({ references }), /reference/);
  assert.throws(() => changed({ references: 1, tools: [event('read_file', false), event('search')] }), /reference/);
  for (const patch of [{ text: 'private' }, { output: 0 }, { input: 0 }, { cacheRead: -1 }, { cacheWrite: 0.1 },
    { extraCost: NaN }, { extraCost: -1 }, { output: Number.MAX_SAFE_INTEGER }]) {
    assert.throws(() => changed({ calls: [{ ...call(1), ...patch }] }), /charge/);
  }
  row.calls[0].extraCost = Number.MAX_VALUE;
  assert.throws(() => compare(rows, order), /overflow/);
});

test('shortening requires an optimized dispatch and paired openings must agree', () => {
  const rows = fixture(), row = find(rows, answer), before = find(rows, { ...answer, arm: 'baseline' });
  before.active = true;
  assert.throws(() => validate(rows, order), /trial/);
  before.active = false;
  row.matched = false;
  assert.throws(() => validate(rows, order), /Conflicting/);
  before.matched = false;
  assert.equal(find(compare(rows, order), writing).saved, null);
  assert.equal(find(compare(rows, order), all).decision, 'inconclusive');
  Object.assign(row, { status: 'exit', active: true, passed: false, calls: [] });
  assert.throws(() => validate(rows, order), /call count/);
  row.active = false;
  assert.equal(validate(rows, order), true);
  Object.assign(row, gap, { active: true });
  assert.equal(validate(rows, order), true);
});

test('a code pass requires a working save checked after the last successful edit', () => {
  const rows = fixture(), row = find(rows, { id: 'code-fr' });
  row.tools.push(event('write_file'), event('check', false));
  assert.throws(() => validate(rows, order), /save/);
  row.verified = false;
  assert.throws(() => validate(rows, order), /grade/);
  row.passed = false;
  assert.equal(validate(rows, order), true);
});
