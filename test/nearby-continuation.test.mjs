import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../eval/agent/nearby/run.mjs';
import { guarded, interrupted } from '../eval/agent/nearby/follow-up.mjs';

test('the exact stopped prefix gets no credit and retains all measured calls', async () => {
  const study = await protocol();
  const start = { planHash: study.planHash, agent: 'claude', repeat: 1, arm: 'nearby' };
  const calls = [[2751, 62, 0], [41, 51, 2791], [72, 44, 2861]].map(([input, output, cacheRead]) =>
    ({ input, output, cacheRead, cacheWrite: 0, extraCost: 0 }));
  const raw = [start, { started: 'near-code-01' }, ...calls.map(charge => ({ charge }))]
    .map(x => JSON.stringify(x) + '\n').join('');
  const failed = interrupted(study, raw);
  assert.deepEqual(failed.calls, calls);
  assert.equal(failed.status, 'unmetered');
  assert.equal(failed.working || failed.verified, false);
  assert.throws(() => interrupted(study, raw.replace('2751', '2750')));
  assert.throws(() => interrupted(study, raw + '{}\n'));
});

test('keep a rejected native attempt only after an opening and known charges', async () => {
  const study = await protocol();
  const block = study.blocks[2], kept = [];
  const opts = { ...block, item: block.schedule[1], plan: study.plan, firstInput() {}, charge(x) { kept.push(x); } };
  const error = Error('Unexpected client settings.');
  error.stack = 'workspace/bridge.mjs:38';
  const call = { input: 32, output: 6, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  await assert.rejects(guarded(opts, async () => { throw error; }));
  const fail = async o => { o.firstInput('match'); await o.charge(call); throw error; };
  const result = await guarded(opts, fail);
  assert.equal(result.status, 'unmetered');
  assert.deepEqual(kept, [call]);
  assert.deepEqual(result.calls, kept);
  error.stack = 'other';
  await assert.rejects(guarded(opts, fail));
});
