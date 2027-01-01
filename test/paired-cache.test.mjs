import assert from 'node:assert/strict';
import test from 'node:test';
import { cacheAudit } from '../docs/scope/paired-cache.mjs';
import { validate } from '../docs/scope/paired-score.mjs';

// Synthetic sessions. Reversing the schedule puts two short openings first.
const order = ['code-en', 'extraction-es-1', 'classification-en', 'writing-es',
  'code-es', 'classification-fr', 'writing-fr', 'code-fr', 'classification-es',
  'writing-en', 'extraction-en-1', 'extraction-fr-1'];
const arms = ['baseline', 'optimized'];
const charge = (input, cacheRead) => ({ input, cacheRead, cacheWrite: 0, output: 5, extraCost: 0 });
function fixture(ids = order) {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const round of [1, 2]) for (const arm of arms) {
    const schedule = round === 1 ? ids : ids.toReversed();
    const base = (agent === 'codex' ? 10 : 100) * round;
    const factor = arm === 'baseline' ? 1 : 2;
    for (const [i, id] of schedule.entries()) {
      const [workload, language] = id.split('-');
      rows.push({ agent, round, arm, id, workload, language, matched: true,
        active: arm === 'optimized' && workload === 'extraction',
        status: 'complete', failure: null, passed: false, edited: false, working: false, verified: false,
        calls: [charge(factor * (base + i), factor * i), charge(9000, 9000)], tools: [], references: 0 });
    }
  }
  return rows;
}
const find = (report, agent, round, group) => report.find(r =>
  r.agent === agent && r.round === round && r.group === group);
const block = (rows, arm) => rows.filter(r => r.agent === 'codex' && r.round === 1 && r.arm === arm);

test('first calls follow actual runs of short requests, including a cold short opening in reverse', () => {
  const rows = fixture();
  assert.ok(validate(rows, order));
  const report = cacheAudit(rows, order);
  assert.equal(report.length, 24);
  const positions = [
    { short: [1, 10, 11], after: [2], stable: [3, 4, 5, 6, 7, 8, 9], cold: [0] },
    { short: [0, 1, 10], after: [2, 11], stable: [3, 4, 5, 6, 7, 8, 9], cold: [] },
  ];
  for (const agent of ['codex', 'claude']) for (const group of Object.keys(positions[0])) {
    let attempts = 0, fresh = 0, read = 0;
    for (const round of [1, 2, 0]) {
      const indexes = positions[round - 1]?.[group];
      const hits = indexes?.reduce((a, b) => a + b, 0) ?? read;
      const input = indexes ? indexes.length * (agent === 'codex' ? 10 : 100) * round + hits : fresh;
      assert.deepEqual(find(report, agent, round, group), {
        agent, round, group, attempts: indexes?.length ?? attempts, excluded: 0,
        originalFresh: input, originalRead: hits, optimizedFresh: input * 2, optimizedRead: hits * 2,
      });
      if (indexes) {
        attempts += indexes.length;
        fresh += input;
        read += hits;
      }
    }
  }
});

test('a fallback inside a run counts as full in that agent and round only', () => {
  const ids = [...order, 'extraction-fr-2'];
  const rows = fixture(ids);
  block(rows, 'optimized')[11].active = false;
  assert.ok(validate(rows, ids));
  const report = cacheAudit(rows, ids);
  assert.equal(find(report, 'codex', 1, 'after').originalRead, 2 + 11);
  assert.equal(find(report, 'codex', 1, 'short').originalRead, 1 + 10 + 12);
  assert.equal(find(report, 'claude', 1, 'after').originalRead, 2);
  assert.equal(find(report, 'codex', 2, 'after').originalRead, 3 + 12);
  assert.equal(find(report, 'codex', 0, 'short').attempts, 7);
});

test('unmatched pairs are excluded individually and measured failures still count', () => {
  const rows = fixture();
  for (const arm of arms) block(rows, arm)[1].matched = false;
  block(rows, 'optimized')[2].status = 'limit';
  assert.ok(validate(rows, order));
  const report = cacheAudit(rows, order);
  const short = find(report, 'codex', 1, 'short');
  assert.equal(short.excluded, 1);
  assert.equal(short.attempts, 2);
  assert.equal(short.originalRead, 10 + 11);
  assert.equal(find(report, 'codex', 0, 'short').excluded, 1);
  assert.equal(find(report, 'codex', 1, 'after').optimizedRead, 4);
});

test('broken history in either arm withholds both blocks only for that agent and round', () => {
  const expected = cacheAudit(fixture(), order);
  for (const change of [
    a => Object.assign(a[4], { status: 'unmetered', failure: 'timeout' }),
    a => Object.assign(a[3], { status: 'exit', matched: false, calls: [] }),
    a => { a[0].calls[0].cacheRead = 1; },
    a => { a[2].calls[0].input = null; },
    a => { delete a[3].calls[0].cacheRead; },
    a => { [a[3].id, a[4].id] = [a[4].id, a[3].id]; },
  ]) for (const arm of arms) {
    const rows = fixture();
    change(block(rows, arm));
    for (const r of cacheAudit(rows, order)) {
      const ref = find(expected, r.agent, r.round, r.group);
      if (r.agent === 'claude' || r.round === 2) assert.deepEqual(r, ref);
      else {
        const keep = find(expected, 'codex', 2, r.group);
        assert.equal(r.excluded, find(expected, 'codex', 1, r.group).attempts);
        for (const field of ['attempts', 'originalFresh', 'originalRead', 'optimizedFresh', 'optimizedRead']) {
          assert.equal(r[field], r.round === 1 ? 0 : keep[field]);
        }
      }
    }
  }
  for (const ids of [null, [], [...order, order[0]], [...order, '']]) {
    assert.throws(() => cacheAudit(fixture(), ids), /order/);
  }
});
