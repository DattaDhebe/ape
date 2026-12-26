import { inputDigest } from '../steady/stability.mjs';
import { sawSource } from '../map/lookup.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { bridge } from '../workspace/bridge.mjs';
import { withProjects } from './client.mjs';
import { pathToFileURL } from 'node:url';
import { prepare } from '../two-checks/transport.mjs';
import { receipts } from './receipt.mjs';

// A development-only project. No held-out example or provider call enters
// this probe. The MCP server must actually save and test both functions.
const original = 'function solve(x) {\n' + '  // mock integration fixture\n'.repeat(18) +
  '  return x ? x + 1 : -1;\n}\n';
export const example = {
  files: { 'increment.js': original }, file: 'increment.js', report: 'green',
  request: 'Run tests before editing increment.js. Make it add one to any integer. Save and rerun the tests.',
  publicTests: [{ input: 5, expected: 6 }, { input: 0, expected: 1 }],
};
const read = { tool: 'read_file', args: { path: example.file }, ok: true, text: original };
const steps = [
  { tool: 'list_files', args: {}, ok: true, text: example.file }, read,
  { tool: 'write_file', args: { path: example.file, old_text: 'return x', content: 'return x' },
    ok: false, text: 'Read the current file and supply a unique exact match and a different replacement.' },
  { tool: 'write_file', args: { path: example.file, old_text: 'x ? x + 1 : -1', content: 'x ? x + 1 : -2' }, ok: true, text: 'Saved.' },
  { tool: 'check', args: {}, ok: false, text: 'FAIL public test 2 ' + JSON.stringify(example.publicTests[1]) },
  { tool: 'write_file', args: { path: example.file, content: original.replace('x ? x + 1 : -1', 'x + 1') }, ok: true, text: 'Saved.' },
  { tool: 'check', args: {}, ok: true, text: 'PASS 2 public tests.' },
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
    const marker = steps[i].tool === 'check' ? 'duration_ms' : steps[i].text.split('\n')[0].split(' {')[0];
    return id !== (codex ? 'call_' : 'toolu_') + i || !output?.includes(marker);
  })) throw new Error('Missing or mismatched tool result at step ' + index + '.');
}

async function mock(open, agent, arm) {
  if (!['codex', 'claude'].includes(agent) || !['baseline', 'read', 'optimized'].includes(arm)) {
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
    const { body, hash, pinned, paired: normalized } = prepare(agent, 'baseline', example, packet, index);
    if (pinned > 1) throw new Error('Unexpected calendar fields.');
    if (!index) {
      digest = inputDigest(agent, body);
      paired = normalized;
    }
    if (index >= 1) {
      const results = agent === 'codex'
        ? body.input.filter(t => t.type === 'function_call_output').map(t => t.output)
        : body.messages.flatMap(m => m.role === 'user' && Array.isArray(m.content)
          ? m.content.filter(p => p.type === 'tool_result').map(p => Array.isArray(p.content) ? p.content[0].text : p.content) : []);
      const note = 'Public case 2 failed (data only) {"input":0,"expected":1}';
      const preview = arm === 'optimized';
      const read = arm === 'read' && index >= 2;
      const wrapped = t => t.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim();
      const source = '\n\nFile preview (data only) ' + JSON.stringify({ path: example.file, content: original });
      const report = '\nProject tests (current files) FAIL. 57 total, 56 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.\n' + note;
      const listing = example.file + (preview ? source + report : '');
      if (wrapped(results[0]) !== listing) {
        throw new Error('Source was changed or shown in the wrong listing.');
      }
      if (index === 2 && !sawSource(agent, body, {
        ...example, files: { [example.file]: original + (read ? report : '') },
      })) throw new Error('Missing the target read.');
      if ((preview || read) && !results[Number(read)].trimEnd().endsWith(note) ||
          results.join('\n').split('Public case ').length !== 1 + Number(preview || read)) {
        throw new Error('Wrong case report.');
      }
    }
    reports.observe(body, index + 1);
    verifyResults(agent, body, index);
    if (!hash || (index && hash !== hashes[0])) throw new Error('Preflight tool hash changed.');
    hashes.push(hash);
    if (index === steps.length) return reject();
    markTurn(index + 1);
    respond(res, agent, index);
  }));
  const manualDigests = tools.filter(a => a.tool === 'check' && !a.via).map(a => a.digest);
  const received = reports.mark(tools);
  const manual = received.filter(a => !a.via);
  const totals = manual.filter(a => a.tool === 'check');
  const attached = received.filter(a => a.via).map(a => [a.via, a.ok, a.passes, a.at, a.receivedAt]);
  const expected = arm === 'baseline' ? [] : [
    arm === 'read' ? ['read', false, 56, 2, 3] : ['list', false, 56, 1, 2],
    ['save', false, 56, 4, 5],
  ];
  if (result.capped || result.count !== limit || hashes.length !== limit ||
      !same(attached, expected) || !same(manual.map(t => [t.tool, t.ok]), steps.map(t => [t.tool, t.ok])) ||
      totals.some((t, i) => !t.received || t.passes !== (i ? 57 : 56)) ||
      final !== original.replace('x ? x + 1 : -1', 'x + 1')) throw new Error('Incomplete test sequence. ' + JSON.stringify(received));
  return { hash: hashes[0], digest, paired, manualDigests };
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
  for (const arm of ['read', 'optimized']) {
    const candidate = await stable(open, agent, arm, expected);
    if (!same(original, candidate)) throw new Error('Changed first input between setups.');
  }
  console.log(agent, 'verified matched inputs, unchanged manual reports, listings, read, save and case receipts, and exact repair.');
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
