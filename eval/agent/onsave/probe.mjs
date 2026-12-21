import { inputDigest } from '../steady/stability.mjs';
import { sawSource } from '../map/lookup.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { bridge } from '../workspace/bridge.mjs';
import { withProjects } from './client.mjs';
import { pathToFileURL } from 'node:url';
import { prepare, matchReceipts } from './transport.mjs';

// A development-only project. No held-out example or provider call enters
// this probe. The MCP server must actually save and test both functions.
const original = 'function solve(x) {\n' + '  // mock integration fixture\n'.repeat(18) +
  '  return x - 1;\n}\n';
export const example = {
  files: { 'increment.js': original }, file: 'increment.js',
  request: 'Fix increment.js to add one to every integer. Save it and run tests.',
  publicTests: [{ input: 5, expected: 6 }, { input: 0, expected: 1 }],
};
const read = { tool: 'read_file', args: { path: example.file }, ok: true, text: original };
const pass = 'PASS 2 public tests.';
const fail = 'FAIL public test 1 ' + JSON.stringify(example.publicTests[0]);
const save = (content, checked) => ({ tool: 'write_file', args: { path: example.file, content },
  ok: !!checked, text: checked ? 'Saved.' : 'Supply one complete function solve without Markdown.', checked });
const steps = [
  read, save('incomplete'),
  { tool: 'check', args: {}, ok: false, text: fail },
  save(original.replace('x - 1', 'x + 2'), 'fail'),
  save(original.replace('x - 1', 'x + 1'), 'pass'),
  { tool: 'check', args: {}, ok: true, text: pass },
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

// Only a matched tool result can demonstrate delivery. A string elsewhere
// in a prompt or in a tool argument cannot satisfy the check.
function verifyResults(agent, packet, index) {
  const codex = agent === 'codex';
  const results = codex ? packet.input.filter(t => t.type === 'function_call_output') :
    packet.messages.flatMap(m => m.role === 'user' && Array.isArray(m.content)
      ? m.content.filter(p => p.type === 'tool_result') : []);
  if (results.length !== index || results.some((r, i) => {
    const id = codex ? r.call_id : r.tool_use_id;
    const output = JSON.stringify(codex ? r.output : r.content);
    const marker = steps[i].text.split('\n')[0].split(' {')[0];
    return id !== (codex ? 'call_' : 'toolu_') + i || !output?.includes(marker);
  })) throw new Error('Missing or mismatched tool result at step ' + index + '.');
}

async function mock(open, agent, arm) {
  if (!['codex', 'claude'].includes(agent) || !['baseline', 'optimized'].includes(arm)) {
    throw new Error('Unknown preflight configuration.');
  }
  const hashes = [];
  let digest;
  const limit = steps.length + 1;
  const { result, tools, final } = await open({ agent, arm, item: example }, run => bridge({
    agent, model: 'qwen3:4b-instruct', limit, run,
  }, ({ packet, index, res, reject }) => {
    if (index !== hashes.length) throw new Error('Out-of-order preflight call.');
    verifyResults(agent, packet, index);
    const { body, hash, feedback } = prepare(agent, arm, example, packet, index);
    const expected = arm === 'optimized' ? steps.slice(0, index).map(s => s.checked).filter(Boolean) : [];
    if (!same(feedback, expected)) throw new Error('Missing or unexpected receipt at step ' + index);
    if (!index) digest = inputDigest(agent, body);
    if (index === 2 && !sawSource(agent, body, example)) throw new Error('Missing the source.');
    verifyResults(agent, body, index);
    if (!hash || (index && hash !== hashes[0])) throw new Error('Preflight tool hash changed.');
    hashes.push(hash);
    if (index === steps.length) return reject();
    respond(res, agent, index);
  }));
  const automatic = arm === 'optimized';
  const expected = steps.map(({ tool, ok, text, checked }) => {
    const suffix = automatic && checked ? '\n' + (checked === 'pass' ? pass : fail) : '';
    return { tool, ok, bytes: Buffer.byteLength(text + suffix),
      ...(suffix ? { checked, received: true } : {}) };
  });
  matchReceipts(tools, automatic ? ['fail', 'pass'] : [], true);
  if (result.capped || result.count !== limit || hashes.length !== limit || !same(tools, expected) ||
      final !== original.replace('x - 1', 'x + 1')) throw new Error('Incomplete repair and check sequence.');
  return { hash: hashes[0], digest };
}

async function stable(open, agent, arm, expected) {
  const first = await mock(open, agent, arm);
  const second = await mock(open, agent, arm);
  if (!first.digest || first.hash !== expected || !same(first, second)) {
    throw new Error('Initial requests, tools or reasoning settings changed.');
  }
  return first.digest;
}

export async function checkStable(open, agent, expected) {
  const original = await stable(open, agent, 'baseline', expected);
  const candidate = await stable(open, agent, 'optimized', expected);
  if (original !== candidate) throw new Error('Changed first input between setups.');
  console.log(agent, 'matched four initial requests, verified read, rejected edit and failing and passing tests on disk with and without automatic checks.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await withProjects(async open => {
    for (const agent of ['codex', 'claude']) {
      const { hash } = await mock(open, agent, 'baseline');
      console.log(agent, hash);
      const other = await mock(open, agent, 'optimized');
      if (other.hash !== hash) throw new Error('Tool options changed.');
    }
  });
}
