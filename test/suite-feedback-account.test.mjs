import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../eval/agent/suite-feedback/run.mjs';
import { record } from '../eval/agent/suite-feedback/report.mjs';
import { summarize } from '../eval/agent/suite-feedback/summary.mjs';
import { comparison } from '../eval/agent/suite-feedback/views.mjs';
import { blind } from '../eval/agent/report.mjs';
import { reviewPanel } from '../eval/agent/prefix/report.mjs';

const study = await protocol();
const cost = { input: 10, cacheRead: 30, cacheWrite: 2, output: 5, extraCost: 0 };
const make = (id, arm) => {
  const { workload, expected } = study.items.find(t => t.id === id);
  const code = workload === 'code';
  const trial = { id, status: 'complete', tools: [], calls: [{ ...cost }],
    answer: code ? '' : !expected ? 'DRAFT' : typeof expected === 'string' ? expected : JSON.stringify(expected) };
  if (code) {
    const extra = arm !== 'optimized';
    trial.tools.push({ tool: 'check', at: 1, ok: false, passes: extra ? 7 : 3, bytes: 90, extra,
      received: true, receivedAt: 2 });
    trial.calls.push({ ...cost });
  }
  return trial;
};
function mockRuns() {
  return study.blocks.map(b => ({ trials: b.schedule.map(t => make(t.id, b.arm)) }));
}
const panel = runs => {
  const empty = blind(study.items, runs);
  return reviewPanel(empty, ['1111', '1110', '1111'].map(checks => empty.map(t => ({ ...t, checks }))));
};

test('synthetic accounting includes failed repairs, source requirements, cached rates and every round', async () => {
  const runs = mockRuns();
  const evidence = await record(study, runs, panel(runs));
  const data = summarize(study, evidence);
  assert.equal(data.release, false);
  assert.equal(data.pairs.length, 60);
  for (const agent of ['codex', 'claude']) {
    const view = comparison(data, { agent });
    assert.equal(view.after.attempts, 30);
    assert.equal(view.after.first, 6);
    assert.equal(view.after.success, 6);
    assert.equal(view.after.calls, 42);
    assert.equal(view.after.tokens, 42 * 47);
    assert.equal(view.before.extraSuites, 12);
    assert.equal(view.after.checks, 12);
    assert.equal(view.after.extraSuites, 0);
    assert.equal(view.after.receivedChecks, 12);
    assert.equal(view.after.reportBytes, 1080);
    assert.equal(view.before.knownCost, 42 * (10 + 3 + 2.5 + 20) / 1e6);
    assert.equal(view.after.knownCost, view.before.knownCost);
    assert.equal(view.savings, 0);
    const code = comparison(data, { agent, workload: 'code', price: 'full' });
    assert.equal(code.after.knownCost, 24 * (10 + 30 + 2 + 20) / 1e6);
    assert.equal(code.after.costPerSuccess, null);
    assert.equal(code.savings, null);
  }
  const bad = structuredClone(evidence);
  const check = bad.blocks.find(b => b.arm === 'optimized').trials.find(t => t.id === 'suite-code-01').tools[0];
  check.extra = true;
  assert.throws(() => summarize(study, bad));
  check.extra = false;
  check.receivedAt = 1;
  assert.throws(() => summarize(study, bad));
  check.receivedAt = 2;
  check.answer = 'never public';
  assert.throws(() => summarize(study, bad));
});

test('one missing charge keeps the failure and earlier use, and prevents credit for an apparent saving', async () => {
  const runs = mockRuns();
  runs[0].trials[0] = { id: runs[0].trials[0].id, status: 'unmetered', calls: [{ ...cost }], problem: 'no-final' };
  const evidence = await record(study, runs, panel(runs));
  const data = summarize(study, evidence);
  const agent = study.blocks[0].agent;
  const v = comparison(data, { agent });
  assert.ok(v.interrupted);
  assert.equal(v.before.attempts, 30);
  assert.equal(v.before.calls, 41);
  assert.equal(v.before.costPerSuccess, null);
  assert.equal(v.savings, null);
  assert.equal(comparison(data, { agent, repeat: 2 }).interrupted, false);
  assert.equal(data.release, false);
});
