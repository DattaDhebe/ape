import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { localMessage, matchingCheck } from '../eval/agent/finish/delivery.mjs';

const text = 'Tests 2\nPassed 2\nFailed 0';
const digest = createHash('sha256').update(text).digest('hex');
const check = 'mcp__repo__check';

for (const agent of ['codex', 'claude']) {
  const codex = agent === 'codex';
  const body = (...events) => codex ? { input: events } : { messages: events };
  const call = (id, name = check) => codex ? { type: 'function_call', call_id: id, name } :
    { role: 'assistant', content: [{ type: 'tool_use', id, name }] };
  const result = (id, output = text) => codex ? { type: 'function_call_output', call_id: id, output } :
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: output }] };
  const matches = (...events) => matchingCheck(agent, body(...events), digest);

  test(agent + ' checks the final report against the host digest after native formatting', () => {
    const wrapped = codex ? 'Wall time: 0.52 seconds\nOutput:\n' + text + '\n' :
      [{ type: 'text', text: ' ' + text + '\n' }];
    const history = [call('a'), result('a', '1 failed'), call('b', 'mcp__repo__write_file'), result('b', 'Saved.')];
    assert.equal(matches(call('c'), result('c')), true);
    assert.equal(matches(...history, call('c'), result('c', wrapped)), true);
    assert.equal(matches(...history, call('c'), result('c', text + '\nExtra text')), false);
    assert.equal(matchingCheck(agent, body(call('c'), result('c')), undefined), false);
    assert.equal(matches(call('c'), result('c'), ...history), false);
  });

  test(agent + ' rejects quoted, ambiguous, stale and unrelated tool results', () => {
    const quote = { role: 'user', content: JSON.stringify(body(call('a'), result('a'))) };
    for (const events of [
      [], [quote], [quote, result('a')], [call('a'), result('a'), quote],
      [call('a'), result('b')], [call(' '), result(' ')], [call(1), result(1)],
      [call('a'), call('a'), result('a')], [result('a'), call('a'), result('a')],
      [call('a', 'mcp__repo__read_file'), result('a')], [call('a', check + '_copy'), result('a')],
      [call('a'), result('a', [{ type: 'text', text }, { type: 'text', text: '' }])],
    ]) assert.equal(matches(...events), false);
  });

  test(agent + ' requires the expected roles and a successful result', () => {
    const bad = result('a');
    if (codex) bad.status = 'incomplete';
    else bad.content[0].is_error = true;
    assert.equal(matches(call('a'), bad), false);
    assert.equal(matches({ ...call('a'), role: 'user' }, result('a')), false);
    assert.equal(matches(call('a'), { ...result('a'), role: 'assistant' }), false);
  });

  test(agent + ' streams a single exact local receipt and reports zero inference tokens', () => {
    let wire = '', ended = 0;
    const reply = 'Host · before 1 failed\nManual · after 2 passed';
    localMessage({
      writeHead(status, headers) {
        assert.equal(status, 200);
        assert.equal(headers['content-type'], 'text/event-stream');
      },
      write(chunk) { wire += chunk; },
      end() { ended++; },
    }, agent, reply, 'local');
    assert.equal(ended, 1);
    const events = wire.trimEnd().split('\n\n').map(frame => {
      const [name, line] = frame.split('\n');
      const event = JSON.parse(line.slice('data: '.length));
      assert.equal(name, 'event: ' + event.type);
      return event;
    });
    const deltas = events.filter(e => e.type === (codex ? 'response.output_text.delta' : 'content_block_delta'));
    assert.deepEqual(deltas.map(e => codex ? e.delta : e.delta.text), [reply]);
    assert.equal(events.at(-1).type, codex ? 'response.completed' : 'message_stop');
    if (codex) {
      const final = events.at(-1).response;
      assert.equal(final.output[0].content[0].text, reply);
      assert.equal(final.usage.input_tokens + final.usage.output_tokens + final.usage.total_tokens, 0);
    } else {
      assert.equal(events[0].message.usage.input_tokens, 0);
      assert.equal(events.at(-2).usage.output_tokens, 0);
      assert.equal(events.at(-2).delta.stop_reason, 'end_turn');
    }
  });
}
