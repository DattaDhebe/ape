import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../eval/agent/integrated/evidence.mjs';
import { secondCheck } from '../eval/agent/integrated/second-check.mjs';

const input = await published();
const { rows, total } = secondCheck(input);

test('both setups retain every repair attempt and split final green receipts by independent grade', () => {
  assert.deepEqual(total, { attempts: 32, unknown: 1, green: 19, greenFailed: 13, greenWorking: 6, earned: 5 });
  assert.equal(rows.length, 12);
  // Round one, round two, then pooled. Each tuple counts unknown usage,
  // green receipts, hidden failures among greens, working greens and earned deliveries.
  for (const [agent, arm, first, second, pooled] of [
    ['codex', 'baseline', [0, 3, 2, 1, 0], [0, 1, 0, 1, 1], [0, 4, 2, 2, 1]],
    ['codex', 'optimized', [0, 2, 1, 1, 1], [0, 2, 1, 1, 1], [0, 4, 2, 2, 2]],
    ['claude', 'baseline', [0, 3, 2, 1, 1], [0, 2, 2, 0, 0], [0, 5, 4, 1, 1]],
    ['claude', 'optimized', [0, 4, 3, 1, 1], [1, 2, 2, 0, 0], [1, 6, 5, 1, 1]],
  ]) {
    for (const repeat of [1, 2, 0]) {
      const row = rows.find(r => r.agent === agent && r.arm === arm && r.repeat === repeat);
      assert.equal(row.attempts, repeat ? 4 : 8);
      assert.deepEqual([row.unknown, row.green, row.greenFailed, row.greenWorking, row.earned],
        [pooled, first, second][repeat]);
    }
  }
});

test('a working green receipt without the initial failure cannot be credited as a delivery', () => {
  const results = structuredClone(input.results);
  const row = results.find(r => r.agent === 'codex' && r.group === 'code' && r.repeat === 1);
  row.baseline.passes = row.baseline.working;
  assert.throws(() => secondCheck({ ...input, results }), assert.AssertionError);
});

test('only the delivered final count on a completed attempt qualifies, regardless of origin', () => {
  const data = structuredClone(input.data);
  const block = data.blocks.find(b => b.agent === 'claude' && b.arm === 'optimized' && b.repeat === 1);
  const trial = block.rows.find(t => t.id === 'integrated-code-02');
  const failures = () => secondCheck({ ...input, data }).total.greenFailed;
  trial.user[1] = ['host', 57];
  assert.equal(failures(), 13);
  trial.status = 'limit';
  assert.equal(failures(), 12);
  trial.status = 'complete';
  for (const final of [null, ['manual', 56], ['host', 8]]) {
    trial.user[1] = final;
    assert.equal(failures(), 12);
  }
});
