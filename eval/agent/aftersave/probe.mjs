import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../recovery/transport.mjs';
import { parse } from '../finish/transport.mjs';
import { localMessage } from '../finish/delivery.mjs';

// Same local protocol as ../boundary/probe.mjs, with an independent
// development example. No provider receives a real prompt during this check.
function respond(res, agent, index, steps) {
  const { tool, args } = steps[index];
  const json = JSON.stringify(args);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = { type: 'function_call', name: tool, namespace: 'mcp__repo',
      id: 'fc_' + index, call_id: 'call_' + index, arguments: json };
    const completed = { id: 'resp_' + index, object: 'response', status: 'completed', output: [item],
      usage: { input_tokens: 75, output_tokens: 8, total_tokens: 83, input_tokens_details: { cached_tokens: 0 } } };
    send('response.created', { response: { ...completed, output: [], status: 'in_progress', usage: null } });
    send('response.output_item.added', { item: { ...item, arguments: '' }, output_index: 0 });
    send('response.function_call_arguments.delta', { delta: json, item_id: item.id, output_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: completed });
  } else {
    send('message_start', { message: { id: 'msg_' + index, type: 'message', role: 'assistant', content: [],
      stop_reason: null, stop_sequence: null, usage: { input_tokens: 75, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: { type: 'tool_use', id: 'toolu_' + index,
      name: 'mcp__repo__' + tool, input: {} } });
    send('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: json } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

const file = 'threshold.js', source = 'function solve(x) { return x > 10; }';
export const example = {
  files: { [file]: source }, file, report: 'focus', countsOnly: true, language: 'en',
  regressions: [11, 0, 15, 8].map(input => ({ input, expected: input >= 10 })),
  request: 'Fix threshold.js so 10 qualifies. Run the tests. Counts are enough.',
  publicTests: [{ input: 10, expected: true }, { input: 9, expected: false }],
};
const fixed = source.replace('>', '>=');
const model = 'qwen3:4b-instruct';

export async function checkStable(open, agent, expected) {
  let opening;
  for (const [arm, consent, content, stages] of [
    ['baseline', true, fixed, 0], ['optimized', true, fixed, 2],
    ['optimized', false, fixed, 0], ['optimized', true, source.replace('>', '==='), 2],
    ['optimized', true, source.replace('10', '20'), 1],
  ]) {
    const steps = [
      { tool: 'read_file', args: { path: file } },
      { tool: 'write_file', args: { path: file, content } },
      { tool: 'check', args: {} },
    ];
    const item = consent ? example : { ...example, countsOnly: false, request: example.request + ' Also explain the fix.' };
    const enabled = arm === 'optimized' && consent && content === fixed;
    const charges = steps.map(() => ({ input: 75, output: 8, cacheRead: 0, cacheWrite: 0 }));
    let local = null;
    const { result, tools, final, proof, host } = await open({ agent, arm, item }, (run, markTurn, ready) => bridge({
      agent, model, limit: steps.length + 1, run,
    }, async ({ packet, index, res }) => {
      const { body, hash, paired } = prepare(agent, 'baseline', item, packet, index);
      assert.equal(hash, expected);
      if (!index && consent) {
        if (arm === 'baseline') opening = paired;
        else assert.equal(paired, opening);
      }
      const text = await ready(body, index);
      if (text || index === steps.length) {
        local = text;
        return localMessage(res, agent, text ?? 'Mock continuation.', model);
      }
      markTurn(index + 1);
      respond(res, agent, index, steps);
    }));
    assert.equal(!!local, enabled, 'Unexpected local response for ' + agent + ' ' + arm);
    assert.equal(result.count, enabled ? 3 : 4);
    const response = parse(agent, result, charges.slice(0, enabled ? 2 : 3));
    assert.equal(response.status, 'complete');
    assert.equal(response.answer, local ?? 'Mock continuation.');
    assert.equal(tools.length, enabled ? 2 : 3);
    assert.ok(tools.slice(0, 2).every(t => t.ok));
    if (!enabled) assert.equal(tools[2].ok, stages !== 1);
    assert.equal(final, content);
    assert.equal(proof?.text ?? null, local);
    assert.equal(host.length, stages);
    if (stages === 2) assert.equal(host[1].counts.failed === 0, enabled);
  }
  console.log(agent, 'matched openings, normal exit, stable metering, one authorized local reply and four fallbacks.');
}
