import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../grounded/prepare.mjs';
import { parse } from '../finish/transport.mjs';
import { localMessage } from '../finish/delivery.mjs';
import { receipts } from './receipt.mjs';


import { example } from '../patch-search/probe.mjs';
const fixed = 'function solve(x) { return x.n >= 10; }';
const sequence = [
  { tool: 'read_file', args: { path: example.file } },
  { tool: 'read_file', args: { path: example.file } },
  { tool: 'check', args: {} },
  { tool: 'write_file', args: { path: example.file, content: example.files[example.file] } },
  { tool: 'check', args: {} },
  { tool: 'write_file', args: { path: example.file, content: fixed } },
  { tool: 'check', args: {} },
];

function respond(res, agent, index, steps, reports) {
  let stream = '';
  const { tool, args } = steps[index];
  const json = JSON.stringify(args);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    stream += 'event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n';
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
  reports.release(index+1, stream);
  res.end(stream);
}

export async function checkStable(open, agent, expected) {
  const model = 'qwen3:4b-instruct';
  let before;
  for (const [arm,steps] of [['baseline', sequence], ['observed', sequence], ['observed', [sequence[0],sequence[5],sequence[6]]]]) {
    const active = arm === 'observed' && steps === sequence;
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
        assert.equal(count('Project tests on this save passed (9/9).'), Number(active && index > 5));
        const proofs = reports.observe(body, index+1);
        if (index === steps.length) return localMessage(res, agent, 'Probe completed.', model);
        markTurn(index + 1, proofs);
        return respond(res, agent, index, steps, reports);
      }));
    assert.equal(result.count, steps.length + 1);
    assert.equal(final, fixed);
    const mock = steps.map(() => ({ input: 75, output: 8, cacheRead: 0, cacheWrite: 0 }));
    assert.equal(parse(agent, result, mock).answer, 'Probe completed.');
    const actions = reports.mark(tools);
    assert.deepEqual(actions.filter(a => !a.via).map(a => [a.tool, a.at]),steps.map((s,i) => [s.tool,i+1]));
    const seen = actions.filter(a => a.tool === 'check' && a.received);
    const expectedReports = steps === sequence ?
      [[3,7,4],[5,7,6],...(active ? [[6,9,7]] : []),[7,9,8]] : [[3,9,4]];
    assert.deepEqual(seen.map(a => [a.at,a.passes,a.receivedAt]),expectedReports);
    assert.equal(actions.filter(a => a.hiddenPasses === 7 && !a.received).length,Number(active));
    assert.equal(actions.filter(a => a.via === 'save').length,Number(active)*2);
    if (steps === sequence) {
      const failures = tools.filter(t => t.passes === 7);
      assert.ok(failures[0].digest && failures[0].digest === failures[1].digest);
    }
  }
  console.log(agent, 'matched openings, distinct repeated reports, observed passing save and no-check fallback.');
}
