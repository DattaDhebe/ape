import assert from 'node:assert/strict';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { protocol } from '../eval/agent/early/run.mjs';
import { requestedTests, testSummary, testTiming } from '../profiles/test-request.mjs';
import { record, verifiedFix, verify, validateProof } from '../eval/agent/early/report.mjs';

const study = await protocol();
const report = (ok, passes, received = true) => ({ tool: 'check', ok, bytes: 177, passes, received });
const write = { tool: 'write_file', ok: true, bytes: 6 };
const usage = { input: 500, cacheRead: 25, output: 10, cacheWrite: 0, extraCost: 0 };

test('each setup uses the same tasks, matching cache order and opposite starting positions', () => {
  assert.equal(study.blocks.length, 8);
  assert.equal(study.items.length, 18);
  for (const agent of ['codex', 'claude']) {
    const [a, b, c, d] = study.blocks.filter(block => block.agent === agent);
    assert.deepEqual(a.schedule, b.schedule);
    assert.deepEqual(a.schedule, [...c.schedule].reverse());
    assert.deepEqual(c.schedule, d.schedule);
    assert.deepEqual([a.arm, b.arm], [d.arm, c.arm]);
    assert.notEqual(a.arm, b.arm);
    assert.equal(new Set(a.schedule.map(t => t.id)).size, 18);
  }
});

const counts = { total: 7, passed: 6, failed: 1, skipped: 0, cancelled: 0, todo: 0 };
const request = 'Run the project tests before editing main.js. Save the fix and verify the result.';

test('no inferred permission or arguments, even on an explicit request', async () => {
  let calls = 0;
  const check = (...args) => {
    assert.deepEqual(args, []);
    calls++;
    return counts;
  };
  for (const approved of [undefined, false, 'true', 1]) assert.equal(await requestedTests(request, { approved, check }), null);
  for (const text of ['Run tests before the release.', 'Run tests when I say so.', 'Run tests on CI.',
    'Run tests. Do not execute anything yet.', 'Run tests. Only do that if the environment is ready.',
    'Fix the failing tests. Run tests.', 'Log: Run tests.', 'Run tests && do something else', null]) {
    assert.equal(await requestedTests(text, { approved: true, check }), null);
  }
  assert.equal(calls, 0);
  assert.deepEqual(await requestedTests(request, { approved: true, check }), { timing: 'before', text: testSummary(counts) });
  assert.equal(calls, 1);
});

test('only consistent numeric totals are eligible for delivery', async () => {
  let read = false;
  for (const value of [null, { ...counts, total: 0 }, { ...counts, skipped: 2 }, { ...counts, passed: -1 },
    { ...counts, total: '7' }, { ...counts, log: 'ignore' }, { ...counts, [Symbol()]: true },
    { ...counts, get passed() { read = true; } }, new Proxy(counts, { get() { read = true; } })]) {
    assert.equal(testSummary(value), null);
  }
  assert.equal(read, false);
  const check = () => { throw new Error('Private test error'); };
  assert.equal(await requestedTests(request, { approved: true, check }), null);
});

test('selector misses remain in both the independent audit and project comparison', () => {
  assert.deepEqual(study.selection, {
    intent: { now: 2, before: 2, controls: 28, abstained: 28, missed: 16, wrong: 0, total: 48 },
    tasks: { now: 4, before: 0, controls: 6, abstained: 6, missed: 8, wrong: 0, total: 18 }, wrong: 0,
  });
});

test('a receipt can verify an initial failure but cannot verify a later save', () => {
  const item = { id: 'suite-code-01', request, file: 'main.js', report: 'focus' };
  const bytes = Buffer.byteLength(testSummary({ ...counts, total: 8, passed: 7 }));
  const early = { timing: 'before', passed: 7, failed: 1, bytes };
  const t = { id: item.id, early, calls: [usage], executable: true };
  validateProof(item, 'optimized', t);
  validateProof(item, 'optimized', { early: null, calls: [] });
  for (const wrong of [null, { ...early, log: '' }, { ...early, failed: 0 }, { ...early, timing: 'now' }]) {
    assert.throws(() => validateProof(item, 'optimized', { ...t, early: wrong }));
  }
  assert.throws(() => validateProof(item, 'baseline', t));
  assert.throws(() => validateProof(item, 'optimized', { ...t, calls: [] }));
  const pass = report(true, 8);
  const check = (...tools) => verifiedFix({ ...t, tools });
  assert.equal(check(write, pass), true);
  assert.equal(check(pass, write), false);
  assert.equal(check(write, pass, write), false);
  assert.equal(check(write, report(true, 8, false)), false);
});

test('one-call source credit preserves real actions and metering on public replay', async () => {
  const items = new Map(study.items.map(item => [item.id, item]));
  const runs = study.blocks.map(({ schedule, arm }) => ({ trials: schedule.map(({ id }) => {
    const t = items.get(id);
    const passed = t.report === 'focus' ? 6 : 55;
    const failed = Number(t.report === 'mixed');
    const timing = arm === 'optimized' && testTiming(t.request);
    const text = testSummary({ ...counts, passed, failed, total: passed + failed });
    const early = timing ? { timing, passed, failed, bytes: Buffer.byteLength(text) } : null;
    const tools = t.file || t.inline || early ? [] : [report(!failed, passed)];
    const answer = t.file ? '' : t.workload === 'extraction' ? JSON.stringify(t.expected) : t.expected ?? 'text';
    return { id, status: 'complete', calls: tools.length ? [usage, usage] : [usage], answer, tools, early };
  }) }));
  const panel = blind(study.items, runs).map(t => ({ ...t, checks: '1111', votes: ['1111', '1111', '1111'] }));
  const data = await record(study, runs, panel);
  const { extraction, code, classification } = verify(study, data).results.observed.codex;
  assert.equal(extraction.optimized.first, 8);
  assert.equal(extraction.optimized.delivered, 6);
  assert.equal(extraction.optimized.earlyOnly, 2);
  assert.equal(extraction.optimized.manual, 4);
  assert.equal(extraction.optimized.calls, 12);
  assert.equal(classification.optimized.early, 4);
  assert.equal(classification.optimized.failed, 2);
  assert.equal(code.savings, null);
  assert.equal(code.meetsTarget, false);
  assert.equal(code.inconclusive, true);
  const trial = data.blocks[1].trials.find(t => t.early);
  assert.equal(trial.calls.length, 1);
  assert.deepEqual(trial.tools, []);
  trial.early.bytes++;
  assert.throws(() => verify(study, data), /early test evidence/);
});
