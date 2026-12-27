import assert from 'node:assert/strict';
import test from 'node:test';
import { auditTrial, moduleText, savings, verify } from '../eval/agent/finish/report.mjs';

const workloads = ['code', 'extraction', 'classification', 'writing'];
const plan = { limit: 8, output: 2048, context: 24576, workloads,
  rates: { input: 1, output: 4, cacheRead: 0.1, cacheWrite: 1.25 } };
const items = workloads.flatMap(workload => Array.from({ length: workload === 'code' ? 6 : 2 }, (_, i) => ({
  id: workload + i, workload, lo: 5, hi: 15,
  ...(workload === 'code' ? { file: 'module.js', countsOnly: i % 3 !== 2, report: 'focus' } :
    i ? { source: 'example.json' } : {}),
})));
const blocks = [];
for (const agent of ['codex', 'claude']) for (const repeat of [1, 2]) {
  const order = ['baseline', 'receipts', 'optimized'];
  for (const arm of repeat === 1 ? order : order.reverse()) {
    blocks.push({ agent, arm, repeat, schedule: repeat === 1 ? items : items.slice().reverse() });
  }
}
const study = { plan, items, blocks, planSha256: 'example' };

// Independent synthetic trajectories, including receipt-only controls.
function sample() {
  const grades = items.filter(t => t.file || t.workload === 'writing').map((t, i) =>
    ({ id: 'R' + (i + 1), task: t.id, votes: Array(3).fill(t.file ? '1' : '1111') }));
  function trial(item, arm) {
    const finish = arm === 'optimized' && item.countsOnly === true;
    const input = { baseline: 1200, receipts: 500, optimized: 100 }[arm];
    const charges = Array.from({ length: finish ? 3 : 4 }, () => [input, 100, 4, 5]);
    const row = { id: item.id, status: 'complete', charges, finish, host: [], user: null,
      source: !!item.source, tools: item.source ? [['read_file', 1, true]] : [] };
    const grade = grades.find(g => g.task === item.id);
    if (grade) row.review = grade.id;
    if (item.file) {
      row.working = true;
      row.tools = [arm === 'baseline' ? ['check', 1, false, 7, 2] : ['read_file', 1, true],
        ['write_file', 2, true], ['check', 3, true, 8, finish ? null : 4]];
      row.host = arm === 'baseline' ? [] : [['before', 1, 7]];
      row.user = [[arm === 'baseline' ? 'manual' : 'host', 7], ['manual', 8]];
    } else if (item.workload === 'writing') row.words = 10;
    else row.exact = true;
    return row;
  }
  return { plan: study.planSha256, grades, blocks: blocks.map(({ schedule, ...meta }) =>
    ({ ...meta, rows: schedule.map(t => trial(t, meta.arm)) })) };
}

function pick(results, from = 'baseline', to = 'optimized', group = 'code', repeat = 0, agent = 'codex') {
  return results.find(t => t.agent === agent && t.group === group && t.repeat === repeat &&
    t.from === from && t.to === to);
}

test('three matched comparisons count every attempt and only bill actual calls and requested fees', () => {
  const data = sample();
  const before = structuredClone(data);
  const results = verify(study, data);
  assert.deepEqual(data, before);
  assert.equal(results.length, 90);
  const combined = pick(results), receipts = pick(results, 'baseline', 'receipts');
  const close = pick(results, 'receipts', 'optimized');
  assert.deepEqual(combined.baseline, receipts.baseline);
  assert.deepEqual(receipts.optimized, close.baseline);
  assert.deepEqual(combined.optimized, close.optimized);
  const stats = t => [t.attempts, t.passes, t.working, t.observed, t.calls, t.automatic, t.manual, t.finishes];
  assert.deepEqual(stats(combined.baseline), [12, 12, 12, 12, 48, 0, 24, 0]);
  assert.deepEqual(stats(close.baseline), [12, 12, 12, 0, 48, 12, 12, 0]);
  assert.deepEqual(stats(close.optimized), [12, 12, 12, 0, 40, 12, 12, 8]);
  assert.equal(pick(results, 'baseline', 'optimized', 'all').optimized.attempts, 24);
  assert.equal(pick(results, 'receipts', 'optimized', 'code', 2, 'claude').optimized.finishes, 4);
  assert.equal(combined.baseline.cost, 48 * 1235 / 1e6);
  assert.equal(close.optimized.full, 40 * 224 / 1e6);
  assert.ok(combined.stretch && receipts.stretch && close.stretch);
  assert.equal(pick(results, 'baseline', 'optimized', 'writing').threshold, false);
  const expected = 1 - (close.optimized.full + 24 * 0.01) / (close.baseline.full + 24 * 0.01);
  assert.ok(Math.abs(savings(close, 'full', 0.01) - expected) < 1e-12);
  assert.deepEqual(JSON.parse(moduleText(results).replace(/^globalThis\.APE_FINISH = /, '').trim().slice(0, -1)), results);
});

test('only a final solo passing manual check with two receipts permits a local finish', () => {
  for (const mutate of [
    row => { delete row.finish; }, row => { row.finish = 1; }, row => { row.host = []; },
    row => { row.user = null; }, row => { row.tools[2][4] = 4; },
    row => { row.tools[2][1] = 2; }, row => { row.tools[1][1] = 3; },
    row => { row.tools.push(['list_files', 3, true]); },
    row => { row.charges.push(row.charges[0]); },
    row => { row.charges = Array(8).fill(row.charges[0]); row.tools[2][1] = 8; },
    row => { row.tools.pop(); row.host.push(['after', 2, 8]); row.user[1][0] = 'host'; },
    row => { row.status = 'exit'; row.user = null; },
    row => { row.working = false; row.tools[2] = ['check', 3, false, 7, null]; row.user[1][1] = 7; },
    row => { row.privateText = 'not allowed'; },
  ]) {
    const data = sample();
    const row = data.blocks[2].rows[0];
    mutate(row);
    assert.throws(() => auditTrial(plan, blocks[2], items[0], row));
    assert.throws(() => verify(study, data));
  }
  const row = sample().blocks[2].rows[0];
  for (const block of blocks.slice(0, 2)) {
    const trial = sample().blocks[blocks.indexOf(block)].rows[0];
    trial.finish = true;
    trial.tools.at(-1)[4] = null;
    trial.charges.pop();
    assert.throws(() => auditTrial(plan, block, items[0], trial));
  }
  for (const countsOnly of [false, undefined, 1]) {
    assert.throws(() => auditTrial(plan, blocks[2], { ...items[0], countsOnly }, row));
  }
  const manual = sample().blocks[0].rows[0];
  manual.charges.pop();
  manual.tools.at(-1)[4] = null;
  manual.finish = true;
  const result = auditTrial(plan, blocks[2], items[0], manual);
  assert.equal(result.valid, true);
  assert.equal(result.observed, false);
});

test('an early finish with a hidden regression costs money and receives no pass or target', () => {
  const data = sample(), row = data.blocks[2].rows[0];
  row.working = false;
  delete row.review;
  const results = verify(study, data);
  for (const from of ['baseline', 'receipts']) {
    const r = pick(results, from);
    assert.equal(r.optimized.finishes, 8);
    assert.equal(r.optimized.passes, 11);
    assert.equal(r.optimized.calls, 40);
    assert.equal(r.lostFixes, 1);
    assert.equal(r.lost, 1);
    assert.equal(r.threshold, false);
    assert.equal(pick(results, from, 'optimized', 'all').threshold, false);
  }
  assert.ok(pick(results, 'baseline', 'receipts').threshold);
});

test('both rounds require exposure specific to the selected pair', () => {
  const data = sample();
  for (const row of data.blocks[3].rows) row.finish = false;
  const results = verify(study, data);
  for (const from of ['baseline', 'receipts']) {
    assert.equal(pick(results, from).threshold, false);
    assert.equal(pick(results, from, 'optimized', 'code', 1).threshold, true);
    assert.equal(pick(results, from, 'optimized', 'code', 2).threshold, false);
  }
  assert.ok(pick(results, 'baseline', 'receipts').threshold);
  for (const row of data.blocks[4].rows.filter(r => r.working)) {
    row.tools[0] = ['check', 1, false, 7, 2];
    row.host = [];
    row.user[0][0] = 'manual';
  }
  assert.equal(pick(verify(study, data), 'baseline', 'receipts').threshold, false);
});

test('one missing charge blocks all target claims for that client, retaining prior costs', () => {
  const data = sample(), block = data.blocks[1];
  block.rows[0] = { id: items[0].id, status: 'unmetered', problem: 'no-final',
    charges: [[22, 50, 0, 3]], host: [], finish: false };
  const results = verify(study, data);
  assert.ok(results.filter(t => t.agent === 'codex').every(t => !t.threshold && !t.stretch));
  assert.ok(pick(results, 'baseline', 'optimized', 'code', 0, 'claude').stretch);
  const receipt = pick(results, 'receipts');
  assert.equal(receipt.baseline.calls, 45);
  assert.equal(receipt.baseline.unknown, 1);
  assert.equal(receipt.baseline.cost, null);
  assert.equal(savings(receipt, 'full'), null);
  block.rows[0].finish = true;
  assert.throws(() => verify(study, data));
});

test('require all paired attempts and reviews, and handle undefined comparison prices', () => {
  for (const change of [
    data => data.blocks.pop(), data => data.blocks[4].rows.reverse(),
    data => { data.grades[0].votes = ['1', '1']; }, data => { data.grades[2].task = 'other'; },
  ]) {
    const data = sample();
    change(data);
    assert.throws(() => verify(study, data));
  }
  const r = pick(verify(study, sample()));
  assert.equal(savings(r, 'cost', -1), null);
  assert.equal(savings(r, 'input'), null);
  r.optimized.passes = 0;
  assert.equal(savings(r, 'full'), null);
  r.optimized.passes = 12;
  r.optimized.cost = 0;
  assert.equal(savings(r, 'cost'), 1);
  r.baseline.cost = 0;
  assert.equal(savings(r, 'cost'), null);
});
