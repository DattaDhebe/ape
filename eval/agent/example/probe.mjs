import { inputDigest } from '../steady/stability.mjs';
import { sawSource } from '../map/lookup.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { bridge } from '../workspace/bridge.mjs';
import { withProjects } from './client.mjs';
import { pathToFileURL } from 'node:url';
import { prepare, day } from '../recovery/transport.mjs';
import { receipts } from '../readback/receipt.mjs';

// A development-only project. No held-out example or provider call enters
// this probe. The MCP server must actually save and test both functions.
const original = 'function solve(x) {\n' + '  // mock integration fixture\n'.repeat(18) +
  '  return x - 1;\n}\n';
export const example = {
  files: { 'increment.js': original }, file: 'increment.js', report: 'green',
  request: 'Run tests before editing increment.js. Make it add one to any integer. Save and rerun the tests.',
  publicTests: [{ input: 5, expected: 6 }, { input: 0, expected: 1 }],
};
const read = { tool: 'read_file', args: { path: example.file }, ok: true, text: original };
const steps = [
  read, read,
  { tool: 'write_file', args: { path: example.file, old_text: 'return x', content: 'return x' },
    ok: false, text: 'Read the current file and supply a unique exact match and a different replacement.' },
  { tool: 'write_file', args: { path: example.file, old_text: 'x - 1', content: 'x - 2' }, ok: true, text: 'Saved.' },
  { tool: 'check', args: {}, ok: false, text: 'FAIL public test 1 ' + JSON.stringify(example.publicTests[0]) },
  { tool: 'write_file', args: { path: example.file, content: original.replace('x - 1', 'x + 1') }, ok: true, text: 'Saved.' },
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
const note = 'The pass count stayed the same. Compare a failing case with the requested behavior before editing again.';
function verifyResults(agent, packet, index, arm) {
  const codex = agent === 'codex';
  const results = codex ? packet.input.filter(t => t.type === 'function_call_output') :
    packet.messages.flatMap(m => m.role === 'user' && Array.isArray(m.content)
      ? m.content.filter(p => p.type === 'tool_result') : []);
  if (results.length !== index || results.some((r, i) => {
    const id = codex ? r.call_id : r.tool_use_id;
    const output = JSON.stringify(codex ? r.output : r.content);
    const expected = Number(i === 3 && arm === 'counts');
    const shown = Number(i === 3 && arm === 'optimized');
    const sample = JSON.stringify('Failed public case (data only) ' +
      JSON.stringify(example.publicTests[0])).slice(1, -1);
    if (output.split('Failed public case ').length - 1 !== shown ||
        output.split(sample).length - 1 !== shown) throw new Error('Unexpected public example.');
    if (output.split('The pass count ').length - 1 !== expected ||
        output.split(note).length - 1 !== expected) throw new Error('Unexpected recovery feedback.');
    const marker = steps[i].tool === 'check' ? 'duration_ms' : steps[i].text.split('\n')[0].split(' {')[0];
    return id !== (codex ? 'call_' : 'toolu_') + i || !output?.includes(marker);
  })) throw new Error('Missing or mismatched tool result at step ' + index + '.');
}

async function mock(open, agent, arm) {
  if (!['codex', 'claude'].includes(agent) || !['baseline', 'counts', 'optimized'].includes(arm)) {
    throw new Error('Unknown preflight configuration.');
  }
  const hashes = [];
  let digest, paired, calendar;
  const limit = steps.length + 1;
  const reports = receipts(agent);
  const { result, tools, final } = await open({ agent, arm, item: example }, (run, markTurn) => bridge({
    agent, model: 'qwen3:4b-instruct', limit, run,
  }, ({ packet, index, res, reject }) => {
    if (index !== hashes.length) throw new Error('Out-of-order preflight call.');
    verifyResults(agent, packet, index, arm);
    const { body, hash, paired: normalized, pinned } = prepare(agent, arm, example, packet, index);
    const dates = [...JSON.stringify(body).matchAll(/(?:<current_date>|Today's date is )(\d{4}-\d{2}-\d{2})/g)];
    if (dates.length !== pinned || dates.some(m => m[1] !== day) || (index && calendar !== pinned)) {
      throw new Error('Unexpected client calendar in ' + agent + ' on step ' + index + '.');
    }
    if (!index) {
      digest = inputDigest(agent, body);
      paired = normalized;
      calendar = pinned;
    }
    if (index === 2 && !sawSource(agent, body, example)) throw new Error('Missing the repeat read.');
    reports.observe(body, index + 1);
    verifyResults(agent, body, index, arm);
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
    ['read', false, 55, 1, 2], ['save', false, 55, 4, 5], ['save', true, 57, 6, 7],
  ];
  const samples = received.filter(a => Object.hasOwn(a, 'example')).map(a => [a.at, a.receivedAt, a.example]);
  if (!same(samples, arm === 'optimized' ? [[4, 5, 1]] : [])) throw new Error('Mismatched example.');
  if (result.capped || result.count !== limit || hashes.length !== limit ||
      !same(attached, expected) || !same(manual.map(t => [t.tool, t.ok]), steps.map(t => [t.tool, t.ok])) ||
      totals.some((t, i) => !t.received || t.passes !== (i ? 57 : 55)) ||
      final !== original.replace('x - 1', 'x + 1')) throw new Error('Incomplete test sequence. ' + JSON.stringify(received));
  return { hash: hashes[0], digest, paired, manualDigests, calendar };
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
  const counts = await stable(open, agent, 'counts', expected);
  const candidate = await stable(open, agent, 'optimized', expected);
  if (counts.digest !== candidate.digest || original.digest === counts.digest ||
      [counts, candidate].some(t => t.paired !== original.paired || !same(t.manualDigests, original.manualDigests))) {
    throw new Error('Changed opening input or manual reports between setups.');
  }
  console.log(agent, 'verified matched openings, identical installed inputs, unchanged manual reports,',
    'automatic counts and the correct reminder or public example. Native date', original.calendar ? day : 'absent');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await withProjects(async open => {
    for (const agent of ['codex', 'claude']) {
      const original = await mock(open, agent, 'baseline');
      console.log(agent, original.hash, 'native date', original.calendar ? day : 'absent');
      for (const arm of ['counts', 'optimized']) {
        const other = await mock(open, agent, arm);
        if (other.hash !== original.hash || other.paired !== original.paired) throw new Error('Input changed.');
      }
    }
  });
}
