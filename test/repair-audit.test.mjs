import assert from 'node:assert/strict';
import test from 'node:test';
import { audit } from '../eval/agent/repair-audit.mjs';

const rows = await audit();

test('final files, executable repairs and delivered tasks use separate grades', () => {
  for (const row of rows) {
    assert.equal(row.attempts, 36);
    assert.equal(row.ungraded, 0);
    assert.equal(row.attempts, row.ungraded + row.noSave + row.saved);
    assert.equal(row.failedFullCheck, 0);
    assert.equal(row.publicPassed,
      row.failedFullCheck + row.incompleteWorking + row.missingReceipts + row.delivered);
  }
  assert.deepEqual(rows.map(r =>
    [r.study, r.agent, r.saved, r.publicPassed, r.incompleteWorking, r.missingReceipts, r.delivered]), [
    ['suite-feedback', 'codex', 31, 7, 2, 2, 3],
    ['suite-feedback', 'claude', 34, 7, 0, 3, 4],
    ['after-edit', 'codex', 31, 25, 0, 15, 10],
    ['after-edit', 'claude', 34, 27, 2, 6, 19],
  ]);
});

test('conditional regression failures are tool runs on one task, not three distinct repairs', () => {
  assert.deepEqual(rows.map(r => [r.regressionRuns, r.regressionFailures, r.regressionTasksFailed]), [
    [3, 1, ['suite-code-05']], [5, 2, ['suite-code-05']], [3, 0, []], [10, 0, []],
  ]);
});
