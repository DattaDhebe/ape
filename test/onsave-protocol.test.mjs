import test from 'node:test';
import assert from 'node:assert/strict';
import { blind } from '../eval/agent/report.mjs';
import { reviewPanel } from '../eval/agent/prefix/report.mjs';
import { protocol } from '../eval/agent/onsave/run.mjs';
import { record, verify, verified } from '../eval/agent/onsave/report.mjs';
import { receipts, matchReceipts } from '../eval/agent/onsave/transport.mjs';

const study = await protocol();
const [item] = study.items;
const text = 'Saved.\nPASS 2 public tests.';
const write = { tool: 'write_file', ok: true, bytes: 6 };
const automatic = { ...write, bytes: Buffer.byteLength(text), checked: 'pass', received: true };
const check = { tool: 'check', ok: true, bytes: 20 };

test('only a matched save followed by the exact status proves delivery', () => {
  const call = { type: 'tool_use', name: 'mcp__repo__write_file', id: 'one', input: { path: item.file, content: 'edit' } };
  const result = { type: 'tool_result', tool_use_id: 'one', content: [{ type: 'text', text }] };
  const seen = (a, b) => receipts('claude', { messages: [
    { role: 'assistant', content: [a] }, { role: 'user', content: [b] },
  ] }, item);
  assert.deepEqual(seen(call, result), ['pass']);
  for (const change of [{ name: 'mcp__repo__check' }, { id: 'two' }, { input: { path: 'other', content: 'edit' } }]) {
    assert.deepEqual(seen({ ...call, ...change }, result), []);
  }
  for (const change of [{ is_error: true }, { content: 'Saved.' }, { content: text + '\n' }, { type: 'text' }]) {
    assert.deepEqual(seen(call, { ...result, ...change }), []);
  }
  const request = { type: 'function_call', name: call.name, call_id: 'one', arguments: JSON.stringify(call.input) };
  const response = { type: 'function_call_output', call_id: 'one', output: text };
  const sent = input => receipts('codex', { input }, item);
  assert.deepEqual(sent([request, response]), ['pass']);
  const failed = 'Saved.\nFAIL public test 1 ' + JSON.stringify(item.publicTests[0]);
  assert.deepEqual(sent([request, { ...response, output: failed }]), ['fail']);
  assert.deepEqual(sent([request, { ...response, call_id: 'other' }]), []);
  assert.deepEqual(sent([{ role: 'user', content: text }]), []);
  assert.deepEqual(sent([response, request]), []);
  assert.throws(() => matchReceipts([automatic], ['fail'], true));
  assert.throws(() => matchReceipts([automatic], [], true));
  const last = { ...automatic };
  matchReceipts([last], [], false);
  assert.equal(last.received, false);
});

test('a successful final save invalidates stale checks, a rejected write does not', () => {
  assert.equal(verified([check, write]), false);
  assert.equal(verified([automatic, write, { ...check, ok: false }]), false);
  assert.equal(verified([write, { ...check, ok: false }, check]), true);
  assert.equal(verified([{ ...automatic, received: false }]), false);
  assert.equal(verified([automatic, { ...write, ok: false }]), true);
  assert.equal(verified([automatic], true), false);
});

test('the executable grader withholds credit when a requested check is absent and audits every receipt', async () => {
  const charge = { input: 120, output: 22, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  const runs = study.blocks.map(({ arm, schedule }, i) => ({
    trials: schedule.map(({ id }) => {
      const exposed = i === 1 && id === item.id;
      const saved = i < 2 && id === item.id;
      const tools = saved ? [exposed ? automatic : write] : [];
      return { id, answer: saved ? item.reference : 'no answer', calls: Array(tools.length + 1).fill(charge),
        status: 'complete', tools, consulted: false, shownAt: exposed ? 2 : null };
    }),
  }));
  const forms = blind(study.items, runs);
  const panel = reviewPanel(forms, [1, 2, 3].map(() => forms.map(t => ({ ...t, checks: '0000' }))));
  const data = await record(study, runs, panel);
  const report = verify(study, data);
  const { baseline, optimized } = report.results.observed.codex.code;
  assert.equal(baseline.first, 0);
  assert.equal(baseline.checks.missed, 1);
  assert.equal(optimized.first, 1);
  assert.equal(optimized.checks.passed, 1);
  assert.equal(optimized.checks.asked, 1);
  assert.equal(optimized.checks.implicit, 0);
  assert.ok(!JSON.stringify(data).includes('no answer'));
  const mutate = fn => {
    const copy = structuredClone(data);
    fn(copy.blocks[1].trials[0]);
    assert.throws(() => verify(study, copy));
  };
  mutate(t => { t.tools[0].received = false; });
  mutate(t => { t.tools[0].bytes--; });
  mutate(t => { t.tools[0].checked = 'fail'; });
  mutate(t => { t.tools[0].content = 'private'; });
  mutate(t => { t.executable = false; });
  mutate(t => { t.shownAt = 9; });
});
