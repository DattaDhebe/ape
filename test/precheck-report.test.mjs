import assert from 'node:assert/strict';
import test from 'node:test';
import { record, verify } from '../eval/agent/precheck/report.mjs';
import { outcomes } from '../eval/agent/precheck/outcomes.mjs';
import { blind } from '../eval/agent/report.mjs';

const items = [
  { id: 'c', workload: 'code', request: 'Increment', publicTests: [{ input: 0, expected: 1 }],
    tests: [{ input: 2, expected: 3 }] },
  { id: 'd', workload: 'classification', request: 'Look up the label', inline: false, expected: 'local' },
  { id: 'w', workload: 'writing', request: 'Write a note', inline: true, rubric: ['a', 'b', 'c', 'd'] },
];
const plan = {
  workloads: items.map(t => t.workload), uses: 200, repeats: 2, limit: 3, context: 4096,
  agents: { codex: 'v1', claude: 'v2' }, runtime: { digest: 'sample' }, toolHashes: { codex: 'a', claude: 'b' },
  rates: { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 4 },
};
const blocks = [];
for (const agent of Object.keys(plan.agents)) for (const repeat of [1, 2]) {
  for (const arm of ['baseline', 'optimized']) blocks.push({ agent, repeat, arm, schedule: items });
}
const study = { plan, planSha256: 'example', items, blocks };
const charge = input => ({ input, cacheRead: 20, cacheWrite: 4, output: 5, extraCost: 0 });
const read = () => ({ tool: 'read_file', ok: true, bytes: 31 });
const write = () => ({ tool: 'write_file', ok: true, bytes: 6 });
const runs = () => blocks.map(({ arm }) => ({
  trials: items.map(({ id, inline }) => ({
    id, status: 'complete', calls: [charge(arm === 'optimized' ? 100 : 800), charge(20)],
    tools: inline ? [] : id === 'c' ? [read(), write()] : [read(), { tool: 'search', ok: true, bytes: 12 }],
    answer: { c: 'function solve(x) { return x + 1 }', d: 'local', w: 'Private note' }[id],
    consulted: !inline, shownAt: arm === 'optimized' && id === 'c' ? 2 : null,
  })),
}));
const panel = blind(items, runs()).map(row => ({ ...row, votes: ['1111', '1111', '1010'], checks: '1111' }));
const original = await record(study, runs(), panel);
const counts = t => [t.shown, t.shownEdited, t.shownPassed, t.publicPassed, t.publicFailed];

test('precheck keeps both prices and all controls visible but requires hook exposure in every repeat', () => {
  const data = structuredClone(original);
  data.blocks[3].trials[0].shownAt = null;
  const report = verify(study, data);
  assert.deepEqual(report.qualifies, { codex: false, claude: false });
  for (const [price, band] of Object.entries(report.results)) {
    const { code, writing, classification } = band.codex;
    assert.deepEqual(counts(code.baseline), [0, 0, 0, 2, 0]);
    assert.deepEqual(counts(code.optimized), [1, 1, 1, 2, 0]);
    assert.equal(code.optimized.initialInput, 248);
    assert.equal(code.optimized.variableCost, 2 * (120 + 40 + (price === 'cold' ? 48 : 14)) / 1e6);
    assert.equal(code.meetsTarget, false);
    assert.equal(code.inconclusive, true);
    assert.deepEqual(code.byRepeat.map(t => t.meetsTarget), [true, false]);
    assert.equal(band.claude.code.meetsTarget, true);
    for (const group of [writing, classification]) for (const row of [group, ...group.byRepeat]) {
      assert.ok(row.savings > 0.3);
      assert.equal(row.meetsTarget, false);
      assert.deepEqual(counts(row.optimized), [0, 0, 0, 0, 0]);
    }
  }
  assert.doesNotMatch(JSON.stringify(data), /Private note|solve\(|local|answer|rubric/);
  assert.deepEqual(data.reviews, [panel[0].votes]);
});

test('precheck grades saved public tests independently of strict pass, completion and source consultation', async () => {
  const rows = runs();
  rows[1].trials[0].answer = 'function solve(x) { return 1 }';
  rows[3].trials[0].answer = 'function solve(x) { return 0 }';
  rows[1].trials[1].consulted = false;
  Object.assign(rows[5].trials[0], { status: 'limit', calls: [charge(100), charge(20), charge(10)], shownAt: 3 });
  Object.assign(rows[7].trials[0], { status: 'exit', answer: '', tools: [read()] });
  const data = await record(study, rows, panel);
  const result = t => [t.grade, t.pass, t.publicPassed];
  assert.deepEqual([1, 3, 5, 7].map(i => result(data.blocks[i].trials[0])), [
    [false, false, true], [false, false, false], [true, false, true], [false, false, null],
  ]);
  const doc = data.blocks[1].trials[1];
  assert.deepEqual(result(doc), [true, false, null]);
  assert.deepEqual(doc.tools, rows[1].trials[1].tools);
  for (const { codex, claude } of Object.values(verify(study, data).results)) {
    assert.deepEqual(counts(codex.code.optimized), [2, 2, 0, 1, 1]);
    assert.deepEqual(counts(claude.code.optimized), [2, 1, 0, 1, 0]);
    const t = codex.classification.byRepeat[0].optimized;
    assert.deepEqual([t.consulted, t.required, t.missedSource, t.modelReads, t.noLookup], [0, 1, 1, 1, 0]);
    assert.deepEqual([t.bytes, t.tools, t.toolCounts.read_file, t.toolCounts.search], [43, 2, 1, 1]);
  }
  doc.pass = true;
  assert.throws(() => verify(study, data));
});

test('precheck retains known charges and metered exposure on interrupted attempts without inferring edits', async () => {
  const rows = runs();
  rows[1].trials[0] = { id: 'c', status: 'unmetered', calls: [charge(100), charge(20)], shownAt: 2, problem: 'no-final' };
  rows[1].trials[1] = { id: 'd', status: 'unmetered', calls: [], shownAt: null, problem: 'invalid-usage' };
  const data = await record(study, rows, panel);
  assert.deepEqual(data.blocks[1].trials.slice(0, 2), rows[1].trials.slice(0, 2));
  for (const { codex, claude } of Object.values(verify(study, data).results)) {
    assert.equal(codex.code.savings, null);
    assert.equal(codex.code.inconclusive, true);
    assert.deepEqual(codex.code.byRepeat.map(t => t.meetsTarget), [false, true]);
    const arm = codex.code.optimized;
    assert.deepEqual(counts(arm), [2, 1, 1, 1, 0]);
    assert.deepEqual([arm.attempts, arm.calls, arm.unknownCalls, arm.input], [2, 4, 1, 240]);
    assert.deepEqual([arm.variableCostIsMinimum, arm.projectedCost, arm.costPerSuccess], [true, null, null]);
    assert.equal(codex.classification.optimized.initialInput, null);
    assert.equal(codex.classification.optimized.missedSource, 1);
    assert.equal(claude.code.meetsTarget, true);
  }
  for (const change of [{ shownAt: 3 }, { calls: [] }, { problem: 'private' }, { consulted: true },
    { tools: [] }, { publicPassed: null }, { calls: [charge(1), { ...charge(2), output: 0 }] }]) {
    const copy = structuredClone(data);
    Object.assign(copy.blocks[1].trials[0], change);
    assert.throws(() => verify(study, copy));
  }
});

test('precheck rejects impossible exposures, forged grades, leaked text and mismatched reviews', async () => {
  for (const [block, trial, change] of [
    [0, 0, { shownAt: 2 }], [1, 1, { shownAt: 2 }], [1, 2, { consulted: true, tools: [read()] }],
    [1, 1, { publicPassed: false }], [1, 2, { review: 1 }],
    ...[1, 1.5, 3, '2', undefined].map(shownAt => [1, 0, { shownAt }]),
    ...[{ consulted: false }, { tools: [{ ...read(), tool: 'search' }, write()] },
      { tools: [{ ...read(), ok: false }, write()] }, { tools: [read()], pass: false },
      { publicPassed: null }, { publicPassed: false }, { answer: 'private' }].map(change => [1, 0, change]),
  ]) {
    const data = structuredClone(original);
    Object.assign(data.blocks[block].trials[trial], change);
    assert.throws(() => verify(study, data));
  }
  const rows = runs();
  delete rows[1].trials[0].shownAt;
  await assert.rejects(record(study, rows, panel), /hook exposure/);
});

test('precheck accounts once for every failed repair and pairs gains and losses by task and repeat', async () => {
  const rows = runs();
  // One lost pass due to a failed public check and another due to a hidden one.
  rows[1].trials[0].answer = 'function solve(x) { return 0 }';
  rows[3].trials[0].answer = 'function solve(x) { return 1 }';
  rows[4].trials[0] = { id: 'c', status: 'unmetered', calls: [charge(50)], problem: 'no-final', shownAt: null };
  Object.assign(rows[6].trials[0], { answer: '', tools: [read()] });
  const data = await record(study, rows, panel);
  const scored = verify(study, data);
  const report = outcomes(study, data);
  for (const [key, band] of Object.entries(report.results)) {
    const a = band.codex.code, b = band.claude.code;
    assert.deepEqual([a.optimized.lost, a.optimized.gained, b.optimized.lost, b.optimized.gained], [2, 0, 0, 2]);
    assert.equal(a.optimized.costs.failedPublic.tasks, 1);
    assert.equal(a.optimized.costs.other.tasks, 1);
    assert.equal(b.baseline.costs.noSave.calls, 2);
    assert.equal(b.baseline.costs.interrupted.calls, 1);
    assert.equal(b.baseline.costPerSuccess, null);
    for (const agent of ['codex', 'claude']) {
      const code = band[agent].code;
      for (const group of [code, ...code.byRepeat]) {
        for (const arm of ['baseline', 'optimized']) {
          const { gained, lost, costs, ...original } = group[arm];
          const sum = Object.values(costs).reduce((n, r) => n + r.spend, 0);
          assert.ok(Math.abs(sum - original.variableCost) <= 1e-12);
          const reference = scored.results[key][agent].code;
          assert.deepEqual(original, (group === code ? reference : reference.byRepeat[group.repeat - 1])[arm]);
        }
      }
    }
  }
});
