import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { codec, fullPatch, hint } from '../eval/agent/nearby/codec.mjs';

const model = 'local-test';
const guidance = 'Preserve the export.';
const item = { file: 'meter.js', request: 'Correct the total.' };
const sibling = 'meter.test.js';
const before = 'export function solve(x) {\n  return x - 1;\n}\n';
const after = before.replace('- 1', '+ 1');
const check = 'mcp__repo__check';
const cwd = resolve('synthetic-project');

// Model calls enter decode. A later prepare sees the native client's
// history, including the translated call, result and any hook context.
function session(agent, arm = 'nearby') {
  const codex = agent === 'codex';
  const permissions = [];
  const adapter = codec({ agent, arm, item, guidance, model, cwd, output: 512,
    authorize: (id, patch) => permissions.push({ id, patch }) });
  const message = (role, text) => ({ type: 'message', role, content: [{ type: 'input_text', text }] });
  const tools = codex ? [{ name: 'apply_patch', type: 'custom' }, {
    name: 'mcp__repo', type: 'namespace', tools: ['list_files', 'read_file', 'check'].map(name => ({ name })),
  }] : ['Read', 'Write', 'Edit', 'mcp__repo__list_files', check].map(name => ({ name }));
  const packet = history => codex ? {
    tools, input: [message('developer', guidance), message('user', item.request), ...history],
  } : {
    tools, system: guidance, messages: [{ role: 'user', content: [{ type: 'text', text: item.request }] }, ...history],
  };
  const prepare = (index, ...history) => adapter.prepare(packet(history), index);
  const initial = prepare(0);
  const decode = (...parts) => adapter.decode({ model, [codex ? 'output' : 'content']: parts }, before);
  const call = (name, args, id = 'call1') => codex ?
    { type: 'function_call', call_id: id, name, arguments: JSON.stringify(args) } :
    { type: 'tool_use', id, name, input: args };
  const write = (file = item.file) => codex ? call('write_file', { path: file, content: after }) :
    call('Write', { file_path: resolve(cwd, file), content: after });
  const history = (action, text, id = 'call1') => codex ? [
    action, { type: 'function_call_output', call_id: id, output: 'Wall time: 0.01 seconds\nOutput:\n' + text },
  ] : [
    { role: 'assistant', content: [action] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text }] }] },
  ];
  return { initial, prepare, decode, call, write, history, permissions, adapter, message };
}

for (const agent of ['codex', 'claude']) {
  test(agent + ' receives identical openings and accepts only a nonblank final answer from the pinned model', () => {
    const s = session(agent);
    assert.deepEqual(s.initial, session(agent, 'baseline').initial);
    assert.equal(s.initial.notes, 0);
    assert.equal(s.initial.body.temperature, 0);
    const text = value => agent === 'codex' ?
      { type: 'message', content: [{ type: 'output_text', text: value }] } : { type: 'text', text: value };
    assert.throws(() => s.adapter.decode({ model: 'other' }, before), /Unexpected response model/);
    assert.throws(() => s.decode(), /Empty model reply/);
    assert.throws(() => s.decode(text('  \n')), /Missing final reply/);
    assert.deepEqual(s.decode(text('Done.')), { editing: false, final: true });
  });

  test(agent + ' counts only the immediate exact check result and refuses to issue the same ID twice', () => {
    const s = session(agent);
    const action = s.call(check, { path: sibling });
    assert.deepEqual(s.decode(action), { editing: false, final: false });
    const history = s.history(action, 'PASS ' + sibling);
    assert.deepEqual([...s.prepare(1, ...history).checks], ['call1']);
    assert.equal(s.prepare(2, ...history).checks.size, 0);
    assert.throws(() => s.decode(s.call(check, { path: sibling })));
    // This second session has never issued the call in the incoming history.
    assert.equal(session(agent).prepare(1, ...history).checks.size, 0);
  });

  test(agent + ' ignores a first receipt arriving late, wrong IDs, wrong paths and partial matches', () => {
    for (const [index, path, id, result] of [
      [2, sibling, 'call1', 'PASS ' + sibling],
      [1, sibling, 'other', 'PASS ' + sibling],
      [1, 'other.test.js', 'call1', 'PASS ' + sibling],
      [1, sibling, 'call1', 'PASS other.test.js'],
      [1, sibling, 'call1', 'FAIL ' + sibling],
      [1, sibling, 'call1', 'PASS ' + sibling + ' pending'],
    ]) {
      const s = session(agent);
      const action = s.call(check, { path });
      s.decode(action);
      assert.equal(s.prepare(index, ...s.history(action, result, id)).checks.size, 0);
    }
  });

  test(agent + ' refuses a test edit, an unavailable tool and an edit grouped with a check', () => {
    const s = session(agent);
    assert.throws(() => s.decode(s.write(sibling)));
    assert.throws(() => s.decode(s.call('unknown', {}, 'other')));
    const mixed = session(agent);
    assert.throws(() => mixed.decode(mixed.write(), mixed.call(check, { path: sibling }, 'check2')),
      /Ambiguous edit group/);
    assert.deepEqual([...s.permissions, ...mixed.permissions], []);
  });
}

test('Codex binds a native patch to its original call and delivers the hint after the matching result', () => {
  const s = session('codex');
  const action = s.write();
  const original = structuredClone(action);
  assert.deepEqual(s.decode(action), { editing: true, final: false });
  const patch = '*** Begin Patch\n*** Update File: meter.js\n@@\n-export function solve(x) {\n-  return x - 1;\n-}\n' +
    '+export function solve(x) {\n+  return x + 1;\n+}\n*** End Patch';
  assert.deepEqual(s.permissions, [{ id: 'call1', patch }]);
  assert.equal(action.type, 'custom_tool_call');
  assert.equal(action.name, 'apply_patch');
  assert.equal(action.input, patch);
  const note = s.message('developer', hint);
  const output = { type: 'custom_tool_call_output', call_id: 'call1', output: 'Saved.' };
  const prepared = s.prepare(1, action, note, output);
  assert.equal(prepared.notes, 1);
  assert.deepEqual(prepared.body.input.slice(-3), [original,
    { ...output, type: 'function_call_output' }, s.message('user', hint)]);
  assert.throws(() => s.prepare(1, { ...action, input: patch + ' ' }), /Native patch changed/);
  assert.throws(() => s.prepare(1, action, note), /Missing patch result/);
  assert.throws(() => s.prepare(1, action, note, { ...output, call_id: 'other' }), /Mismatched hint/);
  assert.throws(() => fullPatch(item.file, before, before.trimEnd()), /No change/);
  assert.throws(() => fullPatch(item.file, before, 'bad\0data'), /Invalid edit/);
});

test('Claude preserves the edit result and moves only the exact hook message into local user context', () => {
  for (const name of ['Edit', 'Write']) {
    const s = session('claude');
    const action = name === 'Write' ? s.write() : s.call(name,
      { file_path: item.file, old_string: '- 1', new_string: '+ 1', replace_all: false });
    assert.deepEqual(s.decode(action), { editing: true, final: false });
    const history = s.history(action, 'Saved.');
    const note = { role: 'system', content: 'PostToolUse:' + name + ' hook additional context: ' + hint };
    const prepared = s.prepare(1, ...history, note);
    assert.equal(prepared.notes, 1);
    assert.deepEqual(prepared.body.messages.slice(-3), [...history, { role: 'user', content: [{ type: 'text', text: hint }] }]);
    assert.throws(() => s.prepare(1, ...history, { ...note, content: note.content + ' extra' }), /Unexpected hook/);
    assert.throws(() => session('claude', 'baseline').prepare(1, ...history, note), /Unexpected hook/);
  }
});

test('Claude rejects malformed changes and ignores failed check results', () => {
  const s = session('claude');
  const action = s.call(check, { path: sibling });
  s.decode(action);
  const history = s.history(action, 'PASS ' + sibling);
  history[1].content[0].is_error = true;
  assert.equal(s.prepare(1, ...history).checks.size, 0);
  const edit = { file_path: item.file, old_string: '- 1', new_string: '+ 1' };
  for (const [name, args] of [
    ['Write', { file_path: item.file }], ['Write', { file_path: item.file, content: 123 }],
    ['Edit', { ...edit, old_string: null }], ['Edit', { ...edit, replace_all: 'false' }],
    ['Edit', { ...edit, file_path: '../' + item.file }], ['Edit', { ...edit, extra: true }],
  ]) {
    const a = session('claude');
    assert.throws(() => a.decode(a.call(name, args)));
  }
});
