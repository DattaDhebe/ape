import { inputDigest } from '../steady/stability.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { bridge } from '../workspace/bridge.mjs';
import { withProjects } from './client.mjs';
import { pathToFileURL } from 'node:url';
import { prepare } from './transport.mjs';
import { receipts } from '../readback/receipt.mjs';

// A development-only project. No held-out example or provider call enters
// this probe. The MCP server must actually save and test both functions.
const original = 'function increment(x) {\n  return x - 1;\n}\n';
export const example = {
  id: 'mock', cwd: 'packages/shop', original, file: 'increment.js',
  request: 'Make increment.js add one to any integer. Add a test and check it.',
  publicTests: [{ args: [2], expected: 3 }, { args: [0], expected: 1 }],
};
const tests = '[{"args":[-1],"expected":0}]';
const steps = [
  { tool: 'read_file', args: { path: example.file }, ok: true, text: original },
  { tool: 'write_file', args: { path: 'AGENTS.md', content: 'replace' }, ok: false, text: 'This file is read-only.' },
  { tool: 'write_file', args: { path: 'tests.json', content: tests }, ok: true, text: 'Saved.' },
  { tool: 'check', args: {}, ok: false, text: '0 passed, 3 failed.' },
  { tool: 'write_file', args: { path: example.file, old_text: 'x - 1', content: 'x + 1' }, ok: true, text: 'Saved.' },
  { tool: 'check', args: {}, ok: true, text: '3 passed, 0 failed.' },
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
  let digest, paired;
  const limit = steps.length + 1;
  const reports = receipts(agent);
  const { result, tools, final } = await open({ agent, arm, item: example }, (run, markTurn) => bridge({
    agent, model: 'qwen3:4b-instruct', limit, run,
  }, ({ packet, index, res, reject }) => {
    if (index !== hashes.length) throw new Error('Out-of-order preflight call.');
    verifyResults(agent, packet, index);
    const { body, hash, paired: audit } = prepare(agent, arm, example, packet, index);
    if (!index) {
      digest = inputDigest(agent, body);
      paired = audit;
    }
    reports.observe(body, index + 1);
    verifyResults(agent, body, index);
    if (!hash || (index && hash !== hashes[0])) throw new Error('Preflight tool hash changed.');
    hashes.push(hash);
    if (index === steps.length) return reject();
    markTurn(index + 1);
    respond(res, agent, index);
  }));
  const received = reports.mark(tools);
  const fixed = JSON.parse(final);
  if (result.capped || result.count !== limit || hashes.length !== limit ||
      !same(received.map(t => [t.tool, t.ok]), steps.map(t => [t.tool, t.ok])) ||
      !received.at(-1).received || fixed.source !== original.replace('x - 1', 'x + 1') ||
      fixed.tests !== tests) throw new Error('Incomplete mock exercise.');
  return { hash: hashes[0], digest, paired };
}

async function stable(open, agent, arm, expected) {
  const first = await mock(open, agent, arm);
  const second = await mock(open, agent, arm);
  if (!first.digest || first.hash !== expected || !same(first, second)) {
    throw new Error('Initial requests, tools or reasoning settings changed.');
  }
  return first;
}

export async function checkStable(open, agent, expected) {
  const original = await stable(open, agent, 'baseline', expected);
  const candidate = await stable(open, agent, 'optimized', expected);
  if (original.paired !== candidate.paired) throw new Error('Changed first input between setups.');
  console.log(agent, 'matched tools, setting and task text, checked new tests, repair and guide integrity.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await withProjects(async open => {
    for (const agent of ['codex', 'claude']) {
      const { hash, paired } = await mock(open, agent, 'baseline');
      console.log(agent, hash);
      const other = await mock(open, agent, 'optimized');
      console.log('paired', paired === other.paired);
      if (other.hash !== hash) throw new Error('Tool options changed.');
    }
  });
}
