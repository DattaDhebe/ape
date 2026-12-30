import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { editorMap } from '../profiles/editor-map.mjs';
import { reads } from '../eval/agent/first-save/read.mjs';
import { snapshots } from '../eval/agent/first-save/attempt.mjs';

// Synthetic project and in-memory packets, independent of any task ledger.
const cwd = resolve('example');
const file = 'increment.js', sibling = 'increment.test.js';
const source = 'export function solve(x) {\n  return x - 2;\n}\n';
const correct = source.replace('x - 2', 'x + 1');
const publicOnly = source.replace('x - 2', '3');
const item = {
  file, files: { [file]: source, [sibling]: 'assert.equal(solve(2), 3);\n' },
  publicTests: [{ input: 2, expected: 3, preserveInput: true }],
  tests: [{ input: -3, expected: -2, preserveInput: true }],
};
const shared = ['mcp__repo__list_files', 'mcp__repo__check'];
const tools = {
  codex: ['write_file', 'mcp__repo__read_file', ...shared],
  claude: ['Read', 'Write', 'Edit', ...shared],
};
const empty = { sourceRead: 0, testRead: 0, cue: 0 };

for (const [agent, names] of Object.entries(tools)) {
  const codex = agent === 'codex';
  const options = { agent, names, fullSource: true, singleSibling: true, changed: false };
  const note = editorMap(options);
  const track = (extra = {}) => reads({ agent, cwd, item, enabled: true, ...extra });
  const request = (id, path = file) => codex ?
    { output: [{ type: 'function_call', name: 'mcp__repo__read_file', call_id: id, arguments: JSON.stringify({ path }) }] } :
    { content: [{ type: 'tool_use', name: 'Read', id, input: { file_path: resolve(cwd, path) } }] };
  const result = (id, text) => codex ?
    { type: 'function_call_output', call_id: id, output: 'Wall time: 0.01 seconds\nOutput:\n' + text } :
    { type: 'tool_result', tool_use_id: id, content: text.split('\n').map((s, i) => (i + 1) + '\t' + s).join('\n') };
  const packet = (...results) => ({
    tools: names.map(name => ({ name, description: 'Untrusted tool description' })),
    ...(codex ? { input: results } : { messages: [{ role: 'user', content: results }] }),
  });
  const key = codex ? 'output' : 'content';

  test(agent + ' requires a reviewed inventory and an unchanged source with one sibling', () => {
    assert.match(note, codex ? /write_file\(path, content\)/ : /Edit .*file_path, old_string and new_string/);
    assert.match(note, /mcp__repo__check\(path\)/);
    assert.equal(editorMap({ ...options, names: [...names].reverse() }), note);
    for (const bad of [
      { agent: 'unknown' }, { agent: 'constructor' }, { fullSource: false }, { changed: true },
      { singleSibling: false }, { changed: undefined }, { names: names.slice(1) },
      { names: [...names, 'unknown'] }, { names: [names[1], ...names.slice(1)] },
    ]) assert.equal(editorMap({ ...options, ...bad }), null);
  });

  test(agent + ' ignores partial, mismatched, stale and unbound results', () => {
    const cases = [
      [request('r'), result('r', source.split('\n')[0])],
      [request('r'), result('r', correct)],
      [request('r'), result('other', source)],
      [request('r', 'other.js'), result('r', source)],
      [request('r', sibling), result('r', source)],
      [request('r'), result('r', source), 2],
      [null, result('r', source)],
    ];
    if (!codex) cases.push([request('r'), { ...result('r', source), is_error: true }]);
    for (const [call, response, index = 1] of cases) {
      const trace = track();
      if (call) trace.observe(call, 0);
      const body = packet(response), before = structuredClone(body);
      assert.deepEqual(trace.apply(body, index, source, false), empty);
      assert.deepEqual(body, before);
    }
  });

  test(agent + ' appends one fixed note to the original source result even after edits', () => {
    const trace = track();
    const history = [result('t', item.files[sibling])];
    trace.observe(request('t', sibling), 0);
    assert.deepEqual(trace.apply(packet(...history), 1, source, false), { ...empty, testRead: 2 });
    trace.observe(request('a'), 1);
    history.push(result('a', source));
    const expected = { testRead: 2, sourceRead: 3, cue: 3 };
    for (const index of [2, 3, 4]) {
      if (index === 4) {
        trace.observe(request('b'), 3);
        history.push(result('b', correct));
      }
      const actual = packet(...structuredClone(history));
      const wanted = structuredClone(history);
      wanted[1][key] += '\n\n' + note;
      assert.deepEqual(trace.apply(actual, index, index === 2 ? source : correct, index > 2), expected);
      assert.deepEqual(actual, packet(...wanted));
    }
    // Never migrate a missing or altered original result's note to a later read.
    for (const prior of [[], [result('a', correct)]]) {
      const body = packet(...prior, result('b', correct)), before = structuredClone(body);
      assert.deepEqual(trace.apply(body, 5, correct, true), expected);
      assert.deepEqual(body, before);
    }
  });

  test(agent + ' records full reads without guidance for the baseline, ambiguous projects or a prior save', () => {
    const extraFile = { ...item, files: { ...item.files, 'another.test.js': 'other' } };
    for (const [options, current, changed] of [
      [{ enabled: false }, source, false], [{ item: extraFile }, source, false],
      [{}, correct, true], [{}, source, true],
    ]) {
      const trace = track(options);
      trace.observe(request('r'), 0);
      const body = packet(result('r', current)), before = structuredClone(body);
      assert.deepEqual(trace.apply(body, 1, current, changed), { ...empty, sourceRead: 2 });
      assert.deepEqual(body, before);
    }
  });
}

test('an edit proposal alone earns no save and its authorization expires at the next observation', async () => {
  const saves = snapshots(item);
  assert.throws(() => saves.authorize(0));
  saves.authorize(1);
  assert.throws(() => saves.authorize(2));
  assert.deepEqual(saves.observe(source), { edits: 0, changed: false });
  assert.throws(() => saves.observe(correct), /Unexpected file mutation/);
  assert.deepEqual(await saves.grade(), { edits: 0, firstSave: 0, firstWorking: false, working: false });
});

test('the first changed save keeps its turn and executable grade through recovery and regression', async () => {
  for (const [first, final, firstWorking] of [[publicOnly, correct, false], [correct, publicOnly, true]]) {
    const saves = snapshots(item);
    saves.authorize(2);
    saves.observe(source);
    saves.authorize(4);
    assert.deepEqual(saves.observe(first), { changed: true, edits: 1 });
    assert.deepEqual(await saves.grade(), { edits: 1, firstSave: 4, firstWorking, working: firstWorking });
    assert.deepEqual(saves.observe(first), { changed: false, edits: 1 });
    saves.authorize(6);
    assert.deepEqual(saves.observe(final), { changed: true, edits: 2 });
    assert.deepEqual(await saves.grade(), { edits: 2, firstSave: 4, firstWorking, working: !firstWorking });
  }
});
