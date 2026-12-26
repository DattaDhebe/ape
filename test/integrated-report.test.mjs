import assert from 'node:assert/strict';
import test from 'node:test';
import { inspection, moduleText, savings, verify } from '../eval/agent/integrated/report.mjs';

// Synthetic evidence only. Keep scoring tests independent of the trial's
// requests, private ledgers and eventual outcomes.
const workloads = ['code', 'extraction', 'classification', 'writing'];
const rates = { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 4 };
const plan = { workloads, rates, limit: 8, context: 24576, output: 2048 };
const charge = () => [50, 100, 0, 10];

function sample({ direct = 1, host = true } = {}) {
  const routed = new Map(), grades = [];
  const items = workloads.flatMap(workload => Array.from({ length: workload === 'extraction' ? 8 : 4 }, (_, i) => {
    const id = workload + i;
    if (workload === 'code') return { id, workload, file: 'sum.js', report: 'focus' };
    if (workload === 'writing') return { id, workload, lo: 10, hi: 20 };
    if (workload !== 'extraction' || i >= direct) return { id, workload };
    const source = 'catalog.json', expected = { amount: i };
    routed.set(id, { path: source, text: JSON.stringify(expected) });
    return { id, workload, source, expected, request: 'From catalog.json, return amount as JSON',
      files: { [source]: JSON.stringify({ ...expected, color: 'blue' }) } };
  }));
  for (const t of items.filter(t => t.file || t.lo)) {
    grades.push({ id: 'R' + (grades.length + 1), task: t.id, votes: Array(3).fill(t.file ? '1' : '1111') });
  }
  function trial(item, arm) {
    const { id } = item;
    const optimized = arm === 'optimized';
    if (optimized && routed.has(id)) return { id, status: 'local', charges: [] };
    const row = { id, status: 'complete', charges: [charge()], host: [], tools: [], user: null, source: !!item.source };
    const grade = grades.find(t => t.task === id);
    if (grade) row.review = grade.id;
    if (item.file) {
      row.working = true;
      if (optimized && host) {
        row.tools.push(['write_file', 1, true]);
        row.host = [['before', 0, 7], ['after', 1, 8]];
        row.user = [['host', 7], ['host', 8]];
        row.charges.push(charge());
      } else {
        row.tools.push(['check', 1, false, 7, 2], ['write_file', 2, true], ['check', 3, true, 8, 4]);
        row.user = [['manual', 7], ['manual', 8]];
        row.charges = Array.from({ length: 4 }, optimized ? () => [25, 50, 0, 5] : charge);
      }
    } else {
      if (!optimized) row.charges.push(charge());
      if (item.source) row.tools.push(['read_file', 1, true]);
      if (item.lo) row.words = item.lo;
      else row.exact = true;
    }
    return row;
  }
  const study = { plan, planSha256: 'example', items, blocks: [] };
  const data = { plan: study.planSha256, grades, blocks: [] };
  for (const agent of ['codex', 'claude']) for (const repeat of [1, 2]) for (const arm of ['baseline', 'optimized']) {
    const schedule = repeat === 1 ? items : [...items].reverse();
    study.blocks.push({ agent, repeat, arm, schedule });
    data.blocks.push({ agent, repeat, arm, rows: schedule.map(t => trial(t, arm)) });
  }
  const block = (arm = 'optimized', repeat = 1) =>
    data.blocks.find(b => b.agent === 'codex' && b.arm === arm && b.repeat === repeat);
  const results = () => verify(study, data, routed);
  return { study, data, routed, block, results };
}

const find = (results, group = 'all', repeat = 0, agent = 'codex') =>
  results.find(r => r.agent === agent && r.group === group && r.repeat === repeat);

test('both repeats count local answers, manual checks, host checks and metered calls separately', () => {
  const results = sample().results();
  assert.equal(results.length, 30);
  assert.ok(results.every(r => r.threshold && r.stretch));
  for (const agent of ['codex', 'claude']) {
    const { baseline: a, optimized: b } = find(results, 'all', 0, agent);
    assert.deepEqual([a.attempts, b.attempts, a.passes, b.passes], [40, 40, 40, 40]);
    assert.deepEqual([a.local, b.local, a.calls, b.calls], [0, 2, 96, 46]);
    assert.deepEqual([a.manual, b.manual, a.automatic, b.automatic], [16, 0, 0, 16]);
    assert.deepEqual([a.observed, b.observed, a.working, b.working], [8, 0, 8, 8]);
    for (const arm of [a, b]) {
      assert.equal(arm.cost, 100 * arm.calls / 1e6);
      assert.equal(arm.full, 190 * arm.calls / 1e6);
    }
  }
  assert.equal(savings(find(results, 'code'), 'cost'), 0.5);
  assert.equal(savings(find(sample({ direct: 8 }).results(), 'extraction'), 'cost'), 1);
  const [, published] = /^export const results = (\[[\s\S]*\]);\n$/.exec(moduleText(results));
  assert.deepEqual(JSON.parse(published), results);
});

test('local releases require exact optimized eligibility, correct typed values and no charges or extra data', () => {
  const { study, routed, block } = sample();
  const item = study.items.find(t => routed.has(t.id));
  const local = block().rows.find(r => r.status === 'local');
  const inspect = (task, row = local) => inspection(routed)(plan, block(), task, row);
  assert.throws(() => inspection(routed)(plan, block('baseline'), item, local));
  assert.throws(() => inspection(new Map())(plan, block(), item, local));
  assert.throws(() => inspect(item, block('baseline').rows.find(r => r.id === item.id)));
  assert.throws(() => inspect(item, { ...local, charges: [charge()] }));
  assert.throws(() => inspect(item, { ...local, text: 'private' }));
  assert.throws(() => inspect({ ...item, workload: 'writing' }));
  assert.throws(() => inspect({ ...item, source: 'other.json' }));
  assert.throws(() => inspect({ ...item, expected: { amount: '0' } }));
  assert.throws(() => inspect({ ...item, files: { 'catalog.json': '{"amount":1}' } }));
  routed.set(item.id, { path: item.source, text: '{"keys":0}' });
  assert.throws(() => inspect({ ...item, request: 'From catalog.json, return keys as JSON',
    files: { 'catalog.json': '{"keys":0}' }, expected: { keys: 0 } }));
});

test('the actual arm determines whether host runs are allowed, required or redundant', () => {
  for (const corrupt of [
    (b, o) => { b.rows[0] = o.rows[0]; },
    (b, o) => { o.rows[0].host.pop(); },
    (b, o) => { o.rows[0].host[0][1]++; },
    (b, o) => { o.rows[0].user[1][0] = 'manual'; },
    (b, o) => { o.rows[0].tools = b.rows[0].tools; o.rows[0].charges = b.rows[0].charges; },
    (b, o) => { o.rows[0].review = 'R2'; },
    (b, o) => { o.rows.pop(); },
  ]) {
    const { block, results } = sample();
    corrupt(block('baseline'), block());
    assert.throws(results);
  }
});

test('a paired working loss vetoes savings even if neither version qualified for delivery', () => {
  const { data, block, results } = sample();
  data.grades[0].votes = ['0', '1', '0'];
  const repair = block().rows[0];
  repair.working = false;
  delete repair.review;
  const row = find(results());
  assert.deepEqual([row.lost, row.lostFixes, row.threshold], [0, 1, false]);
  assert.ok(savings(row, 'cost') > 0.5);
});

test('a new pass cannot compensate for a lost delivery on a different task', () => {
  const { block, results } = sample();
  block().rows.find(r => r.id === 'writing0').words = 9;
  block('baseline').rows.find(r => r.id === 'classification0').exact = false;
  const row = find(results());
  assert.equal(row.baseline.passes, row.optimized.passes);
  assert.deepEqual([row.lost, row.gained, row.lostFixes, row.threshold], [1, 1, 0, false]);
});

test('writing uses majority per criterion and grades must be complete, relevant and used', () => {
  const { data, results } = sample();
  const writing = data.grades.filter(g => g.task.startsWith('writing'));
  for (const g of writing) g.votes = ['0111', '1011', '1101'];
  assert.equal(find(results(), 'writing').optimized.passes, 8);
  for (const g of writing) g.votes = ['0111', '1111', '0111'];
  const row = find(results(), 'writing');
  assert.equal(row.optimized.passes, 0);
  assert.equal(savings(row, 'cost'), null);
  assert.equal(row.threshold, false);
  data.grades.push({ ...writing[0], id: 'R9' });
  assert.throws(results);
  data.grades.pop();
  writing[0].votes.pop();
  assert.throws(results);
});

test('failed attempts retain all charges in cost per successful delivery, including cache writes', () => {
  const { block, results } = sample();
  const failed = block('baseline').rows.find(t => t.id === 'classification0');
  failed.status = 'exit';
  failed.charges.push([10, 100, 32, 10]);
  const row = find(results(), 'classification', 1);
  assert.equal(row.gained, 1);
  assert.equal(row.baseline.passes, 3);
  assert.equal(row.baseline.cost, 900 / 1e6);
  assert.equal(row.baseline.full, (190 * 8 + 182) / 1e6);
  assert.ok(Math.abs(savings(row, 'cost') - 2 / 3) < 1e-12);
});

test('the mix needs both features, each affected workload needs its own, and controls compare setup alone', () => {
  for (const options of [{ direct: 0 }, { host: false }]) {
    const results = sample(options).results();
    assert.ok(savings(find(results), 'cost') >= 0.5);
    assert.equal(find(results).threshold, false);
    assert.equal(find(results, 'code').threshold, options.host !== false);
    assert.equal(find(results, 'extraction').threshold, options.direct !== 0);
    assert.equal(find(results, 'classification').threshold, true);
    assert.equal(find(results, 'writing').threshold, true);
  }
});

test('a pooled gain cannot rescue a repeat that misses only the full input price', () => {
  const { block, results } = sample();
  for (const row of block('optimized', 2).rows.filter(r => r.id.startsWith('classification'))) {
    row.charges = [[50, 250, 0, 10]];
  }
  const rows = results();
  const pooled = find(rows, 'classification'), second = find(rows, 'classification', 2);
  assert.ok(savings(pooled, 'full') > 0.3 && savings(second, 'cost') > 0.3);
  assert.ok(savings(second, 'full') < 0.3);
  assert.ok(!pooled.threshold && !second.threshold && find(rows, 'classification', 1).stretch);
});

test('unknown usage retains known calls and disqualifies the entire affected client only', () => {
  const { block, results } = sample();
  const row = block().rows[0];
  block().rows[0] = { id: row.id, status: 'unmetered', problem: 'no-final',
    charges: row.charges, host: row.host.slice(0, 1) };
  const rows = results();
  const mixed = find(rows);
  assert.deepEqual([mixed.optimized.unknown, mixed.optimized.calls, mixed.optimized.automatic], [1, 46, 15]);
  assert.equal(savings(mixed, 'cost'), null);
  assert.equal(savings(mixed, 'full'), null);
  for (const r of rows) assert.equal(r.threshold, r.agent === 'claude');
});
