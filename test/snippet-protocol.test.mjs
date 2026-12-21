import test from 'node:test';
import assert from 'node:assert/strict';
import { blind } from '../eval/agent/report.mjs';
import { reviewPanel } from '../eval/agent/prefix/report.mjs';
import { protocol } from '../eval/agent/snippet/run.mjs';
import { record, verify, checkedAfterSave } from '../eval/agent/snippet/report.mjs';
import { delivered } from '../eval/agent/snippet/transport.mjs';
import { tip } from '../profiles/snippet.mjs';

const study = await protocol();
const [item] = study.items;
const text = item.files[item.file];
const read = { type: 'text', text };
const note = { type: 'text', text: tip };
const write = { tool: 'write_file', ok: true, partial: true, bytes: 6 };
const check = { tool: 'check', ok: true, bytes: 20 };

test('only a matching full read and the exact additional tool content prove activation', () => {
  const call = { type: 'tool_use', name: 'mcp__repo__read_file', id: 'one', input: { path: item.file } };
  const result = { type: 'tool_result', tool_use_id: 'one', content: [read, note] };
  const seen = (a, b) => delivered('claude', { messages: [
    { role: 'assistant', content: [a] }, { role: 'user', content: [b] },
  ] }, item);
  assert.ok(seen(call, result));
  for (const change of [{ name: 'mcp__repo__search' }, { id: 'two' }, { input: { path: item.file, start: 1 } }]) {
    assert.ok(!seen({ ...call, ...change }, result));
  }
  for (const change of [{ is_error: true }, { content: [note] }, { content: [note, read] }, { type: 'text' }]) {
    assert.ok(!seen(call, { ...result, ...change }));
  }
  const request = { type: 'function_call', name: call.name, call_id: 'one', arguments: JSON.stringify(call.input) };
  const response = { type: 'function_call_output', call_id: 'one', output: text + '\n' + tip };
  const sent = input => delivered('codex', { input }, item);
  assert.ok(sent([request, response]));
  assert.ok(!sent([request, { ...response, call_id: 'other' }]));
  assert.ok(!sent([{ role: 'user', content: response.output }]));
  assert.ok(!sent([response, request]));
  assert.throws(() => sent([request, response, request, response]), /Duplicate/);
});

test('a check before a save or a failed final check alone cannot satisfy a testing request', () => {
  assert.equal(checkedAfterSave([check, write]), false);
  assert.equal(checkedAfterSave([write, check, write, { ...check, ok: false }]), false);
  assert.equal(checkedAfterSave([write, { ...check, ok: false }, check]), true);
});

test('the executable grader withholds credit when a requested check is absent and audits every edit flag', async () => {
  const charge = { input: 120, output: 22, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  const runs = study.blocks.map(({ arm, schedule }, i) => ({
    trials: schedule.map(({ id }) => {
      const exposed = i === 1 && id === item.id;
      const saved = i < 2 && id === item.id;
      const tools = saved ? [
        { tool: 'read_file', ok: true, bytes: Buffer.byteLength(text) + (exposed ? Buffer.byteLength(tip) : 0) },
        { ...write, partial: arm === 'optimized' }, ...(exposed ? [check] : []),
      ] : [];
      return { id, answer: saved ? item.reference : 'no answer', calls: Array(tools.length + 1).fill(charge),
        status: 'complete', tools, consulted: saved, shownAt: exposed ? 2 : null };
    }),
  }));
  const forms = blind(study.items, runs);
  const panel = reviewPanel(forms, [1, 2, 3].map(() => forms.map(t => ({ ...t, checks: '0000' }))));
  const data = await record(study, runs, panel);
  const report = verify(study, data);
  const { baseline, optimized } = report.results.observed.codex.code;
  assert.equal(baseline.first, 0);
  assert.equal(baseline.edits.missedCheck, 1);
  assert.equal(optimized.first, 1);
  assert.equal(optimized.edits.targetedPass, 1);
  assert.equal(optimized.edits.asked.first, 1);
  assert.equal(optimized.edits.implicit.first, 0);
  assert.ok(!JSON.stringify(data).includes('no answer'));
  const mutate = fn => {
    const copy = structuredClone(data);
    fn(copy.blocks[1].trials[0]);
    assert.throws(() => verify(study, copy));
  };
  mutate(t => { t.tools[2].ok = false; });
  mutate(t => { t.tools[0].bytes--; });
  mutate(t => { t.tools[1].partial = 'yes'; });
  mutate(t => { t.tools[1].content = 'private'; });
  mutate(t => { t.executable = false; });
  mutate(t => { t.shownAt = 9; });
});
