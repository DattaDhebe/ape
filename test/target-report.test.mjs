import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { readText } from '../eval/run.mjs';
import { protocol, published } from '../eval/agent/target/run.mjs';
import { decision, files } from '../scripts/export-target.mjs';
import { estimate } from '../profiles/tracker.mjs';

const study = await protocol();
const { rows, reviews } = await published(study);
const scripts = ['docs/repeat/math.js', 'docs/length/target-data.js', 'docs/length/target-math.js'];
const load = file => readText(new URL('../' + file, import.meta.url));
const context = {};
context.window = context;
for (const script of scripts) runInNewContext(await load(script), context);
const { apeTarget: data, TargetMath: math } = context;
const selectedIDs = study.plan.screens[2].selection.matched;
const tasks = Object.fromEntries(study.items.map(t => [t.id, t]));
const comparisons = [['baseline', 'short'], ['baseline', 'fixed'], ['baseline', 'target'], ['short', 'target'], ['short', 'fixed']];
const workloads = ['all', 'writing', 'code', 'classification', 'extraction', 'bounded', 'selected'];

function near(actual, expected) {
  if (expected === null) assert.equal(actual, null);
  else assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-12);
}

test('all three detector screens, the current panel, and every public measure match the frozen plan', async () => {
  assert.equal(study.planSha256, '700bc63e54100d50d5c2461e8917148e0c1ba2c83ed83c75dd550f233626f477');
  const summary = study.plan.screens.map(({ audit: a, selection: s }) =>
    [a.eligible, a.matched.length, a.controls, a.extra.length, a.incorrect.length, s.eligible, s.matched.length, s.extra.length]);
  assert.deepEqual(summary, [[24, 2, 48, 2, 0, 9, 0, 0], [32, 14, 64, 0, 0, 9, 1, 0], [32, 20, 64, 3, 0, 9, 2, 0]]);
  assert.deepEqual(selectedIDs, ['heldout-writing-08', 'heldout-writing-09']);
  assert.equal(rows.length, 384);
  for (const [file, text] of await files()) assert.equal(await load(file), text, file);
  assert.doesNotMatch(await load(scripts[1]), /"(?:answer|request|key|hash|votes|expected|buggy|reference|tests|review|prompt|path|cwd)"\s*:/);
});

function inspect(totals, runs, price) {
  const usage = runs.flatMap(t => t.calls);
  const fail = runs.length - usage.length;
  const passes = runs.filter(t => t.success).length;
  assert.equal(totals.attempts, runs.length);
  assert.equal(totals.passed, passes);
  assert.equal(totals.calls, runs.length);
  assert.equal(totals.unmetered, fail);
  for (const field of ['input', 'output', 'cacheRead', 'cacheWrite']) {
    assert.equal(totals[field], usage.reduce((sum, u) => sum + u[field], 0));
  }
  const priceFor = u => price === 'full' ? (u.input + u.cacheRead + u.cacheWrite + 4 * u.output) / 1e6 + u.extraCost : estimate(u);
  const cost = fail ? null : usage.reduce((sum, u) => sum + priceFor(u), 0);
  near(totals.cost, cost);
  near(totals.perSuccess, cost === null || !passes ? null : cost / passes);
  const limited = runs.filter(t => tasks[t.id].lo !== undefined);
  const metered = limited.filter(t => t.review !== null);
  const writing = runs.filter(t => tasks[t.id].workload === 'writing');
  assert.equal(totals.writing, writing.length);
  assert.equal(totals.bounded, limited.length);
  assert.equal(totals.withinAndCorrect, limited.filter(t => t.success).length);
  assert.equal(totals.missing, limited.length - metered.length);
  assert.equal(totals.short, metered.filter(t => reviews[t.review].words < tasks[t.id].lo).length);
  assert.equal(totals.long, metered.filter(t => reviews[t.review].words > tasks[t.id].hi).length);
  assert.equal(totals.inRange, metered.length - totals.short - totals.long);
  const passed = votes => [0, 1, 2, 3].every(i => votes.filter(v => v[i] === '1').length >= 2);
  assert.equal(totals.criteriaMet, writing.filter(t => t.review !== null && passed(reviews[t.review].votes)).length);
}

test('all 420 browser comparisons reconcile with masked grades, the schedule and the local meter', () => {
  let count = 0;
  for (const agent of ['codex', 'claude']) for (const repeat of [0, 1, 2]) {
    for (const [base, arm] of comparisons) for (const workload of workloads) for (const price of ['discount', 'full']) {
      const options = { agent, repeat, base, arm, workload, price };
      const output = math.compare(data, options);
      const [a, b] = [base, arm].map(key => rows.filter(t => t.agent === agent && t.arm === key &&
        (!repeat || t.repeat === repeat) && (workload === 'all' || tasks[t.id].workload === workload ||
          (workload === 'bounded' && tasks[t.id].lo) || (workload === 'selected' && selectedIDs.includes(t.id)))));
      assert.deepEqual(a.map(t => [t.repeat, t.id]), b.map(t => [t.repeat, t.id]));
      assert.ok(a.length > 0);
      inspect(output.base, a, price);
      inspect(output.arm, b, price);
      assert.equal(output.gained, a.filter((t, i) => !t.success && b[i].success).length);
      assert.equal(output.lost, a.filter((t, i) => t.success && !b[i].success).length);
      near(output.savings, output.base.perSuccess && output.arm.perSuccess !== null ?
        1 - output.arm.perSuccess / output.base.perSuccess : null);
      count++;
    }
  }
  assert.equal(count, 420);
});

test('unknown charges never qualify another subset of the same client for deployment', () => {
  const unknown = JSON.parse(JSON.stringify(data));
  const row = unknown.blocks[0].trials[0];
  Object.assign(row, { usage: null, status: 'unmetered', pass: false });
  const options = { agent: 'codex', workload: 'all', base: 'baseline', arm: 'fixed' };
  const result = math.compare(unknown, options);
  assert.equal(result.base.cost, null);
  assert.equal(result.savings, null);
  assert.match(decision(unknown, { ...options, workload: 'writing' }), /unknown charge/);
});
