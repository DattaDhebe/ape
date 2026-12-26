import assert from 'node:assert/strict';
import test from 'node:test';
import { auditTrial, moduleText, savings, verify } from '../eval/agent/edges/report.mjs';

// Artificial grades, costs and tool sequences. No study answers or models.
const workloads = ['code', 'extraction', 'classification', 'writing'];
const items = workloads.flatMap(workload => Array.from({ length: workload === 'code' ? 6 : 2 }, (_, i) => ({
  id: workload + i, workload, lo: 4, hi: 8,
  ...(workload === 'code' ? { file: 'fix.js', report: 'focus' } : i ? { source: 'guide.txt' } : {}),
})));
const plan = { limit: 8, context: 24576, output: 2048, workloads,
  rates: { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 4 } };
const blocks = [];
for (const agent of ['codex', 'claude']) for (const repeat of [1, 2]) {
  for (const arm of ['baseline', 'optimized']) blocks.push({ agent, repeat, arm, schedule: items });
}
const study = { items, plan, planSha256: 'fixture', blocks };

function sample() {
  const grades = items.filter(t => t.file || t.workload === 'writing').map((t, i) =>
    ({ id: 'R' + (i + 1), task: t.id, votes: Array(3).fill(t.file ? '1' : '1111') }));
  function trial(item, optimized) {
    const charges = Array.from({ length: optimized ? 3 : 4 }, () => [optimized ? 80 : 280, 100, 0, 5]);
    const row = { id: item.id, status: 'complete', charges, edge: null, host: [], source: !!item.source,
      tools: item.source ? [['read_file', 1, true]] : [], user: null };
    const grade = grades.find(t => t.task === item.id);
    if (grade) row.review = grade.id;
    if (item.file) {
      row.working = true;
      if (optimized) {
        row.tools = [['read_file', 1, true], ['write_file', 2, true]];
        row.edge = [2, 2, true, true];
        row.host = [['before', 1, 7], ['after', 2, 8]];
        row.user = [['host', 7], ['host', 8]];
      } else {
        row.tools = [['check', 1, false, 7, 2], ['write_file', 2, true], ['check', 3, true, 8, 4]];
        row.user = [['manual', 7], ['manual', 8]];
      }
    } else if (item.workload === 'writing') row.words = 6;
    else row.exact = true;
    return row;
  }
  return { plan: study.planSha256, grades, blocks: blocks.map(({ schedule, ...meta }) =>
    ({ ...meta, rows: schedule.map(item => trial(item, meta.arm === 'optimized')) })) };
}

const select = (results, group = 'code', repeat = 0, agent = 'codex') =>
  results.find(t => t.agent === agent && t.group === group && t.repeat === repeat);

test('aggregate read, probe, hint, adoption and receipt counts independently of model calls', () => {
  const data = sample();
  const rows = data.blocks[1].rows;
  rows[0].edge = [2, 0, false, false];
  rows[1].edge = [2, 5, false, false];
  rows[2].edge = [2, 2, true, false];
  rows[3].edge = null;
  const before = structuredClone(data);
  const results = verify(study, data);
  assert.deepEqual(data, before);
  assert.equal(results.length, 30);
  const row = select(results);
  const totals = a => [a.originalReads, a.probes, a.hints, a.adopted, a.automatic, a.manual, a.tests, a.calls];
  assert.deepEqual(totals(row.baseline), [0, 0, 0, 0, 0, 24, 24, 48]);
  assert.deepEqual(totals(row.optimized), [11, 23, 9, 8, 24, 0, 47, 36]);
  assert.equal(select(results, 'all').optimized.tests, 47);
  assert.equal(select(results, 'all').optimized.attempts, 24);
  assert.equal(select(results, 'code', 1).optimized.hints, 3);
  assert.equal(select(results, 'code', 0, 'claude').optimized.hints, 12);
  assert.equal(select(results, 'classification').threshold, false);
  assert.ok(row.threshold && row.stretch);
  assert.equal(row.baseline.cost, 48 * 310 / 1e6);
  assert.equal(row.optimized.full, 36 * 200 / 1e6);
  assert.equal(savings(row, 'full'), 0.625);
  const expected = 1 - (row.optimized.cost + 24 * 0.01 + 23 * 0.02) / (row.baseline.cost + 24 * 0.01);
  assert.ok(Math.abs(savings(row, 'cost', 0.01, 0.02) - expected) < 1e-12);
  assert.deepEqual(JSON.parse(moduleText(results).replace(/^globalThis\.APE_EDGES = /, '').trim().slice(0, -1)), results);
});

test('missing, mistimed or unsupported hints and extra fields are rejected at collection and verification', () => {
  for (const change of [
    row => { delete row.edge; },
    row => { row.edge = [2, 2, true]; },
    row => { row.edge[0] = 1; }, row => { row.edge[0] = 4; }, row => { row.edge[0] = 2.5; },
    row => { row.edge[1] = -1; }, row => { row.edge[1] = 6; }, row => { row.edge[1] = 1; },
    row => { row.edge[2] = 1; }, row => { row.edge[2] = false; }, row => { row.edge[3] = 'yes'; },
    row => { row.tools[0][2] = false; }, row => { row.tools[0][1] = 2; },
    row => { row.tools[0][0] = 'search'; }, row => { row.tools[1][1] = 1; },
    row => { row.working = false; delete row.review; },
    row => { row.host[0][1] = 0; }, row => { row.reply = 'private'; },
  ]) {
    const data = sample();
    const row = data.blocks[1].rows[0];
    change(row);
    assert.throws(() => auditTrial(plan, blocks[1], items[0], row));
    assert.throws(() => verify(study, data));
  }
  for (const [b, i] of [[0, 0], [1, 7]]) {
    const data = sample();
    data.blocks[b].rows[i].edge = [2, 0, false, false];
    assert.throws(() => verify(study, data));
  }
});

test('the pooled target requires hints and automatic receipts in both rounds and no lost fixes', () => {
  const data = sample();
  const second = data.blocks[3].rows.filter(t => t.working);
  for (const row of second) row.edge = [2, 2, false, false];
  const results = verify(study, data);
  assert.ok(select(results, 'code', 1).threshold);
  assert.ok(savings(select(results), 'full') > 0.5);
  for (const group of ['code', 'all']) {
    assert.equal(select(results, group).threshold, false);
    assert.equal(select(results, group).stretch, false);
  }
  const manual = sample();
  for (const row of manual.blocks[3].rows.filter(t => t.working)) {
    row.tools = [['check', 1, false, 7, 2], ['read_file', 1, true], ['write_file', 2, true], ['check', 2, true, 8, 3]];
    row.host = [];
    row.user = [['manual', 7], ['manual', 8]];
  }
  const pooled = select(verify(study, manual));
  assert.ok(pooled.optimized.hints && pooled.optimized.automatic);
  assert.equal(pooled.threshold, false);
  const lost = sample();
  const row = lost.blocks[1].rows[0];
  row.working = row.edge[3] = false;
  delete row.review;
  const failed = select(verify(study, lost));
  assert.equal(failed.lostFixes, 1);
  assert.equal(failed.threshold, false);
});

test('unmetered attempts retain earlier probes and charges but cannot certify adoption or cost', () => {
  const data = sample();
  const rows = data.blocks[1].rows;
  const row = rows[0] = { id: rows[0].id, charges: rows[0].charges.slice(0, 2), status: 'unmetered',
    problem: 'no-final', host: [], edge: [2, 3, true, false] };
  const result = select(verify(study, data));
  assert.equal(result.optimized.probes, 25);
  assert.equal(result.optimized.calls, 35);
  assert.equal(result.optimized.unknown, 1);
  assert.equal(result.optimized.adopted, 11);
  assert.equal(result.optimized.passes, 11);
  assert.equal(result.threshold, false);
  assert.equal(savings(result, 'cost', 0.1, 0.2), null);
  row.edge[3] = true;
  assert.throws(() => verify(study, data));
  row.edge = [3, 3, true, false];
  assert.throws(() => verify(study, data));
  row.edge = [3, 3, false, false];
  const interrupted = select(verify(study, data));
  assert.equal(interrupted.optimized.probes, 25);
  assert.equal(interrupted.optimized.hints, 11);
  row.edge[0] = 4;
  assert.throws(() => verify(study, data));
});

test('no successes and no baseline spend are undefined, a free successful candidate is measurable', () => {
  const row = select(verify(study, sample()));
  for (const arm of [row.baseline, row.optimized]) {
    arm.passes = 0;
    assert.equal(savings(row, 'cost'), null);
    arm.passes = 12;
  }
  assert.equal(savings(row, 'cost', 0, -1), null);
  assert.equal(savings(row, 'cost', NaN), null);
  row.optimized.cost = 0;
  assert.equal(savings(row, 'cost'), 1);
  row.baseline.cost = 0;
  assert.equal(savings(row, 'cost'), null);
});
