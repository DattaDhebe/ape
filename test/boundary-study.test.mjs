import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/boundary/run.mjs';
import { published } from '../eval/agent/boundary/evidence.mjs';
import { auditTrial, savings, verify } from '../eval/agent/boundary/report.mjs';

const study = await protocol();
test('replay public trials, votes and demo totals without private logs or live model calls', async () => {
  const { data, results } = await published();
  assert.equal(data.blocks.flatMap(b => b.rows).length, 144);
  assert.equal(data.grades.length, 21);
  assert.equal(results.length, 30);
  const summary = (agent, group) => results.find(r => r.agent === agent && r.group === group && !r.repeat);
  const codex = summary('codex', 'all'), claude = summary('claude', 'all');
  assert.deepEqual([codex.baseline.passes, codex.optimized.passes, codex.lost, codex.lostFixes], [5, 6, 1, 2]);
  assert.deepEqual([claude.baseline.passes, claude.optimized.passes, claude.lost, claude.lostFixes], [2, 8, 0, 0]);
  for (const k of ['input', 'cacheRead', 'cacheWrite', 'output', 'calls', 'full', 'cost']) {
    assert.equal(claude.baseline[k], claude.optimized[k]);
  }
  assert.equal(savings(claude, 'cost'), 0.75);
  assert.equal(savings(summary('claude', 'code'), 'cost'), null);
  assert.deepEqual(results.filter(r => !r.repeat && r.threshold).map(r => [r.agent, r.group, r.stretch]),
    [['claude', 'all', true]]);
  assert.equal([codex, claude].reduce((n, r) => n + r.baseline.calls + r.optimized.calls, 0), 435);
  for (const r of [codex, claude]) {
    assert.equal(r.optimized.automatic, 14);
    assert.equal(r.optimized.observed, 0);
  }
});

const generated = () => [50, 100, 0, 10];
function sample() {
  const { planSha256: plan, items, blocks } = study;
  const reviews = items.filter(t => ['code', 'writing'].includes(t.workload));
  const grades = reviews.map((t, i) => ({ id: 'R' + (i + 1), task: t.id, votes: Array(3).fill(t.file ? '1' : '1111') }));
  function trial(id, arm) {
    const item = items.find(i => i.id === id);
    const auto = arm === 'optimized', n = item.report === 'focus' ? 8 : 57;
    const row = { id, status: 'complete', charges: [generated()], host: [], tools: [], user: null, source: !!item.source };
    const review = grades.find(g => g.task === id);
    if (review) row.review = review.id;
    if (item.file) {
      row.working = true;
      row.charges = Array.from({ length: auto ? 2 : 4 }, generated);
      if (auto) {
        row.tools.push(['write_file', 1, true]);
        row.host = [['before', 0, n - 1], ['after', 1, n]];
        row.user = [['host', n - 1], ['host', n]];
      } else {
        row.tools.push(['check', 1, false, n - 1, 2], ['write_file', 2, true], ['check', 3, true, n, 4]);
        row.user = [['manual', n - 1], ['manual', n]];
      }
    } else {
      if (item.source) {
        row.tools.push(['read_file', 1, true]);
        row.charges.push(generated());
      }
      if (item.workload === 'writing') row.words = item.lo;
      else row.exact = true;
    }
    return row;
  }
  return { plan, grades, blocks: blocks.map(({ agent, repeat, arm, schedule }) => ({
    agent, repeat, arm, rows: schedule.map(({ id }) => trial(id, arm)),
  })) };
}
const pooled = (data, group = 'code') => verify(study, data).find(r =>
  r.agent === 'codex' && !r.repeat && r.group === group);

test('manual checks delivered to an agent stay distinct from actual host receipts at the terminal', () => {
  const data = sample();
  const row = pooled(data);
  assert.equal(row.baseline.passes, 12);
  assert.equal(row.baseline.observed, 12);
  assert.equal(row.optimized.passes, 12);
  assert.equal(row.optimized.observed, 0);
  assert.equal(row.baseline.manual, 24);
  assert.equal(row.optimized.automatic, 24);
  assert.equal(row.baseline.cost, (50 + 10 + 40) * 48 / 1e6);
  assert.equal(savings(row, 'cost'), 0.5);
  assert.ok(row.threshold && row.stretch);
  assert.ok(savings(row, 'cost', 0.01) < 0.02);
  assert.equal(pooled(data, 'writing').threshold, false);
  data.blocks[0].rows[0].tools[0][4] = null;
  assert.equal(pooled(data).baseline.observed, 11);
  assert.equal(pooled(data).baseline.passes, 12);
});

test('manual-only end evidence cannot fill missing pre-edit evidence and another save invalidates an earlier test', () => {
  const data = sample();
  const block = data.blocks[0], row = block.rows[0];
  row.tools.shift();
  row.user[0] = null;
  delete row.review;
  assert.equal(pooled(data).baseline.passes, 11);
  row.tools.push(['write_file', 4, true]);
  assert.throws(() => verify(study, data));
  row.user = null;
  assert.equal(pooled(data).baseline.passes, 11);
  row.tools.unshift(['check', 1, false, 7, 2]);
  row.user = [['manual', 7], null];
  block.arm = 'optimized';
  assert.throws(() => auditTrial(study.plan, block, study.items[0], row));
  row.host = [['after', 4, 8]];
  row.user[1] = ['host', 8];
  const facts = auditTrial(study.plan, block, study.items[0], row);
  assert.ok(facts.valid && !facts.observed);
});

test('both manual runs suppress automation, including a failing final test', () => {
  const data = sample();
  const row = data.blocks[0].rows[0];
  row.working = false;
  row.tools[2] = ['check', 3, false, 7, 4];
  row.user[1][1] = 7;
  const inspect = () => auditTrial(study.plan, data.blocks[1], study.items[0], row);
  assert.equal(inspect().valid, false);
  row.host.push(['after', 3, 8]);
  assert.throws(inspect);
});

test('working files, accurate replies, read receipts and word bounds are separate requirements', () => {
  const data = sample();
  data.grades[0].votes = ['1', '0', '0'];
  assert.equal(pooled(data).baseline.passes, 10);
  const rows = data.blocks[1].rows;
  const broken = rows[0];
  broken.working = false;
  delete broken.review;
  assert.equal(pooled(data).lostFixes, 1);
  assert.equal(pooled(data).threshold, false);
  rows.find(r => r.id === 'suite-extraction-03').source = false;
  rows.find(r => r.id === 'suite-writing-02').words = 200;
  assert.equal(pooled(data, 'extraction').optimized.passes, 7);
  assert.equal(pooled(data, 'writing').optimized.passes, 7);
});

test('reject unsupported status, extra text, duplicate timing, unfair grading and impossible metering', () => {
  for (const corrupt of [
    r => { r.reply = 'private text'; }, r => { r.status = 'limit'; },
    r => { r.host[0][1]++; }, r => { r.host.reverse(); }, r => { r.host.pop(); },
    r => { r.user[1][0] = 'manual'; }, r => { r.charges = []; }, r => { r.charges[0][0] = -2; },
    r => { r.tools[0][1] = 0; }, r => { r.review = 'R2'; },
  ]) {
    const data = sample();
    corrupt(data.blocks[1].rows[0]);
    assert.throws(() => verify(study, data));
  }
});

test('a pooled price reduction cannot rescue a missed repeat', () => {
  const data = sample();
  const second = data.blocks.find(b => b.agent === 'codex' && b.arm === 'optimized' && b.repeat === 2);
  for (const r of second.rows) if (r.working) r.charges.push(generated());
  const row = pooled(data);
  assert.ok(savings(row, 'cost') > 0.30);
  assert.equal(row.threshold, false);
});

test('a source must be read before the final call and capped runs must reach the limit', () => {
  const data = sample();
  const r = data.blocks[0].rows.find(t => t.source);
  r.tools[0][1] = r.charges.length;
  assert.throws(() => verify(study, data));
  r.tools[0][1] = 1;
  r.status = 'limit';
  assert.throws(() => verify(study, data));
});

test('unpriced failures keep earlier charges and block adoption for that client', () => {
  const data = sample();
  const row = data.blocks[1].rows[0];
  data.blocks[1].rows[0] = { id: row.id, charges: row.charges, host: row.host.slice(0, 1),
    status: 'unmetered', problem: 'no-final' };
  const result = pooled(data);
  assert.equal(result.optimized.calls, 24);
  assert.equal(result.optimized.automatic, 23);
  assert.equal(result.optimized.passes, 11);
  assert.equal(result.optimized.unknown, 1);
  assert.equal(savings(result, 'cost'), null);
  assert.equal(result.threshold, false);
  const none = sample();
  for (const g of none.grades.filter(t => t.task.includes('code'))) g.votes = ['0', '0', '1'];
  assert.equal(savings(pooled(none), 'cost'), null);
});
