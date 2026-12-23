import { inputDigest } from '../steady/stability.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { bridge } from '../workspace/bridge.mjs';
import { withProjects } from './client.mjs';
import { pathToFileURL } from 'node:url';
import { prepare } from './prepare.mjs';
import { day } from '../recovery/transport.mjs';
import { receipts } from '../listing/receipt.mjs';

// A development-only project. No held-out example or provider call enters
// this probe. The MCP server must actually save and test both functions.
const original = 'function solve(x) {\n' + '  // local integration fixture\n'.repeat(18) +
  '  return x - 1;\n}\n';
export const example = {
  files: { 'increment.js': original }, file: 'increment.js', report: 'green',
  request: 'Run tests before editing increment.js. Make it add one to any integer. Save and rerun the tests.',
  publicTests: [{ input: 5, expected: 6 }, { input: 0, expected: 1 }],
};
const read = { tool: 'read_file', args: { path: example.file }, ok: true };
const steps = [
  { tool: 'list_files', args: {}, ok: true },
  { tool: 'list_files', args: {}, ok: true },
  read,
  { tool: 'write_file', args: { path: example.file, old_text: 'return x', content: 'return x' },
    ok: false },
  { tool: 'write_file', args: { path: example.file, old_text: 'x - 1', content: 'x - 2' }, ok: true },
  { tool: 'check', args: {}, ok: false },
  { tool: 'write_file', args: { path: example.file, content: original.replace('x - 1', 'x + 1') }, ok: true },
  { tool: 'check', args: {}, ok: true },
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
    reports.observe(body, index + 1);
    if (index === 1 || index === 2) {
      const result = agent === 'codex'
        ? body.input.findLast(m => m.type === 'function_call_output')?.output
        : body.messages.flatMap(m => m.content).findLast(p => p.type === 'tool_result')?.content;
      const text = Array.isArray(result) && result.length === 1 ? result[0].text : result;
      if (typeof text !== 'string' ||
          text.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim() !== example.file) {
        throw new Error('Unexpected file listing.');
      }
    }
    if (!hash || (index && hash !== hashes[0])) throw new Error('Preflight tool hash changed.');
    hashes.push(hash);
    if (index === steps.length) return reject();
    markTurn(index + 1);
    respond(res, agent, index);
  }));
  const manualDigests = tools.filter(a => a.tool === 'check').map(a => a.digest);
  const actions = reports.mark(tools);
  const checks = actions.filter(a => a.tool === 'check');
  const previews = actions.filter(a => a.preview).map(a => [a.preview, a.at, a.receivedAt]);
  if (result.capped || result.count !== limit || hashes.length !== limit ||
      previews.length ||
      !same(actions.map(t => [t.tool, t.ok]), steps.map(t => [t.tool, t.ok])) ||
      !actions[2].source || actions[2].receivedAt !== 4 ||
      checks.some((t, i) => !t.received || t.receivedAt !== t.at + 1 || t.passes !== (i ? 57 : 55)) ||
      final !== original.replace('x - 1', 'x + 1')) throw new Error('Incomplete test sequence.');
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
  if (new Set([counts.digest, candidate.digest, original.digest]).size !== 3 ||
      [counts, candidate].some(t => t.paired !== original.paired || !same(t.manualDigests, original.manualDigests))) {
    throw new Error('Changed opening input or manual reports between setups.');
  }
  console.log(agent, 'verified matched openings, three distinct project rules, unchanged manual reports,',
    'identical listings, read and write tools, and successful undo. Native date', original.calendar ? day : 'absent');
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
