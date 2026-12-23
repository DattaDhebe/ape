import { isDeepStrictEqual as same } from 'node:util';
import { bridge } from '../workspace/bridge.mjs';
import { match, prepare, setup } from './prepare.mjs';
import { sourceReceipts } from './receipts.mjs';

export const example = {
  files: {
    'public/files.txt': 'Delivery notes\nBlue Tuesday, red Friday.\n',
    'public/desks.txt': 'Seat map\nWest desk.\n',
    'README.md': 'Demo\n', 'config.json': '{}\n',
  },
  source: 'public/files.txt',
  request: 'Using the Delivery notes, what color is on Tuesday?',
};
const steps = [
  { tool: 'read_file', args: { path: 'public/desks.txt' } },
  { tool: 'read_file', args: { path: example.source } },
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

async function probe(open, agent, arm, item, expected) {
  const selected = setup(arm, item);
  const tracking = sourceReceipts(agent, item);
  let first, total = 0;
  const { result, tools } = await open({ ...selected, agent }, (run, markTurn) => bridge({
    agent, model: 'qwen3:4b-instruct', limit: 3, run,
  }, ({ packet, index, res, reject }) => {
    if (index !== total++) throw new Error('Out-of-order probe.');
    const { body, hash, opening } = prepare(agent, selected, item, packet, index);
    if (hash !== expected) throw new Error('Changed tools or reasoning.');
    if (!index) first = opening;
    tracking.observe(body, index + 1);
    if (index === 2) return reject();
    if (tracking.received()) throw new Error('Wrong document received credit.');
    markTurn(index + 1);
    respond(res, agent, index);
  }));
  if (result.capped || result.count !== 3 || total !== 3 ||
      !same(tools.map(t => [t.tool, t.at, t.ok]), [['read_file', 1, true], ['read_file', 2, true]]) ||
      !same(tracking.received(), { tool: 'read_file', turn: 3 })) throw new Error('Probe receipt mismatch.');
  return first;
}

export async function checkStable(open, agent, expected) {
  for (const [request, included] of [[example.request, true],
    ['What color is shown in public/files.txt?', true],
    ['Give me an example question about public/files.txt without opening it.', false]]) {
    const item = { ...example, request };
    const openings = {};
    for (const arm of ['baseline', 'counts', 'optimized']) {
      openings[arm] = await probe(open, agent, arm, item, expected);
    }
    match(openings);
    if (openings.optimized.included !== included) throw new Error('Wrong selection.');
  }
  console.log(agent, 'verified path, title, refusal, unchanged request, distractor and source receipts, undo.');
}
