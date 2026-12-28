import test from 'node:test';
import assert from 'node:assert/strict';
import { matches } from '../eval/run.mjs';
import { protocol, meter } from '../eval/agent/extra-clients/run.mjs';
import { verify } from '../eval/agent/extra-clients/score.mjs';

const study = await protocol();
const fixture = () => ({
  hash: study.hash,
  trials: study.rows.map(({ agent, repeat, item, arm }) => ({
    agent, repeat, id: item.id, arm, status: 'complete', success: item.workload === 'extraction',
    match: 'a'.repeat(64), tools: agent === 'opencode' ? 12 : 0, input: arm === 'baseline' ? 120 : 140, output: 5,
  })),
});

test('each native client repeats the same six exact tasks in both orders', () => {
  assert.equal(study.hash, '1c0cf120855c3c1d6671902a66dcf179c030b7b980d2be08aefae4d571ce33dc');
  assert.equal(study.rows.length, 72);
  const key = ({ agent, item, arm }) => [agent, item.id, arm].join('/');
  assert.deepEqual(study.rows.slice(0, 36).map(key), study.rows.slice(36).reverse().map(key));
  assert.equal(new Set(study.rows.map(key)).size, 36);
  for (const task of study.tasks) {
    const answer = typeof task.expected === 'string' ? task.expected : JSON.stringify(task.expected);
    assert.ok(matches(answer, task.expected));
    assert.ok(!matches(answer + ' and more', task.expected));
  }
});

test('cold usage rejects cached or inconsistent receipts and output over the cap', () => {
  const read = patch => meter({ usage: { prompt_tokens: 55, completion_tokens: 5, total_tokens: 60, ...patch } });
  assert.deepEqual(read({}), { input: 55, output: 5 });
  assert.throws(() => read({ prompt_tokens_details: { cached_tokens: 8 } }));
  assert.throws(() => read({ total_tokens: 56 }));
  assert.throws(() => read({ completion_tokens: 193, total_tokens: 248 }));
});

test('additional client comparison counts losses and failed charges, and rejects unpaired or private fields', () => {
  const data = fixture();
  const results = verify(study, data);
  assert.equal(results.length, 18);
  const all = results.find(r => r.group === 'all');
  assert.equal(all.baseline.attempts, 12);
  assert.equal(all.baseline.first, 6);
  assert.equal(all.baseline.variableCost, 12 * 140 / 1e6);
  assert.ok(all.savings < 0);
  assert.equal(results.find(r => r.group === 'classification').savings, null);
  const missed = data.trials.find(r => r.arm === 'optimized' && r.success);
  missed.success = false;
  missed.status = 'delivery';
  assert.equal(verify(study, data)[0].lost, 1);
  for (const patch of [{ match: 'b'.repeat(64) }, { text: 'private' }, { success: true }, { input: 0 }]) {
    const bad = structuredClone(data);
    Object.assign(bad.trials[data.trials.indexOf(missed)], patch);
    assert.throws(() => verify(study, bad));
  }
  data.trials.splice(5, 1);
  assert.throws(() => verify(study, data));
});
