import assert from 'node:assert/strict';
import test from 'node:test';
import { reminder } from '../profiles/precheck.mjs';
import { approval } from '../eval/agent/precheck/fixture.mjs';
import { example } from '../eval/agent/precheck/probe.mjs';
import { prepare } from '../eval/agent/precheck/transport.mjs';
import { guidance, names } from '../eval/agent/workspace/client.mjs';
import { protocol, parseLedger } from '../eval/agent/precheck/run.mjs';

const study = await protocol();
const note = reminder(approval(example));
const text = example.files[example.file];
const path = example.file;
const tool = 'mcp__repo__read_file';

function sample(agent, { response = text, name = path, id = 'call', repeated = false, advice = note } = {}) {
  if (agent === 'codex') {
    const message = (role, value) => ({ role, type: 'message', content: [{ type: 'input_text', text: value }] });
    const hook = message('developer', advice);
    return {
      tools: [{ name: 'mcp__repo', type: 'namespace', tools: names.map(name => ({ name })) }],
      input: [message('developer', guidance), message('user', example.request),
        { type: 'function_call', namespace: 'mcp__repo', name: 'read_file', call_id: 'call',
          arguments: JSON.stringify({ path: name }) },
        hook, ...(repeated ? [hook] : []),
        { type: 'function_call_output', call_id: id, output: response }],
    };
  }
  const hook = { role: 'system', content: 'PostToolUse:' + tool + ' hook additional context: ' + advice };
  return {
    tools: names.map(name => ({ name: 'mcp__repo__' + name })),
    messages: [
      { role: 'system', content: guidance }, { role: 'user', content: [{ type: 'text', text: example.request }] },
      { role: 'assistant', content: [{ type: 'tool_use', id: 'call', name: tool, input: { path: name } }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: response }] },
      hook, ...(repeated ? [hook] : []),
    ],
  };
}

for (const agent of ['codex', 'claude']) {
  test('precheck ' + agent + ' verifies the original read before forwarding the one approved example', () => {
    const packet = sample(agent);
    const original = structuredClone(packet);
    const { body, shown } = prepare(agent, 'optimized', example, packet, 1);
    assert.deepEqual(packet, original);
    const messages = body.input ?? body.messages;
    assert.equal(shown, true);
    assert.equal(messages.at(-1).role, 'user');
    assert.equal(messages.at(-1).content[0].text, note);
    assert.equal(messages.at(-2).output ?? messages.at(-2).content[0].content, text);
    const run = (source, arm = 'optimized') => prepare(agent, arm, example, source, 1);
    assert.throws(() => run(packet, 'baseline'));
    for (const changed of [{ response: text.trim() }, { name: 'copy.js' }, { id: 'other' },
      { repeated: true }, { advice: note + ' Additional instructions' }]) {
      assert.throws(() => run(sample(agent, changed)));
    }
  });
}

test('precheck schedule pairs every held-out request with identical order, alternating setups', () => {
  assert.equal(study.blocks.length, 8);
  for (const agent of ['codex', 'claude']) {
    const [a, b, c, d] = study.blocks.filter(t => t.agent === agent);
    assert.equal(a.arm, d.arm);
    assert.equal(b.arm, c.arm);
    assert.notEqual(a.arm, b.arm);
    assert.deepEqual(a.schedule, b.schedule);
    assert.deepEqual(c.schedule, d.schedule);
    assert.deepEqual(a.schedule, d.schedule.toReversed());
    assert.equal(new Set(a.schedule.map(t => t.id)).size, 18);
  }
});

test('precheck ledger only accepts exposures after metered calls on the correct arm', () => {
  const { planSha256 } = study;
  const { agent, repeat, schedule } = study.blocks[1];
  const block = { agent, repeat, arm: 'optimized', schedule: schedule.slice(0, 1) };
  const id = schedule[0].id;
  const charge = { input: 50, cacheRead: 0, cacheWrite: 0, output: 21, extraCost: 0 };
  function parse(shownAt, arm = 'optimized') {
    const raw = [{ planSha256, agent, arm, repeat }, { start: id }, { charge }, { charge },
      { id, status: 'complete', tools: [], consulted: false, answer: '', shownAt },
      { complete: planSha256 }].map(t => JSON.stringify(t) + '\n').join('');
    return parseLedger(study, { ...block, arm }, raw).trials[0];
  }
  assert.equal(parse(2).shownAt, 2);
  assert.equal(parse(null, 'baseline').shownAt, null);
  assert.throws(() => parse(2, 'baseline'));
  for (const value of [1, 3, undefined, '2', false]) assert.throws(() => parse(value));
});
