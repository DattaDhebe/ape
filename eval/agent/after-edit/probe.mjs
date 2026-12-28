import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from './context.mjs';
import { parse } from '../finish/transport.mjs';
import { localMessage } from '../finish/delivery.mjs';
import { receipts } from '../listing/receipt.mjs';
import { inputDigest } from '../steady/stability.mjs';

// A single development function, disjoint from the fifteen held-out tasks.
export const example = {
  request: 'Correct double.js so the counter doubles each number. Check before and after saving.',
  files: { 'double.js': 'function solve(x) { return x + 2; }' },
  file: 'double.js', publicTests: [{ input: 0, expected: 0 }, { input: 2, expected: 4 }],
  extraTests: [{ input: -2, expected: -4 }, { input: 3, expected: 6 }, { input: 15, expected: 30 }],
};
const fixed = 'function solve(x) { return 2 * x; }';
const steps = [
  { tool: 'check', args: {} },
  { tool: 'write_file', args: { path: example.file, content: 'malformed' } },
  { tool: 'write_file', args: { path: example.file, content: 'function solve(x) { return x + x; }' } },
  { tool: 'write_file', args: { path: example.file, content: fixed } },
  { tool: 'check', args: {} },
];

function respond(res, agent, index) {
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

export async function checkStable(open, agent, expected) {
  const model = 'qwen3:4b-instruct';
  let base;
  for (const arm of ['baseline', 'counts', 'optimized']) {
    const reports = receipts(agent);
    const { result, tools, final } = await open({ agent, arm, item: example }, (run, markTurn) =>
      bridge({ agent, model, limit: steps.length + 1, run }, async ({ packet, index, res }) => {
        const { body, hash, shown } = prepare(agent, arm, example, packet, index);
        assert.equal(shown, arm !== 'baseline' && index > 2 ? Math.min(index - 2, 2) : 0);
        assert.equal(hash, expected);
        if (!index) {
          if (arm === 'baseline') base = inputDigest(agent, body);
          assert.equal(inputDigest(agent, body), base);
        }
        reports.observe(body, index + 1);
        if (index === steps.length) return localMessage(res, agent, 'Probe completed.', model);
        markTurn(index + 1);
        return respond(res, agent, index);
      }));
    assert.equal(result.count, steps.length + 1);
    assert.equal(final, fixed);
    // The scripted tool replies each advertise 75 input and 8 output
    // tokens. Reconcile only those placeholders, never bill the probe.
    const mock = steps.map(() => ({ input: 75, output: 8, cacheRead: 0, cacheWrite: 0 }));
    assert.equal(parse(agent, result, mock).answer, 'Probe completed.');
    const actions = reports.mark(tools);
    assert.deepEqual(actions.map(a => [a.tool, a.at, a.ok]), [
      ['check', 1, false], ['write_file', 2, false], ['write_file', 3, true], ['write_file', 4, true], ['check', 5, true],
    ]);
    const before = actions[0], after = actions.at(-1);
    assert.ok(before.received && before.receivedAt === 2 && after.received && after.receivedAt === 6);
    assert.equal(before.extra, arm !== 'optimized');
    assert.equal(before.passes, before.extra ? 5 : 3);
    assert.equal(after.extra, true);
    assert.equal(after.passes, 9);
  }
  console.log(agent, 'identical openings, no reminder on failure, one reminder after each of two saves only in enabled setups, test reports delivered.');
}
