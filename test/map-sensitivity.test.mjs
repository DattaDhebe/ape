import assert from 'node:assert/strict';
import test from 'node:test';
import { frozen } from '../eval/agent/map/evidence.mjs';
import { matched } from '../eval/agent/map/sensitivity.mjs';

const study = await frozen();
const { plan, planSha256 } = study;
const writing = study.items.filter(t => t.workload === 'writing').map(t => t.id);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, actual + ' != ' + expected);

function fixture() {
  // Interleave votes unique to repeat four with votes shared across setups.
  const reviews = writing.flatMap(() => [['0000', '0000', '1111'], ['1111', '1111', '0000']]);
  const blocks = study.blocks.map(({ agent, arm, repeat, schedule }) => {
    const grade = repeat !== 4;
    const input = grade ? { baseline: 1000, map: 400, optimized: 100 }[arm] : 8000;
    const trials = schedule.map(({ id }) => {
      const item = study.items.find(t => t.id === id);
      const tool = item.workload === 'code' ? 'write_file' : 'read_file';
      const trial = {
        id, status: 'complete', grade, pass: grade, empty: false,
        calls: [{ input, cacheRead: 1000, cacheWrite: 0, output: 25, extraCost: 0 }],
        consulted: !!item.source, tools: item.inline ? [] : [{ tool, ok: true, bytes: 50 }],
      };
      if (item.workload === 'writing') trial.review = 2 * writing.indexOf(id) + Number(grade);
      return trial;
    });
    return { agent, arm, repeat, version: plan.agents[agent], planSha256,
      modelDigest: plan.runtime.digest, toolsHash: plan.toolHashes[agent], trials };
  });
  return { blocks, reviews };
}

test('matched repeats keep all setups and both clients, compact votes and leave frozen inputs intact', () => {
  const data = fixture();
  const original = structuredClone({ study, data });
  const { repeats, rows } = matched(study, data);
  assert.deepEqual({ study, data }, original);
  assert.deepEqual(repeats, [1, 2, 3]);
  assert.deepEqual(rows.map(r => [r.agent, r.workload]),
    ['codex', 'claude'].flatMap(a => plan.workloads.map(w => [a, w])));
  for (const row of rows) {
    const inline = row.workload === 'code' ? 0 : 6;
    for (const arm of ['baseline', 'map', 'optimized']) {
      assert.deepEqual(row[arm], { attempts: 12, first: 12, inline, inlinePassed: inline,
        fileTasks: 12 - inline, filePassed: 12 - inline, unknownCalls: 0 });
    }
    for (const [pair, observed, cold] of [['map', 0.5, 2 / 7], ['combined', 0.75, 3 / 7], ['role', 0.5, 0.2]]) {
      close(row.savings[pair].observed, observed);
      close(row.savings[pair].cold, cold);
    }
  }
});

test('the selection validates discarded blocks and votes before filtering', () => {
  const data = fixture();
  data.reviews[0][1] = '1111';
  assert.throws(() => matched(study, data), /writing review/);
  data.blocks.pop();
  assert.throws(() => matched(study, data), /Missing blocks/);
  assert.throws(() => matched({ ...study, plan: { ...plan, repeats: 3 } }, fixture()), /four-repeat/);
});

test('matched savings pool failed attempts and preserve unknown provider bills', () => {
  const data = fixture();
  for (const block of data.blocks.filter(b => b.agent === 'claude' && b.arm === 'optimized')) {
    for (const trial of block.trials.filter(t => t.id.startsWith('map-code-'))) {
      trial.grade = trial.pass = false;
    }
  }
  const trials = data.blocks.find(b => b.agent === 'claude' && b.arm === 'map' && b.repeat === 2).trials;
  const file = trials.find(t => t.id === 'map-writing-03');
  file.pass = file.consulted = false;
  const id = 'map-classification-01';
  trials[trials.findIndex(t => t.id === id)] = { id, calls: [], status: 'unmetered', problem: 'no-final' };
  const { rows } = matched(study, data);
  const claude = workload => rows.find(r => r.agent === 'claude' && r.workload === workload);
  assert.equal(claude('code').optimized.first, 0);
  assert.deepEqual(claude('code').savings.combined, { observed: null, cold: null });
  const text = claude('writing');
  assert.equal(text.map.first, 11);
  assert.equal(text.map.filePassed, 5);
  close(text.savings.map.observed, 1 - 600 * 12 / (1200 * 11));
  const labels = claude('classification');
  assert.equal(labels.map.unknownCalls, 1);
  assert.equal(labels.map.first, 11);
  assert.deepEqual(labels.savings.map, { observed: null, cold: null });
  assert.deepEqual(labels.savings.role, { observed: null, cold: null });
  close(labels.savings.combined.observed, 0.75);
});
