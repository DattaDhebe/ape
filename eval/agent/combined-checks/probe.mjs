import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../grounded/prepare.mjs';
import { parse } from '../finish/transport.mjs';
import { localMessage } from '../finish/delivery.mjs';
import { receipts } from '../readback/receipt.mjs';


import { example } from '../patch-search/probe.mjs';
const fixed = 'function solve(x) { return x.n >= 10; }';
const steps = [
  { tool: 'read_file', args: { path: example.file } },
  { tool: 'read_file', args: { path: example.file } },
  { tool: 'check', args: {} },
  { tool: 'write_file', args: { path: example.file, content: example.files[example.file] } },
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
  let before;
  for (const arm of ['baseline', 'save', 'both']) {
    const reports = receipts(agent);
    const { result, tools, final } = await open({ agent, arm, item: example }, (run, markTurn) =>
      bridge({ agent, model, limit: steps.length + 1, run }, async ({ packet, index, res }) => {
        const { body, hash, paired } = prepare(agent, 'baseline', example, packet, index);
        assert.equal(hash, expected);
        if (!index) {
          if (arm === 'baseline') before = paired;
          assert.ok(before && paired === before);
        }
        const count = text => JSON.stringify(body).split(text).length - 1;
        assert.equal(count('Project tests before editing: 7/9 passed, 2 failed.'), Number(arm === 'both' && index > 0));
        assert.equal(count('Project tests on this save passed (9/9).'), Number(arm !== 'baseline' && index > 4));
        reports.observe(body, index + 1);
        if (index === steps.length) return localMessage(res, agent, 'Probe completed.', model);
        markTurn(index + 1);
        return respond(res, agent, index);
      }));
    assert.equal(result.count, steps.length + 1);
    assert.equal(final, fixed);
    const mock = steps.map(() => ({ input: 75, output: 8, cacheRead: 0, cacheWrite: 0 }));
    assert.equal(parse(agent, result, mock).answer, 'Probe completed.');
    const actions = reports.mark(tools);
    assert.deepEqual(actions.filter(a => !a.via).map(a => [a.tool, a.at, a.ok]), [
      ['read_file', 1, true], ['read_file', 2, true], ['check', 3, false], ['write_file', 4, true],
      ['write_file', 5, true], ['check', 6, true],
    ]);
    const reportsSeen = actions.filter(a => a.tool === 'check' && a.received);
    assert.deepEqual(reportsSeen.map(a => [a.at, a.passes, a.receivedAt]), [
      ...(arm === 'both' ? [[1,7,2]] : []), [3,7,4], ...(arm === 'baseline' ? [] : [[5,9,6]]), [6,9,7],
    ]);
    assert.equal(actions.filter(a => a.at === 4 && a.bytes === 6).length, 1);
    assert.equal(actions.filter(a => a.hiddenPasses === 7 && !a.received).length, Number(arm !== 'baseline'));
  }
  console.log(agent, 'matched openings, first read, failed save unchanged, passing receipt, manual checks.');
}
