import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { headroom } from '../../../profiles/headroom.mjs';
import { execute } from './transport.mjs';

// Exercise two successful read-only tool calls, then a scripted error.
// No model is loaded. Each fresh client gets different tool call IDs.
const file = 'packages/elm/preview.js';
const item = { id: 'code-en', file, files: { [file]: 'function solve(x) { return x; }\n' },
  cwd: '', request: 'Read packages/elm/preview.js and explain its purpose.', publicTests: [] };

function respond(res, agent, index, n) {
  if (index === 2) {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end('data: {"type":"error","error":{"message":"invalid tool arguments JSON"}}\n\n');
    return;
  }
  const tool = index ? 'read_file' : 'list_files';
  const args = index ? { path: file } : {};
  const json = JSON.stringify(args);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = { type: 'function_call', name: 'mcp__repo__' + tool,
      id: 'fc_' + n + '_' + index, call_id: 'call_' + n + '_' + index, arguments: json };
    const completed = { id: 'resp_' + n + '_' + index, object: 'response', status: 'completed', output: [item],
      usage: { input_tokens: 75, output_tokens: 8, input_tokens_details: { cached_tokens: 0 } } };
    send('response.created', { response: { ...completed, output: [], status: 'in_progress', usage: null } });
    send('response.output_item.added', { item: { ...item, arguments: '' }, output_index: 0 });
    send('response.function_call_arguments.delta', { delta: json, item_id: item.id, output_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: completed });
  } else {
    send('message_start', { message: { id: 'msg_' + n + '_' + index, type: 'message', role: 'assistant', content: [],
      stop_reason: null, stop_sequence: null, usage: { input_tokens: 75, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: { type: 'tool_use', id: 'toolu_' + n + '_' + index,
      name: 'mcp__repo__' + tool, input: {} } });
    send('content_block_delta', { index: 0, delta: { type: 'input_json_delta', partial_json: json } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'tool_use', stop_sequence: null },
      usage: { input_tokens: 75, cache_read_input_tokens: 0, output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

export async function probe(open, plan) {
  for (const agent of ['codex', 'claude']) {
    const memory = headroom({ approved: true, ceiling: 2048 });
    const settings = { agent, client: plan.agents[agent], runtime: plan.runtime, project: 'e'.repeat(64) };
    try {
      let opening;
      for (const [n, arm] of ['learn', 'learn', 'baseline', 'adaptive'].entries()) {
        const session = memory.session({ ...settings, arm });
        // Use a deterministic clock only for scripted examples. Real study
        // packets retain all tool output, including any timing headers.
        const observer = { finish: session.finish, inspect(body) {
          if (agent !== 'codex') return session.inspect(body);
          const copy = structuredClone(body);
          for (const it of copy.input ?? []) if (it.type === 'function_call_output') {
            it.output = it.output.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, 'Wall time: 1 seconds\nOutput:\n');
          }
          const choice = session.inspect(copy);
          return { ...choice, body: choice.body === copy ? body : { ...body, max_output_tokens: choice.body.max_output_tokens } };
        } };
        const sent = [];
        const server = createServer(async (req, res) => {
          let text = '';
          for await (const part of req.setEncoding('utf8')) text += part;
          const packet = JSON.parse(text);
          const index = sent.push(packet.max_tokens ?? packet.max_output_tokens) - 1;
          respond(res, agent, index, n);
        });
        server.listen(0, '127.0.0.1');
        try {
          await once(server, 'listening');
          const endpoint = 'http://127.0.0.1:' + server.address().port;
          const row = await execute({ agent, plan, open, item, endpoint, observer, log: async () => {} });
          assert.equal(row.failure, 'tool-json');
          assert.equal(row.active, arm === 'adaptive');
          assert.deepEqual(sent, [768, 768, row.active ? 2048 : 768]);
          opening ??= row.opening;
          assert.equal(row.opening, opening);
          if (n === 1) assert.equal(memory.freeze(), 1);
        } finally {
          server.close();
          server.closeAllConnections();
        }
      }
      console.log(agent, 'scripted learning, original and adaptive calls verified.');
    } finally {
      memory.undo();
      assert.equal(memory.freeze(), 0);
    }
  }
}
