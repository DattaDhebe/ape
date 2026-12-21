import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../eval/agent/handoff/run.mjs';
import { replication } from '../eval/agent/handoff/replication.mjs';
import { verify } from '../eval/agent/handoff/report.mjs';

test('the second model inherits the same tasks, retry, tool settings and price checks under a separate study ID', async () => {
  const a = await protocol(), b = await replication();
  assert.equal(a.plan.runtime.model, 'qwen3:4b-instruct');
  assert.equal(b.plan.runtime.model, 'qwen2.5-coder:7b');
  assert.notEqual(a.planSha256, b.planSha256);
  assert.deepEqual({ ...b, planSha256: a.planSha256, plan: { ...b.plan, runtime: a.plan.runtime } }, a);
  assert.throws(() => verify(b, { planSha256: a.planSha256, blocks: [] }), /Unmatched study/);
});
