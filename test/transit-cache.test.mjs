import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cacheAudit } from '../docs/scope/transit-cache.mjs';
import { validate } from '../docs/row-hook/library-score.mjs';

const source = name => JSON.parse(readFileSync(new URL('../eval/agent/transit/' + name, import.meta.url), 'utf8'));
const { order } = source('plan.json');
const ids = source('sources.json').selection.items.filter(item => item.actual).map(item => item.id);
const arms = ['baseline', 'scoped', 'optimized'];
const charge = (input, cacheRead) => ({ input, cacheRead, output: 7, cacheWrite: 0, extraCost: 0 });

// The identifiers and order are public. All replies, outcomes and usage
// counters in these tests are synthetic.
function fixture() {
  const rows = [];
  for (const round of [1, 2]) {
    const agents = round === 1 ? ['codex', 'claude'] : ['claude', 'codex'];
    const schedule = round === 1 ? order : order.toReversed();
    for (const agent of agents) for (const arm of agent === agents[0] ? arms : arms.toReversed()) {
      for (const [i, id] of schedule.entries()) {
        const [workload, language] = id.split('-');
        const base = (agent === 'codex' ? 10 : 100) * round;
        const multiplier = arm === 'scoped' ? 1 : arm === 'optimized' ? 2 : 99;
        const first = charge(multiplier * (base + i), i ? multiplier * i : 0);
        rows.push({ agent, round, arm, id, workload, language, matched: true, active: arm !== 'baseline',
          status: 'complete', failure: null, passed: false, edited: false, working: false, verified: false,
          calls: [first, charge(9000, 9000)], tools: [], references: 0 });
      }
    }
  }
  return rows;
}

const find = (report, agent, round, group) => report.find(r =>
  r.agent === agent && r.round === round && r.group === group);
const block = (rows, arm) => rows.filter(r => r.agent === 'codex' && r.round === 1 && r.arm === arm);

test('opening sums follow cold, short, after and stable positions in both directions', () => {
  const rows = fixture();
  assert.ok(validate(rows));
  const report = cacheAudit(rows, ids);
  assert.equal(report.length, 24);
  const positions = [
    { short: [1, 5, 7, 10], after: [2, 6, 8, 11], stable: [3, 4, 9], cold: [0] },
    { short: [1, 4, 6, 10], after: [2, 5, 7, 11], stable: [3, 8, 9], cold: [0] },
  ];
  for (const agent of ['codex', 'claude']) for (const group of Object.keys(positions[0])) {
    let attempts = 0, fresh = 0, read = 0;
    for (const round of [1, 2, 0]) {
      const indexes = positions[round - 1]?.[group];
      const hits = indexes?.reduce((a, b) => a + b, 0) ?? read;
      const input = indexes ? indexes.length * (agent === 'codex' ? 10 : 100) * round + hits : fresh;
      assert.deepEqual(find(report, agent, round, group), {
        agent, round, group, attempts: indexes?.length ?? attempts, excluded: 0,
        ruleFresh: input, ruleRead: hits, selectedFresh: input * 2, selectedRead: hits * 2,
      });
      if (indexes) {
        attempts += indexes.length;
        fresh += input;
        read += hits;
      }
    }
  }
});

test('unmatched opening pairs are withheld, later measured failures remain charged', () => {
  const rows = fixture();
  for (const arm of arms) block(rows, arm)[1].matched = false;
  for (const arm of arms) block(rows, arm)[6].matched = false;
  block(rows, 'scoped')[8].status = 'limit';
  assert.ok(validate(rows));
  const report = cacheAudit(rows, ids);
  const short = find(report, 'codex', 1, 'short');
  assert.equal(short.excluded, 1);
  assert.equal(short.attempts, 3);
  assert.equal(short.ruleRead, 5 + 7 + 10);
  const after = find(report, 'codex', 1, 'after');
  assert.equal(after.excluded, 1);
  assert.equal(after.attempts, 3);
  assert.equal(after.ruleRead, 2 + 8 + 11);
  assert.equal(find(report, 'codex', 0, 'after').attempts, 7);
  assert.equal(find(report, 'claude', 0, 'after').attempts, 8);
});

test('unknown charges, skipped calls, changed order and warm starts exclude both arms for that client and round only', () => {
  const expected = cacheAudit(fixture(), ids);
  for (const change of [
    a => Object.assign(a[8], { status: 'unmetered', failure: 'timeout' }),
    a => Object.assign(a[1], { status: 'exit', matched: false, calls: [] }),
    a => { a[0].calls[0].cacheRead = 1; },
    a => { [a[2].id, a[3].id] = [a[3].id, a[2].id]; },
  ]) for (const arm of ['scoped', 'optimized']) {
    const rows = fixture();
    change(block(rows, arm));
    const report = cacheAudit(rows, ids);
    for (const r of report) {
      const ref = find(expected, r.agent, r.round, r.group);
      if (r.agent === 'claude' || r.round === 2) assert.deepEqual(r, ref);
      else {
        const keep = find(expected, r.agent, 2, r.group);
        const excluded = find(expected, r.agent, 1, r.group).attempts;
        assert.equal(r.excluded, excluded);
        for (const field of ['attempts', 'ruleFresh', 'ruleRead', 'selectedFresh', 'selectedRead']) {
          assert.equal(r[field], r.round === 1 ? 0 : keep[field]);
        }
      }
    }
  }
  const rows = fixture();
  Object.assign(block(rows, 'baseline')[4], { status: 'unmetered', failure: 'timeout' });
  assert.deepEqual(cacheAudit(rows, ids), expected);
  assert.throws(() => cacheAudit(rows, ids.slice(1)), /four isolated/);
  assert.throws(() => cacheAudit(rows, [order[0], ...ids.slice(1)]), /four isolated/);
  assert.throws(() => cacheAudit(rows, [order[4], ...ids.slice(1)]), /four isolated/);
});
