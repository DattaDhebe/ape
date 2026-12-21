import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/map/evidence.mjs';
import { record, verify } from '../eval/agent/map/report.mjs';
import { protocol, source } from '../eval/agent/map/run.mjs';

const study = await protocol();
const tasks = new Map(study.items.map(t => [t.id, t]));
const pairs = { map: ['baseline', 'map'], combined: ['baseline', 'optimized'], role: ['map', 'optimized'] };
const prices = { observed: { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 },
  cold: { input: 1, output: 4, cacheRead: 1, cacheWrite: 1 } };
const close = (actual, expected) => expected === null ? assert.equal(actual, null) :
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-10, actual + ' != ' + expected);
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
const pending = t => t.status === 'unmetered';
const inline = t => tasks.get(t.id).inline === true;
const required = t => tasks.get(t.id).source !== undefined;
const read = t => t.tools.some(a => a.ok && a.bytes && ['read_file', 'search'].includes(a.tool));

function auditArm(total, rows, rates) {
  const completed = rows.filter(t => !pending(t));
  const unknown = rows.length - completed.length;
  const passed = completed.filter(t => t.pass);
  const calls = rows.flatMap(t => t.calls);
  const initial = rows.map(t => t.calls[0]);
  const actions = completed.flatMap(t => t.tools);
  assert.deepEqual([total.attempts, total.first, total.success], [rows.length, passed.length, passed.length]);
  assert.equal(total.firstAccuracy, passed.length / rows.length);
  assert.equal(total.eventualAccuracy, total.firstAccuracy);
  assert.equal(total.inline, rows.filter(inline).length);
  assert.equal(total.fileTasks, rows.length - total.inline);
  assert.equal(total.inlinePassed, passed.filter(inline).length);
  assert.equal(total.filePassed, passed.length - total.inlinePassed);
  assert.equal(total.required, rows.filter(required).length);
  assert.equal(total.consulted, completed.filter(t => t.consulted).length);
  assert.equal(total.missedSource, rows.filter(t => required(t) && !t.consulted).length);
  assert.equal(total.noLookup, completed.filter(t => required(t) && !read(t)).length);
  assert.equal(total.modelReads, completed.filter(read).length);
  assert.equal(total.bytes, sum(actions, 'bytes'));
  assert.equal(total.tools, actions.length);
  for (const [tool, count] of Object.entries(total.toolCounts)) {
    assert.equal(count, actions.filter(a => a.tool === tool).length);
  }
  assert.equal(total.initialInput, initial.every(Boolean) ?
    sum(initial, 'input') + sum(initial, 'cacheRead') + sum(initial, 'cacheWrite') : null);
  assert.equal(total.calls, calls.length);
  assert.equal(total.unknownCalls, unknown);
  assert.equal(Boolean(total.variableCostIsMinimum), unknown > 0);
  for (const key of [...Object.keys(rates), 'extraCost']) assert.equal(total[key], sum(calls, key));
  const spend = calls.reduce((n, c) => n + c.extraCost +
    (c.input + 4 * c.output + rates.cacheRead * c.cacheRead + rates.cacheWrite * c.cacheWrite) / 1e6, 0);
  assert.equal(total.setup, 0);
  close(total.variableCost, spend);
  close(total.projectedCost, unknown ? null : spend * 200 / rows.length);
  const cost = unknown || !passed.length ? null : spend / passed.length;
  close(total.costPerSuccess, cost);
  return cost;
}

function replay({ plan }, { blocks }, reports) {
  for (const [pair, arms] of Object.entries(pairs)) for (const agent of ['codex', 'claude']) {
    const selected = blocks.filter(b => b.agent === agent && arms.includes(b.arm));
    let eligible = true;
    for (const [band, rates] of Object.entries(prices)) for (const workload of plan.workloads) {
      const group = reports[pair].results[band][agent][workload];
      assert.deepEqual(group.rates, rates);
      assert.deepEqual(group.byRepeat.map(r => r.repeat), [1, 2, 3, 4]);
      let meets = true;
      for (const row of [...group.byRepeat, group]) {
        const batch = selected.filter(b => row === group || b.repeat === row.repeat);
        const [a, b] = arms.map((arm, i) => {
          const rows = batch.filter(t => t.arm === arm).flatMap(t => t.trials)
            .filter(t => tasks.get(t.id).workload === workload);
          assert.equal(rows.length, row === group ? 16 : 4);
          return auditArm(i ? row.optimized : row.baseline, rows, rates);
        });
        const savings = a && b !== null ? 1 - b / a : null;
        close(row.savings, savings);
        const uncertain = savings === null || batch.some(t => t.trials.some(pending));
        if (uncertain) assert.equal(row.inconclusive, true);
        const pass = !uncertain && savings >= 0.3 - 8 * Number.EPSILON &&
          row.optimized.inlinePassed >= row.baseline.inlinePassed && row.optimized.filePassed >= row.baseline.filePassed;
        assert.equal(row.meetsTarget, pass && (row !== group || meets));
        meets &&= pass;
      }
      eligible &&= meets && !group.inconclusive;
    }
    assert.equal(reports[pair].qualifies[agent], eligible);
  }
}

test('map public records reconcile 384 sessions across all three comparisons and both prices', async () => {
  const data = JSON.parse(await source('evidence.json'));
  assert.equal(data.blocks.length, 24);
  for (const [i, block] of data.blocks.entries()) {
    assert.deepEqual(block.trials.map(t => t.id), study.blocks[i].schedule.map(t => t.id));
    for (const t of block.trials.filter(t => !pending(t))) {
      const code = tasks.get(t.id).workload === 'code';
      const saved = t.tools.some(a => a.tool === 'write_file' && a.ok && a.bytes);
      if (t.consulted) assert.ok(!inline(t) && read(t));
      assert.equal(t.pass, t.status === 'complete' && t.grade && (code ? saved : inline(t) || t.consulted));
    }
  }
  const original = verify(study, data);
  replay(study, data, original);
  const report = await published();
  for (const pair of Object.keys(pairs)) {
    for (const agent of ['codex', 'claude']) {
      const affected = agent === 'claude' || pair !== 'combined';
      if (affected) assert.equal(report[pair].qualifies[agent], false);
      for (const band of Object.keys(prices)) for (const key of study.plan.workloads) {
        const group = report[pair].results[band][agent][key];
        const fixed = original[pair].results[band][agent][key];
        if (!affected) assert.deepEqual(group, fixed);
        else {
          assert.deepEqual(group.byRepeat.slice(0, 3), fixed.byRepeat.slice(0, 3));
          for (const [row, raw] of [[group, fixed], [group.byRepeat[3], fixed.byRepeat[3]]]) {
            assert.equal(row.splitPath && row.inconclusive && !row.meetsTarget, true);
            assert.doesNotMatch(row.reasons.join(' '), /provider interruption|unverified provider charge/);
            assert.equal(row.reasons.includes('Further usage is unknown. Recorded spend is a minimum.'),
              Boolean(row.baseline.unknownCalls || row.optimized.unknownCalls));
            assert.deepEqual(row.baseline, raw.baseline);
            assert.deepEqual(row.optimized, raw.optimized);
            assert.equal(row.savings, raw.savings);
          }
        }
      }
    }
  }
});

// Use the frozen exact-answer tasks to exercise cases that may never occur in a live run.
const workloads = ['classification', 'extraction'];
const items = study.items.filter(t => workloads.includes(t.workload));
const blocks = study.blocks.map(b => ({ ...b, schedule: items }));
const sample = { ...study, plan: { ...study.plan, workloads }, blocks, items };
const charge = input => ({ input, cacheRead: 10, cacheWrite: 2, output: 5, extraCost: 0 });
const runs = () => blocks.map(({ arm }) => ({
  trials: items.map(({ id, expected, inline }) => ({
    id, status: 'complete', answer: typeof expected === 'string' ? expected : JSON.stringify(expected),
    calls: [charge({ baseline: 900, map: 300, optimized: 100 }[arm]), charge(5)], consulted: !inline,
    tools: inline ? [] : [{ tool: 'read_file', ok: true, bytes: 28 }, { tool: 'search', ok: true, bytes: 7 }],
  })),
}));
const index = blocks.findIndex(b => b.agent === 'claude' && b.arm === 'map' && b.repeat === 2);
const file = items.findIndex(t => t.id === 'map-classification-03');
const target = rows => rows[index].trials[file];

test('map synthetic wrong-file lookups keep the charges and activity but lose credit for a correct answer', async () => {
  const rows = runs();
  target(rows).consulted = false;
  const data = await record(sample, rows, []);
  const trial = target(data.blocks);
  assert.deepEqual([trial.grade, trial.pass, trial.tools], [true, false, target(rows).tools]);
  replay(sample, data, verify(sample, data));
  for (const change of [{ pass: true }, { consulted: true }, { consulted: 0 }, { answer: 'private' },
    { consulted: true, tools: [], pass: true }]) {
    const copy = structuredClone(data);
    Object.assign(target(copy.blocks), change);
    assert.throws(() => verify(sample, copy));
  }
  const stale = structuredClone(data);
  stale.blocks[index].planSha256 = 'old';
  assert.throws(() => verify(sample, stale), /block/);
  delete trial.consulted;
  assert.throws(() => verify(sample, data), /source consultation/);
  delete target(rows).consulted;
  await assert.rejects(record(sample, rows, []), /source consultation/);
});

test('map synthetic interruption keeps earlier calls and only vetoes comparisons sharing the interrupted arm', async () => {
  const rows = runs();
  const trials = rows[index].trials;
  trials[file] = { id: trials[file].id, status: 'unmetered', calls: [charge(25)], problem: 'no-final' };
  trials[file + 1] = { id: trials[file + 1].id, status: 'unmetered', calls: [], problem: 'invalid-usage' };
  const data = await record(sample, rows, []);
  assert.deepEqual(data.blocks[index].trials.slice(file, file + 2), trials.slice(file, file + 2));
  const reports = verify(sample, data);
  replay(sample, data, reports);
  assert.deepEqual(reports.combined.qualifies, { claude: true, codex: true });
  for (const name of ['map', 'role']) assert.deepEqual(reports[name].qualifies, { claude: false, codex: true });
  target(data.blocks).calls[0].output = 0;
  assert.throws(() => verify(sample, data), /known charge/);
});
