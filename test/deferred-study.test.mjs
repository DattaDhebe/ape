import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol } from '../eval/agent/deferred/run.mjs';
import { published, savings, verify } from '../eval/agent/deferred/evidence.mjs';

const study = await protocol();

test('public replay matches the demo, with the incomplete attempt and all recorded charges included', async () => {
  const { data, results } = await published();
  assert.equal(data.rows.flatMap(r => r.charges).length, 169);
  assert.equal(data.writing.length, 14);
  assert.equal(data.rows.filter(r => r.status === 'interrupted').length, 1);
  assert.equal(data.rows.filter(r => r.status === 'limit').length, 2);
  const pooled = results.filter(r => r.group === 'all' && !r.repeat);
  assert.deepEqual(pooled.map(r => [r.baseline.passes, r.optimized.passes, r.lost, r.gained,
    r.optimized.lookups, r.optimized.eligible]), [[6, 4, 4, 2, 5, 8], [9, 6, 5, 2, 8, 8]]);
  assert.equal(pooled[0].baseline.cost, 0.0696453);
  assert.equal(pooled[0].optimized.cost, 0.065163);
  assert.equal(savings(pooled[1], 'cost'), null);
  assert.equal(savings(pooled[1], 'full'), null);
  assert.ok(pooled.every(r => !r.threshold));
});

function fixture() {
  const writing = ['ordinary', 'dependent'].map((group, i) => ({
    id: 'W' + (i + 1), task: group + '-writing', words: 60, votes: ['011111', '111111', '111111'],
  }));
  const rows = [];
  for (const { agent, arm, repeat, schedule } of study.blocks) {
    for (const { id } of schedule) {
      const item = study.items.find(t => t.id === id);
      const optimized = arm === 'optimized';
      const charges = Array.from({ length: 3 }, () => optimized ? [50, 20, 10, 5] : [100, 40, 20, 10]);
      const lookup = Boolean(optimized && item.section);
      const row = { agent, arm, repeat, id, status: 'complete', charges, lookup, reads: +lookup, searches: 0 };
      if (item.workload === 'code') Object.assign(row, { saved: 1, working: true, verified: [2, 3] });
      else if (item.workload === 'writing') row.notice = writing.find(w => w.task === id).id;
      else row.exact = true;
      rows.push(row);
    }
  }
  return { plan: study.planSha256, writing, rows };
}
const combined = (data, group = 'all') => verify(study, data)
  .find(r => r.agent === 'codex' && r.group === group && r.repeat === 0);

test('paired study reconciles all calls at both prices, including cache writes', () => {
  const row = combined(fixture());
  assert.equal(row.baseline.attempts, 16);
  assert.equal(row.optimized.lookups, 8);
  assert.equal(row.baseline.cost, 48 * 169 / 1e6);
  assert.equal(row.baseline.full, 48 * 200 / 1e6);
  assert.equal(savings(row, 'cost'), 0.5);
  assert.ok(row.threshold && row.stretch);
});

test('lost first passes and working repairs disqualify even improved estimated cost per success', () => {
  const data = fixture();
  const repairs = data.rows.filter(r => r.agent === 'codex' && r.id.endsWith('-code'));
  repairs.find(r => r.arm === 'baseline').verified = null;
  repairs.find(r => r.arm === 'optimized' && r.repeat === 2).working = false;
  const row = combined(data, 'code');
  assert.equal(savings(row, 'full'), 0.5);
  assert.equal(row.lost, 1);
  assert.equal(row.gained, 1);
  assert.equal(row.lostFixes, 1);
  assert.equal(row.threshold, false);
  assert.equal(row.baseline.calls, 12);
  assert.equal(row.optimized.calls, 12);
});

test('missing lookups, exits and invalid votes cannot qualify a setup', () => {
  const data = fixture();
  data.rows.find(r => r.lookup).lookup = false;
  assert.equal(combined(data).threshold, false);
  data.writing[0].votes[2] = '011111';
  data.writing[1].words = 61;
  const writing = combined(data, 'writing');
  assert.equal(writing.optimized.passes, 0);
  assert.equal(savings(writing, 'cost'), null);
  data.rows[0].status = 'exit';
  assert.equal(combined(data, 'ordinary').baseline.passes, 5);
  data.writing[0].votes[0] = '11';
  assert.throws(() => verify(study, data));
});

test('unmetered attempts keep known calls, leave spend unknown and block the affected client', () => {
  const data = fixture();
  const { id, arm, agent, repeat, charges } = data.rows[0];
  data.rows[0] = { id, arm, agent, repeat, charges, status: 'unmetered', problem: 'no-final' };
  const row = combined(data);
  assert.equal(row.baseline.unknown, 1);
  assert.equal(row.baseline.calls, 48);
  assert.equal(row.baseline.passes, 15);
  assert.equal(row.baseline.cost, null);
  assert.equal(savings(row, 'full'), null);
  assert.equal(combined(data, 'code').threshold, false);
  assert.ok(verify(study, data).filter(r => r.agent === 'claude').every(r => r.threshold));
});

test('offline audit rejects unexpected data, duplicates, bad charges and impossible timing', () => {
  for (const bad of [
    d => { d.rows[0].answer = 'Do not publish'; },
    d => { d.rows[1] = d.rows[0]; },
    d => { d.rows[0].charges[0][1] = -1; },
    d => { d.rows[0].charges[0][3] = 2049; },
    d => { d.rows.find(r => r.working).verified = [2, 2]; },
    d => { d.rows.find(r => r.lookup).reads = 0; },
    d => { d.writing[0].text = 'No raw replies'; },
    d => { d.rows.pop(); },
  ]) {
    const data = fixture();
    bad(data);
    assert.throws(() => verify(study, data));
  }
});
