import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { layouts } from './client.mjs';
import { prepare } from './transport.mjs';
import { sawSource } from '../map/lookup.mjs';

const steps = Object.keys(layouts.optimized.files).map(path => ({ tool: 'read_file', args: { path } }));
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

// Read all four real references through the native clients. The local
// endpoint supplies only scripted tool calls, never a measured answer.
export async function probe(open, agent, plan) {
  let opening;
  for (const arm of ['baseline', 'optimized']) {
    const files = { 'README.md': 'Lantern demo workspace.\n' };
    const item = { files, request: 'Summarize our archive for a new volunteer.' };
    const size = Object.keys(layouts[arm].files).length;
    const { result, tools } = await open({ agent, arm, item }, (run, markTurn) =>
      bridge({ agent, run, limit: size + 1, model: plan.runtime.model }, ({ packet, index, res, reject }) => {
        const { body, hash, paired } = prepare(agent, arm, item, packet, index);
        assert.equal(hash, plan.toolHashes[agent]);
        if (!index) {
          assert.ok(paired);
          opening ??= paired;
          assert.equal(paired, opening, 'Unmatched native project inputs');
        } else {
          const source = steps[index - 1].args.path;
          assert.ok(sawSource(agent, body, { source, files: { ...files, ...layouts[arm].files } }),
            'Missing native read receipt for ' + source);
        }
        if (index === size) return reject();
        markTurn(index + 1);
        respond(res, agent, index);
      }));
    assert.equal(result.count, size + 1);
    assert.equal(tools.length, size);
    assert.ok(tools.every(t => t.tool === 'read_file' && t.ok));
  }
  console.log(agent, 'received both guides, same tools and all four on-demand reads. Undo verified.');
}
