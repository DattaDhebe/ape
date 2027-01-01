import assert from 'node:assert/strict';
import test from 'node:test';
import { headroom } from '../profiles/headroom.mjs';

const approval = { approved: true, ceiling: 2048 };
const runtime = { model: 'qwen3:4b-instruct', digest: 'a'.repeat(64), ollama: '0.40.26' };
const problem = { failure: 'tool-json', tools: [{ tool: 'read_file', ok: true }] };
const scope = { client: 'local-test', project: 'b'.repeat(64), runtime };
let sequence = 0;

// Every new prefix carries fresh metadata and linked invocation IDs.
function prefix(agent, { text = 'Repair the test.', path = 'index.js', output = 'return 2;',
  tool = 'read_file', broken = '', settings = {} } = {}) {
  const id = 'call-' + ++sequence, link = broken === 'orphan' ? 'unrelated' : id;
  const name = 'mcp__repo__' + tool;
  const base = { model: runtime.model, stream: true, temperature: 0, metadata: { session: id },
    tools: [{ name, description: 'Read one file.' }] };
  if (agent === 'codex') {
    const user = { role: 'user', content: [{ type: 'input_text', text }] };
    const first = { ...base, instructions: 'Keep the interface.', max_output_tokens: 768,
      input: [user], client_metadata: { trace: id }, prompt_cache_key: id };
    const call = { type: 'function_call', call_id: id, name, arguments: JSON.stringify({ path }) };
    const result = { type: 'function_call_output', call_id: link, output };
    const input = [user, call, result];
    if (broken === 'reference') input.push({ type: 'item_reference', id: 'saved-item' });
    if (broken === 'duplicate') input.push(result);
    if (broken === 'missing') input.pop();
    return [first, { ...first, input, ...settings }];
  }
  const user = { role: 'user', content: [{ type: 'text', text }] };
  const first = { ...base, system: 'Keep the interface.', max_tokens: 768, messages: [user] };
  const call = { type: 'tool_use', id, name, input: { path } };
  const result = { type: 'tool_result', tool_use_id: link, content: output };
  if (broken === 'error') result.is_error = true;
  const messages = [user, { role: broken === 'role' ? 'user' : 'assistant', content: [call] },
    { role: 'user', content: broken === 'duplicate' ? [result, result] : [result] }];
  if (broken === 'missing') messages.pop();
  return [first, { ...first, messages, ...settings }];
}

function attempt(memory, agent, arm, options = {}) {
  const run = memory.session({ ...scope, agent, arm, ...options.scope });
  const [first, packet] = prefix(agent, options);
  if (options.firstOnly) first.tools = [{ ...first.tools[0], description: 'Read the entire file.' }];
  const copy = structuredClone(packet);
  assert.equal(run.inspect(first).body, first);
  const event = run.inspect(packet);
  assert.deepEqual(packet, copy);
  return { run, event, packet };
}

function double(memory, agent, options = {}, result = problem) {
  for (let i = 0; i < 2; i++) {
    const { run, event, packet } = attempt(memory, agent, 'learn', options);
    assert.equal(event.body, packet);
    run.finish(result);
  }
}

for (const agent of ['codex', 'claude']) {
  const field = agent === 'codex' ? 'max_output_tokens' : 'max_tokens';
  test(agent + ' allows one change only on an exact repeated prefix after freezing', () => {
    const memory = headroom(approval);
    double(memory, agent);
    assert.equal(attempt(memory, agent, 'adaptive').event.eligible, false);
    assert.equal(memory.freeze(), 1);
    const original = attempt(memory, agent, 'baseline');
    assert.equal(original.event.eligible, true);
    assert.equal(original.event.body, original.packet);
    const { event, packet, run } = attempt(memory, agent, 'adaptive');
    assert.equal(event.eligible, true);
    assert.equal(event.key, original.event.key);
    assert.deepEqual(event.body, { ...packet, [field]: 2048 });
    assert.equal(packet[field], 768);
    assert.equal(run.inspect(packet).body, packet);
    run.finish({ failure: null, tools: problem.tools });
    assert.equal(attempt(memory, agent, 'adaptive').event.eligible, true);
    assert.equal(attempt(memory, agent, 'learn').event.key, null);
    const opened = memory.session({ ...scope, agent, arm: 'adaptive' });
    const [first, next] = prefix(agent);
    opened.inspect(first);
    memory.undo();
    assert.equal(opened.inspect(next).body, next);
    assert.equal(memory.freeze(), 0);
    assert.equal(attempt(memory, agent, 'adaptive').event.eligible, false);
  });

  test(agent + ' rejects a single session, unverified errors and mismatched tool records', () => {
    const once = headroom(approval);
    const { run } = attempt(once, agent, 'learn');
    run.finish(problem);
    run.finish(problem);
    assert.equal(once.freeze(), 0);
    const noTools = headroom(approval);
    for (let i = 0; i < 2; i++) {
      const opening = noTools.session({ ...scope, agent, arm: 'learn' });
      opening.inspect(prefix(agent)[0]);
      opening.finish({ failure: 'tool-json', tools: [] });
    }
    assert.equal(noTools.freeze(), 0);
    for (const observation of [
      { failure: null }, { failure: 'invalid-usage' }, { failure: 'no-final' }, { failure: 'provider-error' },
      { tools: [] }, { tools: [{ tool: 'read_file', ok: false }] },
      { tools: [{ tool: 'write_file', ok: true }] }, { tools: [{ tool: 'list_files', ok: true }] },
    ]) {
      const memory = headroom(approval);
      double(memory, agent, { output: 'tool-json' }, { ...problem, ...observation });
      assert.equal(memory.freeze(), 0, JSON.stringify(observation));
    }
  });

  test(agent + ' requires complete, linked, read-only tool calls', () => {
    const invalid = agent === 'claude' ? ['role', 'error'] : ['reference'];
    for (const broken of ['duplicate', 'missing', 'orphan', ...invalid]) {
      const memory = headroom(approval);
      double(memory, agent, { broken });
      assert.equal(memory.freeze(), 0, broken);
    }
    for (const tool of ['write_file', 'check', 'unknown']) {
      const memory = headroom(approval);
      double(memory, agent, { tool });
      assert.equal(memory.freeze(), 0, tool);
    }
  });

  test(agent + ' preserves original budgets for changed requests, contexts and settings', () => {
    const memory = headroom(approval);
    double(memory, agent);
    assert.equal(memory.freeze(), 1);
    for (const options of [
      { text: 'Repair the tests.' }, { path: 'other.js' }, { output: 'return 3;' }, { firstOnly: true },
      { settings: { tools: [] } }, { settings: { [field]: 512 } }, { settings: { stream: false } },
      { settings: { temperature: 0.5 } }, { settings: { model: 'different' } },
      { settings: { [agent === 'codex' ? 'instructions' : 'system']: 'Different rule.' } },
      { scope: { project: 'd'.repeat(64) } }, { scope: { client: 'other-test' } },
      { scope: { runtime: { ...runtime, digest: 'e'.repeat(64) } } },
      { scope: { runtime: { ...runtime, ollama: 'different' } } },
    ]) {
      const { event, packet } = attempt(memory, agent, 'adaptive', options);
      assert.equal(event.eligible, false, JSON.stringify(options));
      assert.equal(event.body, packet);
    }
    assert.equal(attempt(memory, agent === 'codex' ? 'claude' : 'codex', 'adaptive').event.eligible, false);
  });
}

test('experimental headroom requires explicit approval and the reserved ceiling', () => {
  for (const config of [undefined, { approved: true }, { ceiling: 2048 }, { approved: true, ceiling: 4096 }]) {
    const memory = headroom(config);
    double(memory, 'claude');
    assert.equal(memory.freeze(), 0);
    assert.equal(attempt(memory, 'claude', 'adaptive').event.eligible, false);
  }
});
