import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/aftersave/run.mjs';
import { auditTrial, verify, savings } from '../eval/agent/aftersave/report.mjs';
import { trialData } from '../eval/agent/boundary/evidence.mjs';

// Only the frozen inventory and schedule come from the study. All receipts,
// votes and charges are synthetic, including the examples with missing usage.
const study = await protocol();
const { plan, items } = study;
const brief = items.find(t => t.countsOnly && t.report === 'focus');
const explain = items.find(t => t.countsOnly === false);
const write = turn => ['write_file', turn, true];
const calls = n => Array.from({ length: n }, () => [100, 20, 40, 10]);
const audit = (item, row, arm = 'optimized') => auditTrial(plan, { arm }, item, row);

function trial(item, arm = 'optimized') {
  const finish = arm === 'optimized' && !!item.countsOnly;
  const total = item.report === 'focus' ? 8 : 57;
  const row = { id: item.id, status: 'complete', host: [], finish, source: false };
  if (finish) return { ...row, charges: calls(1), working: true, tools: [write(1)],
    host: [['suite', 0, total], ['regression', 0, 4]] };
  if (item.file) return { ...row, charges: calls(3), working: true,
    tools: [write(1), ['check', 2, true, total, 3]] };
  return { ...row, user: null, source: !!item.source, charges: calls(item.source ? 2 : 1),
    tools: item.source ? [['read_file', 1, true]] : [],
    ...(item.rubric ? { words: item.lo } : { exact: true }) };
}

function fixture() {
  const grades = [];
  const blocks = study.blocks.map(({ agent, arm, repeat, schedule }) => {
    const rows = schedule.map(({ id }) => {
      const item = items.find(t => t.id === id);
      const row = trial(item, arm);
      if (item.file || item.rubric) {
        const yes = '1'.repeat(item.rubric ? 4 : item.countsOnly ? 2 : 3);
        row.review = 'R' + (grades.length + 1);
        grades.push({ id: row.review, task: id, votes: [yes, yes, yes] });
      }
      return row;
    });
    return { agent, arm, repeat, rows };
  });
  return { plan: study.planSha256, blocks, grades };
}

const block = (data, arm = 'optimized', repeat = 1) =>
  data.blocks.find(b => b.agent === 'codex' && b.arm === arm && b.repeat === repeat);
const find = (results, group, repeat = 0, agent = 'codex') =>
  results.find(r => r.agent === agent && r.group === group && r.repeat === repeat);
const grade = (data, row) => data.grades.find(g => g.id === row.review);

// Keep the anonymous panel contiguous when a trial no longer qualifies for review.
function unreview(data, row) {
  const index = data.grades.indexOf(grade(data, row));
  assert.ok(index >= 0);
  delete row.review;
  const last = data.grades.pop();
  if (index === data.grades.length) return;
  const replacement = data.blocks.flatMap(b => b.rows).find(r => r.review === last.id);
  replacement.review = last.id = data.grades[index].id;
  data.grades[index] = last;
}

test('only an authorized single save with both trusted stages can finish locally', () => {
  const row = trial(brief);
  assert.deepEqual(audit(brief, row), { valid: true, review: true, observed: false, total: 8, checks: [] });
  assert.throws(() => audit(brief, row, 'baseline'));
  assert.throws(() => audit({ ...brief, countsOnly: false }, row));
  for (const changes of [
    { finish: false }, { status: 'exit' }, { host: [] }, { host: [['suite', 0, 8]] },
    { host: [['regression', 0, 4], ['suite', 0, 8]] },
    { host: [['suite', 0, 7], ['regression', 0, 4]] },
    { host: [['suite', 0, 8], ['regression', 0, 3]] },
    { host: [['suite', 0, 8], ['regression', 1, 4]] },
    { tools: [['write_file', 1, false]] }, { tools: [write(1), ['read_file', 1, true]] },
    { tools: [write(1), write(2)], charges: calls(2) }, { charges: calls(2) },
    { tools: [write(plan.limit)], charges: calls(plan.limit) },
  ]) assert.throws(() => audit(brief, { ...row, ...changes }));
  const exited = audit(brief, { ...row, status: 'exit', finish: false });
  assert.equal(exited.valid, false);
  assert.equal(exited.review, false);
});

test('failed revisions can continue, but verification must match the last saved file', () => {
  const row = { ...trial(brief), charges: calls(3), tools: [write(1), write(2), write(3)],
    host: [['suite', 0, 7], ['suite', 1, 8], ['regression', 1, 3], ['suite', 2, 8], ['regression', 2, 4]] };
  assert.equal(audit(brief, row).valid, true);
  assert.throws(() => audit(brief, { ...row, host: [row.host[0], ...row.host] }));
  const unfinished = { ...row, finish: false, host: row.host.slice(0, 3) };
  assert.equal(audit(brief, unfinished).valid, false);
  assert.throws(() => audit(brief, { ...unfinished, tools: row.tools.slice(0, 2) }));
  const manual = { ...unfinished, charges: calls(5), tools: [...row.tools, ['check', 4, true, 8, 5]] };
  assert.equal(audit(brief, manual).observed, true);
});

test('manual checks retain position and receipt, and exits and cap failures never pass', () => {
  const row = { ...trial(brief, 'baseline'), charges: calls(6), tools: [
    ['check', 1, false, 7, 2], write(2), ['check', 3, true, 8, 4], write(4), ['check', 5, true, 8, 6],
  ] };
  const facts = audit(brief, row);
  assert.deepEqual(facts.checks.map(c => c.stage), ['before', 'between', 'after']);
  assert.ok(facts.valid && facts.observed);
  assert.equal(audit(brief, { ...row, tools: row.tools.slice(0, -1) }).valid, false);
  const last = receipt => ({ ...row, tools: [...row.tools.slice(0, -1), ['check', 5, true, 8, receipt]] });
  assert.equal(audit(brief, last(null)).observed, false);
  assert.throws(() => audit(brief, last(5)));
  for (const status of ['exit', 'limit']) {
    assert.equal(audit(brief, { ...row, status, charges: calls(plan.limit) }).valid, false);
  }
  assert.throws(() => audit(brief, { ...row, status: 'limit' }));
  for (const charges of [[], calls(plan.limit + 1), [[1, 0, 0, plan.output + 1]], [[plan.context - 1, 0, 0, 1]]]) {
    assert.throws(() => audit(brief, { ...trial(brief), charges }));
  }
});

test('read-only answers require exact types, labels, metered source access and inclusive word bounds', async () => {
  for (const [workload, expected, good, bad] of [
    ['extraction', { id: '01', ok: true }, '{"ok":true,"id":"01"}', '{"ok":true,"id":1}'],
    ['classification', 'yes', 'yes', 'Yes'],
  ]) {
    const item = { ...items.find(t => t.workload === workload && t.inline), expected };
    for (const answer of [good, bad]) {
      const row = await trialData(item, { answer, reply: answer, host: [], tools: [], status: 'complete',
        consulted: false, calls: [{ input: 100, cacheRead: 0, cacheWrite: 0, output: 1, extraCost: 0 }] });
      assert.equal(audit(item, { ...row, finish: false }).valid, answer === good);
    }
  }
  for (const item of items.filter(t => t.source)) {
    const row = trial(item);
    assert.equal(audit(item, row).valid, true);
    assert.equal(audit(item, { ...row, source: false }).valid, false);
    assert.throws(() => audit(item, { ...row, tools: [['read_file', 2, true]] }));
    assert.throws(() => audit(item, { ...row, host: [['suite', 0, 55]] }));
    if (item.rubric) for (const words of [item.lo - 1, item.lo, item.hi, item.hi + 1]) {
      assert.equal(audit(item, { ...row, words }).valid, words === item.lo || words === item.hi);
    }
  }
});

test('three independent votes must cover every criterion for the matching task', () => {
  const data = fixture();
  const writing = block(data).rows.find(r => r.words);
  const panel = grade(data, writing);
  panel.votes = ['0111', '1011', '1101'];
  assert.equal(find(verify(study, data), 'writing', 1).optimized.passes, 2);
  panel.votes[2] = '0111';
  const explanation = block(data).rows.find(r => r.id === explain.id);
  grade(data, explanation).votes = ['110', '111', '110'];
  const results = verify(study, data);
  assert.equal(find(results, 'writing', 1).lost, 1);
  assert.equal(find(results, 'explanation', 1).lost, 1);
  for (const votes of [['1111', '1111'], ['1111', '1111', '111'], ['1111', '1111', '111x']]) {
    panel.votes = votes;
    assert.throws(() => verify(study, data));
  }
  panel.votes = ['1111', '1111', '1111'];
  writing.review = explanation.review;
  assert.throws(() => verify(study, data));
});

test('prices count every charge and distinguish local runs, manual checks and observed results', () => {
  const results = verify(study, fixture());
  for (const agent of ['codex', 'claude']) {
    const row = find(results, 'code', 1, agent);
    const { baseline: a, optimized: b } = row;
    assert.deepEqual([a.calls, a.manual, a.observed, a.automatic], [24, 8, 8, 0]);
    assert.deepEqual([b.calls, b.manual, b.observed, b.automatic, b.finishes], [12, 2, 2, 12, 6]);
    assert.deepEqual([b.input, b.cacheRead, b.cacheWrite, b.output, b.tokens], [1200, 240, 480, 120, 2040]);
    assert.deepEqual([b.cost, b.full], [0.002304, 0.0024]);
    assert.equal(savings(row, 'cost'), 0.5);
    assert.ok(savings(row, 'full', 0.001) < 0);
    assert.ok(row.threshold && row.stretch);
    assert.equal(find(results, 'all', 0, agent).optimized.attempts, 28);
  }
});

test('both prices and both rounds must qualify even when pooled savings clear 30%', () => {
  for (const [charge, qualifies] of [[[260, 120, 0, 10], true], [[300, 0, 0, 30], false], [[10, 490, 0, 10], false]]) {
    const data = fixture();
    for (const row of block(data).rows.filter(r => r.finish)) row.charges = [charge];
    const results = verify(study, data);
    const pooled = find(results, 'brief');
    assert.ok(['cost', 'full'].every(key => savings(pooled, key) > 0.3));
    assert.equal(find(results, 'brief', 1).threshold, qualifies);
    assert.equal(find(results, 'brief', 2).threshold, true);
    assert.equal(pooled.threshold, qualifies);
    assert.equal(pooled.stretch, false);
  }
});

test('losing a working file vetoes savings even when neither reply passed', () => {
  const data = fixture();
  for (const arm of ['baseline', 'optimized']) {
    const row = block(data, arm).rows.find(r => r.id === explain.id);
    unreview(data, row);
    row.status = 'exit';
    row.working = arm === 'baseline';
  }
  const result = find(verify(study, data), 'code');
  assert.deepEqual([result.lost, result.gained, result.lostFixes, result.optimized.exits], [0, 0, 1, 1]);
  assert.equal(savings(result, 'cost'), 0.5);
  assert.equal(result.threshold, false);
});

test('one new passing reply cannot offset another lost reply at equal overall accuracy', () => {
  const data = fixture();
  const [first, second] = block(data).rows.filter(r => r.finish);
  grade(data, first).votes = ['01', '01', '11'];
  const baseline = block(data, 'baseline').rows.find(r => r.id === second.id);
  grade(data, baseline).votes = ['10', '11', '10'];
  const row = find(verify(study, data), 'brief', 1);
  assert.deepEqual([row.baseline.passes, row.optimized.passes, row.lost, row.gained], [5, 5, 1, 1]);
  assert.equal(row.lostFixes, 0);
  assert.ok(savings(row, 'full') > 0.5);
  assert.equal(row.threshold, false);
});

test('a capped failure keeps every charge in cost per success', () => {
  const data = fixture();
  const row = block(data).rows.find(r => r.id === explain.id);
  unreview(data, row);
  row.status = 'limit';
  row.charges = calls(plan.limit);
  const result = find(verify(study, data), 'code', 1);
  const b = result.optimized;
  assert.deepEqual([b.limits, b.calls, b.working, b.passes], [1, 17, 8, 7]);
  assert.equal(b.cost, 0.003264);
  assert.ok(Math.abs(savings(result, 'cost') - (1 - (17 / 7) / (24 / 8))) < 1e-12);
});

test('no credit for a missing round of local delivery or zero successes', () => {
  const data = fixture();
  for (const row of block(data).rows.filter(r => r.finish)) {
    Object.assign(row, trial(items.find(t => t.id === row.id), 'baseline'));
    row.charges = row.charges.map(() => [5, 0, 0, 1]);
  }
  const results = verify(study, data);
  const pooled = find(results, 'brief');
  assert.ok(savings(pooled, 'cost') > 0.5);
  assert.equal(find(results, 'brief', 1).optimized.finishes, 0);
  assert.equal(pooled.threshold, false);
  const failed = fixture();
  for (const row of block(failed, 'baseline').rows.filter(r => items.find(t => t.id === r.id).countsOnly)) {
    grade(failed, row).votes = ['10', '10', '11'];
  }
  const zero = find(verify(study, failed), 'brief', 1);
  assert.deepEqual([zero.baseline.passes, zero.lost, zero.gained], [0, 0, 6]);
  assert.equal(savings(zero, 'cost'), null);
  assert.equal(zero.threshold, false);
});

test('a locally confirmed file failing independent grading blocks that client across rounds', () => {
  const data = fixture();
  const row = block(data).rows.find(r => r.finish);
  unreview(data, row);
  row.working = false;
  const results = verify(study, data);
  assert.equal(find(results, 'code', 1).optimized.badFinishes, 1);
  assert.ok(results.filter(r => r.agent === 'codex').every(r => r.unsafe && !r.threshold && !r.stretch));
  assert.equal(find(results, 'code', 0, 'claude').stretch, true);
});

test('unmetered calls preserve prior tokens and failed runs but prevent client-wide credit', () => {
  const data = fixture();
  const rows = block(data).rows;
  const i = rows.findIndex(r => r.id === brief.id);
  unreview(data, rows[i]);
  const missing = rows[i] = { id: brief.id, status: 'unmetered', problem: 'no-final', finish: false,
    charges: calls(1), host: [['suite', 0, 7]] };
  const results = verify(study, data);
  const row = find(results, 'brief', 1);
  const b = row.optimized;
  assert.deepEqual([b.unknown, b.automatic, b.tokens, b.calls, b.passes], [1, 11, 1020, 6, 5]);
  assert.deepEqual([b.cost, b.full, savings(row, 'cost')], [null, null, null]);
  assert.ok(results.filter(r => r.agent === 'codex').every(r => r.interrupted && !r.threshold && !r.stretch));
  assert.equal(find(results, 'brief', 0, 'claude').stretch, true);
  assert.throws(() => audit(brief, { ...missing, charges: [] }));
  assert.throws(() => audit(brief, { ...missing, host: [...missing.host, ['suite', 1, 7]] }));
});
