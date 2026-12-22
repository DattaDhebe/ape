import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../compact/transport.mjs';
import { withProjects } from '../suite/client.mjs';
import { guidance } from '../workspace/client.mjs';

const user = 'Fix increment.js to add one for each integer. Save the fix and run the tests.';
const file = 'increment.js';
const original = 'function solve(x) { return x - 1; }';
const updated = 'function solve(x) { return x + 1; }';
const item = { request: user, file, files: { [file]: original },
  publicTests: [{ input: 5, expected: 6 }, { input: 0, expected: 1 }] };
const steps = [
  { tool: 'read_file', args: { path: file } },
  { tool: 'write_file', args: { path: file, content: updated } },
  { tool: 'check', args: {} },
];

// Simulate only the three native tool requests against a disposable fixture.
// No model output or user project ever enters this diagnostic.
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

export const markers = { project: guidance, task: user, read: original, write: 'Saved.', check: 'duration_ms' };

export async function capture(agent, plan) {
  const bodies = [];
  await withProjects(async open => {
    const { result, tools, final } = await open({ agent, arm: 'baseline', item }, run => bridge({
      agent, model: plan.runtime.model, limit: steps.length + 1, run,
    }, ({ packet, index, res, reject }) => {
      const { body, hash } = prepare(agent, 'baseline', item, packet, index);
      if (hash !== plan.toolHashes[agent] || index !== bodies.length) throw new Error('Unexpected client settings.');
      bodies.push(body);
      if (index === steps.length) return reject();
      respond(res, agent, index);
    }));
    if (result.capped || bodies.length !== 4 || tools.length !== 3 ||
        tools.some((t, i) => t.tool !== steps[i].tool || !t.ok) || final !== updated) {
      throw new Error('Incomplete native probe.');
    }
  });
  return bodies;
}
