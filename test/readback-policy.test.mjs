import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { testLine } from '../profiles/verified-save.mjs';
import { protocol } from '../eval/agent/readback/run.mjs';
import { receipts } from '../eval/agent/readback/receipt.mjs';
import { projectTrial } from '../eval/agent/readback/report.mjs';
import { verifiedFix } from '../eval/agent/suite/report.mjs';

const item = { file: 'sample.js', report: 'focus' };
const read = { tool: 'read_file', target: true, ok: true, bytes: 93, at: 1 };
const save = { tool: 'write_file', ok: true, bytes: 6, at: 2 };
const attached = via => {
  const ok = via === 'save';
  const passes = ok ? 8 : 7;
  const at = ok ? 2 : 1;
  const summary = testLine({ passed: passes, failed: 8 - passes, skipped: 0, todo: 0, total: 8, cancelled: 0 },
    ok ? 'after' : 'current');
  return { tool: 'check', ok, at, via, bytes: Buffer.byteLength('\n' + summary), passes,
    received: true, receivedAt: at + 1 };
};
const initial = attached('read');
const final = attached('save');
const manual = ({ via, ...a }) => a;
function project(tools, arm = 'optimized', publicPassed = true) {
  return projectTrial({ id: 'suite-code-01', status: 'complete', calls: [{}, {}, {}], executable: true,
    publicPassed, tools }, item, arm, true);
}

test('the frozen study balances every client, setup and project in opposite orders', async () => {
  const { plan, blocks, items } = await protocol();
  assert.equal(plan.uses, 200);
  assert.equal(blocks.length, 8);
  assert.equal(items.length, 18);
  for (const agent of ['codex', 'claude']) {
    const sessions = blocks.filter(b => b.agent === agent);
    assert.deepEqual(sessions.map(b => b.repeat), [1, 1, 2, 2]);
    const order = agent === 'codex' ? ['baseline', 'optimized'] : ['optimized', 'baseline'];
    assert.deepEqual(sessions.map(b => b.arm), [...order, ...order.toReversed()]);
    assert.deepEqual(sessions[0].schedule, sessions[1].schedule);
    assert.deepEqual(sessions[2].schedule, sessions[3].schedule);
    assert.deepEqual(sessions[0].schedule.toReversed(), sessions[2].schedule);
  }
});

test('a pre-edit failure must be visible by the call proposing the edit in both setups', () => {
  for (const [arm, before, after] of [['baseline', manual(initial), manual(final)],
    ['optimized', initial, final]]) {
    const actions = [read, before, save, after];
    assert.equal(verifiedFix(project(actions, arm)), true);
    const late = { ...before, receivedAt: 3 };
    assert.equal(verifiedFix(project([read, late, save, after], arm)), false);
    const parallel = actions.map(a => ({ ...a, at: 1, ...(a.received && { receivedAt: 2 }) }));
    assert.equal(verifiedFix(project(parallel, arm)), false);
    assert.equal(verifiedFix(project([read, before, save, { ...after, receivedAt: null, received: false }], arm)), false);
    assert.equal(verifiedFix(project([read, before, save, after, { ...save, at: 3 },
      { ...after, at: 3, receivedAt: null, received: false }], arm)), false);
  }
});

test('execution, stage, source, totals and receipt must agree', () => {
  for (const bad of [
    [read, save, final], [read, initial, save], [read, final],
    [read, { ...initial, at: 2, receivedAt: 3 }], [read, { ...initial, receivedAt: 1 }],
    [read, { ...initial, receivedAt: 4 }], [read, { ...initial, via: 'save' }],
    [read, { ...initial, passes: 6 }], [read, { ...initial, bytes: 1 }],
    [read, { ...initial, private: 'must not leak' }], [read, initial, save, { ...final, ok: false }],
    [{ ...read, ok: false }], [manual(initial), read, initial],
  ]) assert.throws(() => project(bad));
  assert.throws(() => project([read, initial, save, final], 'optimized', false));
  assert.throws(() => project([read, initial, save, final], 'baseline'));
  assert.ok(verifiedFix(project([manual(initial), read, save, final])));
  assert.ok(!verifiedFix(project([save, final])));
});

for (const agent of ['claude', 'codex']) test(agent + ' verifies tool identity, delivery time and exact result copies', () => {
  const text = 'source\nsummary';
  const digest = createHash('sha256').update(text).digest('hex');
  const event = { ...initial, digest };
  const body = (id, name = 'read_file', output = text) => agent === 'codex' ? { input: [
    { type: 'function_call', call_id: id, name: 'mcp__repo__' + name },
    { type: 'function_call_output', call_id: id, output },
  ] } : { messages: [
    { role: 'assistant', content: [{ type: 'tool_use', id, name: 'mcp__repo__' + name }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: output }] },
  ] };
  const r = receipts(agent);
  r.observe(body('wrong-tool', 'write_file'), 2);
  r.observe(body('wrong-text', 'read_file', 'summary'), 2);
  assert.equal(r.mark([event])[0].receivedAt, null);
  r.observe(body('one'), 2);
  r.observe(body('one'), 3);
  assert.deepEqual(r.mark([event]), [initial]);
  assert.equal(r.mark([event, event])[0].received, false);
  r.observe(body('two'), 4);
  assert.deepEqual(r.mark([event, event]).map(a => a.receivedAt), [4, 4]);
  assert.throws(() => r.observe(body('two', 'read_file', 'changed'), 5));
});
