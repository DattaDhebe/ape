import assert from 'node:assert/strict';
import test from 'node:test';
import { blind } from '../eval/agent/report.mjs';
import { protocol } from '../eval/agent/volume/run.mjs';
import { labeled } from '../eval/agent/volume/record.mjs';
import { breakdown } from '../eval/agent/volume/breakdown.mjs';
import { record, verify } from '../eval/agent/volume/report.mjs';

const study = await protocol();
const examples = new Map(study.items.map(task => [task.id, task]));

// Exercise decisions without model runs. Only use these cases in memory.
// Make replies free of substantive errors except where the test specifies
// which attempt to withhold. No code save, so repair cost stays undefined.
async function sample(skip = () => false) {
  const runs = study.blocks.map(block => ({
    trials: block.schedule.map(({ id }) => {
      const task = examples.get(id);
      const usage = { input: block.arm === 'baseline' ? 2000 : 500, cacheRead: 25, cacheWrite: 0,
        output: 50, extraCost: 0 };
      const raw = block.arm === 'baseline' && task.report !== 'focus';
      const ok = task.report !== 'mixed';
      const tools = task.file || task.inline ? [] : [{ tool: 'check', ok, bytes: raw ? 14650 : 845,
        passes: task.report === 'focus' ? 6 : 144, received: true,
        clipped: raw && (block.agent === 'codex' || !ok) }];
      const answer = task.file ? '' : skip(task, block) ? 'unknown' :
        task.workload === 'extraction' ? JSON.stringify(task.expected) : task.expected ?? 'message';
      return { id, status: 'complete', calls: [usage, usage], answer, tools };
    }),
  }));
  const panel = blind(study.items, runs).map(row => ({ ...row, checks: '1111', votes: Array(3).fill('1111') }));
  return record(study, labeled(study, runs), panel);
}

test('missing repairs cannot qualify, even with substantial other savings and valid clipped receipts', async () => {
  const data = await sample();
  const { qualifies, results } = verify(study, data);
  for (const price of Object.values(results)) for (const [agent, groups] of Object.entries(price)) {
    assert.equal(qualifies[agent], false);
    assert.equal(groups.code.savings, null);
    assert.ok(groups.code.inconclusive);
    for (const g of [groups.extraction, groups.writing, groups.classification]) {
      assert.equal(g.baseline.delivered, 6);
      assert.equal(g.baseline.clipped, agent === 'codex' ? 4 : 2);
      assert.equal(g.optimized.omitted, 132 * 4);
      assert.equal(g.baseline.omitted, 0);
      assert.equal(g.optimized.failed, 2);
      assert.ok(g.meetsTarget);
      assert.equal(g.lost, 0);
    }
  }
});

test('replacement passes cannot hide the loss of an original answer', async () => {
  const data = await sample((task, { arm }) => task.workload === 'extraction' &&
    task.id.endsWith(arm === 'baseline' ? '01' : '02'));
  for (const band of Object.values(verify(study, data).results)) for (const { extraction } of Object.values(band)) {
    assert.equal(extraction.baseline.first, extraction.optimized.first);
    assert.ok(extraction.savings > 0.5);
    assert.equal(extraction.lost, 2);
    assert.equal(extraction.gained, 2);
    assert.ok(!extraction.meetsTarget);
    assert.ok(extraction.byRepeat.every(r => r.lost === 1 && r.gained === 1 && !r.meetsTarget));
  }
});

test('secondary size comparison keeps failed requests and drops both repeats of a project together', async () => {
  const data = await sample((task, block) => task.workload === 'classification' &&
    block.arm === 'optimized' && task.inline);
  const report = breakdown(study, data);
  assert.equal(report.length, 16);
  for (const { workload, pooled, large, other, leaveOut } of report) {
    const code = workload === 'code';
    assert.equal(leaveOut.length, code ? 6 : 4);
    assert.equal(large.baseline.tasks, code ? 8 : 4);
    assert.equal(other.optimized.tasks, 4);
    for (const arm of ['baseline', 'optimized']) {
      for (const k of ['tasks', 'first', 'calls', 'tokens', 'openingTokens', 'spend']) {
        assert.ok(Math.abs(pooled[arm][k] - large[arm][k] - other[arm][k]) < 1e-10);
      }
    }
    if (code) assert.ok(leaveOut.every(v => v === null));
    if (workload === 'classification') {
      assert.equal(large.optimized.first, 4);
      assert.equal(other.optimized.first, 2);
      assert.equal(leaveOut[0], large.savings);
      assert.ok(leaveOut.slice(1).every(v => v < pooled.savings));
    }
  }
});

test('replaying a modified ledger rejects private content, forged clips, changed order or unearned test credit', async () => {
  const data = await sample();
  const block = data.blocks.findIndex(b => b.arm === 'optimized');
  const index = data.blocks[block].trials.findIndex(t => t.tools.some(a => a.received));
  for (const mutate of [
    t => { t.tools[0].clipped = true; }, t => { t.tools[0].passes++; },
    t => { t.tools[0].received = false; }, t => { t.tools[0].transcript = 'private'; },
    t => { t.calls[0].output = -1; }, t => { t.answer = 'private'; }, t => { t.id = 'wrong'; },
  ]) {
    const copy = structuredClone(data);
    mutate(copy.blocks[block].trials[index]);
    assert.throws(() => verify(study, copy));
  }
});

test('restore the frozen reader metadata without changing any observation or accepting substituted labels', () => {
  const stripped = study.blocks.map(b => ({ trials: b.schedule.map(({ id }) => ({ id })) }));
  const before = structuredClone(stripped);
  for (const [i, block] of labeled(study, stripped).entries()) {
    assert.equal(block.agent, study.blocks[i].agent);
    assert.equal(block.arm, study.blocks[i].arm);
    assert.equal(block.trials, stripped[i].trials);
  }
  assert.deepEqual(stripped, before);
  assert.throws(() => labeled(study, stripped.slice(1)));
  stripped[0].arm = 'optimized';
  assert.throws(() => labeled(study, stripped));
  delete stripped[0].arm;
  stripped[0].trials.reverse();
  assert.throws(() => labeled(study, stripped));
});
