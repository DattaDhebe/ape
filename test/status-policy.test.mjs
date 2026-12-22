import assert from 'node:assert/strict';
import test from 'node:test';
import { noteSave, saveNote } from '../profiles/project-status.mjs';
import { remind } from '../eval/agent/status/policy.mjs';
import { protocol } from '../eval/agent/status/run.mjs';

test('the study fixes client, tool, request order, pricing and score rules before collection', async () => {
  const study = await protocol();
  assert.equal(study.planSha256, '2e4e7da737552b4df23c41a3117b3dd7e707f4b00b6d36f5c7bdc374c78a5766');
  assert.equal(study.items.length, 18);
  assert.equal(study.blocks.length, 8);
  for (const agent of ['codex', 'claude']) {
    const arms = study.blocks.filter(t => t.agent === agent);
    assert.deepEqual(arms[0].schedule, arms[1].schedule);
    assert.deepEqual(arms[2].schedule, arms[3].schedule);
    assert.deepEqual(arms[0].schedule, [...arms[2].schedule].reverse());
    assert.notEqual(arms[0].arm, arms[2].arm);
  }
});

test('a host has to opt in and confirm a successful save with the expected receipt', () => {
  const write = { approved: true, tool: 'write_file', ok: true, text: 'Saved.' };
  assert.equal(noteSave(write), write.text + saveNote);
  for (const patch of [{ approved: 1 }, { ok: false }, { tool: 'read_file' }, { text: 'Saved.\n' },
    { text: 'Could not write' }, { text: write.text + saveNote }]) {
    const event = { ...write, ...patch };
    assert.equal(noteSave(event), event.text);
  }
});

test('Codex history requires the exact write call ID, ignoring quotes and file reads', () => {
  const message = { role: 'user', content: [{ type: 'input_text', text: 'Saved.' }] };
  const call = { type: 'function_call', call_id: 'a', name: 'mcp__repo__write_file' };
  const output = { type: 'function_call_output', call_id: 'a', output: 'Wall time: 0.2 seconds\nOutput:\nSaved.' };
  const body = { input: [message, { ...call, name: 'mcp__repo__read_file', call_id: 'b' },
    { ...output, call_id: 'b' }, call, { ...output, call_id: 'c' }, output] };
  const saved = structuredClone(body);
  assert.deepEqual(remind('codex', 'baseline', body), []);
  assert.deepEqual(body, saved);
  assert.deepEqual(remind('codex', 'optimized', body), ['a']);
  saved.input.at(-1).output += saveNote;
  assert.deepEqual(body, saved);
  assert.deepEqual(remind('codex', 'optimized', body), []);
  assert.deepEqual(body, saved);
  assert.throws(() => remind('codex', 'optimized', { input: [call, call] }));
});

test('Claude Code only receives notes on single text receipts for a non-error write result', () => {
  const action = { type: 'tool_use', id: 'z', name: 'mcp__repo__write_file' };
  const text = { type: 'text', text: 'Saved.' };
  const result = { type: 'tool_result', tool_use_id: 'z', content: [text] };
  const make = part => ({ messages: [{ role: 'assistant', content: [action] }, { role: 'user', content: [part] }] });
  for (const patch of [{ is_error: true }, { content: [text, text] }, { tool_use_id: 'x' },
    { content: 'Error. Saved.' }, { type: 'text' }]) {
    const body = make({ ...result, ...patch });
    const before = structuredClone(body);
    assert.deepEqual(remind('claude', 'optimized', body), []);
    assert.deepEqual(body, before);
  }
  assert.deepEqual(remind('claude', 'optimized', make(result)), ['z']);
  assert.equal(text.text, 'Saved.' + saveNote);
});
