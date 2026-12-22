import test from 'node:test';
import assert from 'node:assert/strict';
import { sensitivity } from '../scripts/rows-sensitivity.mjs';
import { protocol } from '../eval/agent/rows/run.mjs';

const study = await protocol();
const { plan, planSha256 } = study;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + ' != ' + b);

function fixture() {
  const reviews = Array.from({ length: 4 }, () => ['1111', '1111', '0000']);
  const blocks = study.blocks.map(({ arm, agent, repeat, schedule }) => {
    const input = arm === 'baseline' ? 1000 : 400;
    const charge = { input, output: 25, cacheRead: 1000, cacheWrite: 0, extraCost: 0 };
    const trials = schedule.map(({ id }) => {
      const t = { id, grade: true, pass: true, status: 'complete', publicPassed: null,
        empty: false, calls: [charge], tools: [] };
      if (id.startsWith('rows-writing-')) t.review = Number(id.slice(-2)) - 1;
      if (id.startsWith('rows-code-')) {
        t.executable = t.publicPassed = true;
        t.tools.push({ tool: 'write_file', ok: true, bytes: 5 },
          { tool: 'check', ok: true, received: true, bytes: 50, passes: 8 });
        t.calls.push(charge);
      }
      return t;
    });
    return { arm, agent, repeat, planSha256, trials, version: plan.agents[agent],
      modelDigest: plan.runtime.digest, toolsHash: plan.toolHashes[agent] };
  });
  return { blocks, reviews };
}

test('omissions reprice all retained calls and keep votes, schedules and initial token counts separate', () => {
  const data = fixture();
  const original = structuredClone(data);
  const { omissions, formats } = sensitivity(study, data);
  assert.deepEqual(data, original);
  for (const agent of Object.keys(plan.agents)) for (const name of plan.workloads) {
    const rows = omissions[agent][name];
    assert.deepEqual(rows.map(r => r.omitted), [1, 2, 3, 4].map(n => 'rows-' + name + '-0' + n));
    for (const { observed, cold } of rows) {
      close(observed.baseline, (name === 'code' ? 2 : 1) * 1200 / 1e6);
      close(observed.savings, 0.5);
      close(cold.savings, 2 / 7);
      assert.equal(observed.meetsTarget, true);
      assert.equal(cold.meetsTarget, false);
    }
    const { pretty, minified, nested } = formats[agent][name];
    assert.deepEqual(pretty.optimized, { attempts: 4, first: 4, initialInput: 5600 });
    assert.deepEqual(minified.baseline, { attempts: 2, first: 2, initialInput: 4000 });
    assert.deepEqual(nested.optimized, { attempts: 2, first: 2, initialInput: 2800 });
  }
});

test('a failure remains billable and declines in any repeat disqualify the comparison', () => {
  const data = fixture();
  const { trials } = data.blocks.find(b => b.agent === 'codex' && b.arm === 'optimized' && b.repeat === 2);
  for (const id of ['rows-code-01', 'rows-extraction-04']) {
    const t = trials.find(t => t.id === id);
    t.pass = t.grade = false;
    if (t.executable) t.executable = false;
  }
  const { code, extraction } = sensitivity(study, data).omissions.codex;
  assert.equal(code[0].observed.meetsTarget, true);
  assert.equal(code[1].observed.meetsTarget, false);
  assert.deepEqual(code[1].observed.byRepeat.map(r => r.declines), [[], ['flat', 'overall', 'executable']]);
  close(code[1].observed.optimized, 1200 * 6 / 5 / 1e6);
  assert.deepEqual(extraction[0].cold.declines, ['nested', 'overall']);
  assert.equal(extraction[3].observed.meetsTarget, true);
});

test('zero passes and unknown charges give undefined comparisons even when dropping the interruption', () => {
  const data = fixture();
  const id = 'rows-classification-02';
  const { trials } = data.blocks.find(b => b.agent === 'claude' && b.arm === 'baseline');
  trials[trials.findIndex(t => t.id === id)] = { id, calls: [], status: 'unmetered', problem: 'no-final' };
  for (const b of data.blocks.filter(b => b.agent === 'codex' && b.arm === 'optimized')) {
    for (const t of b.trials.filter(t => t.id.startsWith('rows-classification-'))) t.pass = t.grade = false;
  }
  const { formats, omissions } = sensitivity(study, data);
  assert.equal(formats.claude.classification.minified.baseline.initialInput, null);
  assert.equal(omissions.claude.classification[1].observed.savings, null);
  assert.equal(omissions.claude.code[1].cold.inconclusive, true);
  assert.equal(omissions.codex.classification[0].cold.optimized, null);
  assert.equal(omissions.codex.classification[0].cold.savings, null);
  assert.equal(omissions.codex.writing[0].observed.meetsTarget, true);
  data.reviews[0][0] = '0000';
  assert.throws(() => sensitivity(study, data), /writing review/);
});
