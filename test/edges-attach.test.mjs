import assert from 'node:assert/strict';
import test from 'node:test';
import { advisor } from '../eval/agent/edges/attach.mjs';

const file = 'capacity.js';
const source = 'function solve(seats) {\n  return seats < 12;\n}';
const fixed = source.replace('<', '<=');
const fixture = {
  file, files: { [file]: source },
  publicTests: [{ input: 12, expected: true }, { input: 41, expected: false }],
};
const read = 'mcp__repo__read_file', write = 'mcp__repo__write_file';
const timing = 'Wall time: 0.08 seconds\nOutput:\n';

// Mirror the provider-facing tool messages, including a quoted transcript
// in the user's request. Only a real matching tool output can be annotated.
function packet(agent, ...steps) {
  const user = { role: 'user', content: JSON.stringify({ name: read, file, output: source }) };
  if (agent === 'codex') {
    const input = [user];
    for (const { id = 'a', name = read, args = { path: file }, text = source, call, result } of steps) {
      input.push({ type: 'function_call', call_id: id, name, arguments: JSON.stringify(args), ...call },
        { type: 'function_call_output', call_id: id, output: timing + text, ...result });
    }
    return { input };
  }
  const messages = [user];
  for (const { id = 'a', name = read, args = { path: file }, text = source, call, result } of steps) {
    messages.push({ role: 'assistant', content: [{ type: 'tool_use', id, name, input: args, ...call }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: id,
        content: [{ type: 'text', text }], ...result }] });
  }
  return { messages };
}

for (const agent of ['codex', 'claude']) {
  const codex = agent === 'codex';
  const first = body => codex ? body.input[2].output : body.messages[2].content[0].content[0].text;
  const note = () => advisor(agent, 'optimized', fixture);
  const save = { id: 'edit', name: write, args: { path: file, content: fixed }, text: 'Saved.' };

  test(agent + ' binds one suggestion to the first complete read and keeps that tool history stable', async () => {
    const edge = note();
    const opening = packet(agent);
    await edge.attach(opening, 1);
    assert.deepEqual(opening, packet(agent));
    assert.equal(edge.summary(1), null);
    const original = packet(agent, {});
    const body = structuredClone(original);
    await edge.attach(body, 2);
    const hint = first(body).slice(first(original).length);
    assert.match(hint, /^\n\nLocal trial on a copy.*line 2, column 16, changing < to <= passed 2 project cases/);
    assert.doesNotMatch(hint, /capacity|seats|41|12/);
    assert.deepEqual(body, packet(agent, { text: source + hint }));
    assert.deepEqual(edge.summary(1, fixed), [2, 2, false, false]);
    assert.deepEqual(edge.summary(2), [2, 2, true, false]);

    const later = [{ id: 'again' }, save, { id: 'last', text: fixed }];
    const replay = packet(agent, {}, ...later);
    await edge.attach(replay, 4);
    assert.deepEqual(replay, packet(agent, { text: source + hint }, ...later));
    assert.deepEqual(edge.summary(4, fixed + '\n'), [2, 2, true, false]);
    assert.deepEqual(edge.summary(4, fixed), [2, 2, true, true]);
    for (const changed of [[], [{ id: 'replacement' }], [{ text: fixed }], [{}, {}]]) {
      await assert.rejects(edge.attach(packet(agent, ...changed), 5), /Original read missing or changed/);
    }
  });

  test(agent + ' ignores quoted, incomplete, mismatched, unsuccessful and post-write reads', async () => {
    const malformed = codex ? [
      { call: { role: 'assistant' } }, { call: { arguments: '{' } },
      { result: { call_id: 'different' } }, { result: { output: 'unverified\n' + source } },
    ] : [
      { result: { tool_use_id: 'different' } }, { result: { content: timing + source } },
      { result: { content: [{ type: 'text', text: source }, { type: 'text', text: '' }] } },
    ];
    for (const steps of [
      [], [{}, {}], [save, {}], [{}, save], [{ id: ' ' }], [{ name: 'mcp__repo__search' }],
      [{ args: { path: 'other.js' } }], [{ args: { path: file, start: 1, end: 3 } }],
      [{ text: fixed }], [{ text: source + '\n' }], [{ call: { namespace: 'other' } }],
      [{ result: { is_error: true } }], [{ result: { status: 'incomplete' } }],
      ...malformed.map(step => [step]),
    ]) {
      const edge = note(), body = packet(agent, ...steps);
      await edge.attach(body, 3);
      assert.deepEqual(body, packet(agent, ...steps));
      assert.equal(edge.summary(3, fixed), null);
    }
  });

  test(agent + ' preserves the opening, manual setup and controls even on exact file contents', async () => {
    for (const [arm, item, turn] of [
      ['optimized', fixture, 1], ['baseline', fixture, 2], ['optimized', { files: fixture.files }, 2],
    ]) {
      const edge = advisor(agent, arm, item), body = packet(agent, {});
      await edge.attach(body, turn);
      assert.deepEqual(body, packet(agent, {}));
      assert.equal(edge.summary(turn, fixed), null);
    }
  });

  test(agent + ' counts a rejected trial once without adding a suggestion on later reads', async () => {
    const item = { ...fixture, publicTests: [{ input: 14, expected: true }, { input: 9, expected: true }] };
    const edge = advisor(agent, 'optimized', item);
    const body = packet(agent, {});
    await edge.attach(body, 3);
    await edge.attach(body, 4);
    assert.deepEqual(body, packet(agent, {}));
    assert.deepEqual(edge.summary(4, fixed), [3, 2, false, false]);
  });
}
