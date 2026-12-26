import { inputDigest } from '../steady/stability.mjs';
import { sawSource } from '../map/lookup.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../recovery/transport.mjs';
import { receipts } from '../readback/receipt.mjs';
import assert from 'node:assert/strict';
import { formatProof } from '../../../profiles/repair-proof.mjs';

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
const actions = [
  { tool: 'list_files', args: {}, ok: true, text: example.file }, read,
  { tool: 'write_file', args: { path: example.file, old_text: 'return x', content: 'return x' },
    ok: false, text: 'Read the current file and supply a unique exact match and a different replacement.' },
  { tool: 'write_file', args: { path: example.file, old_text: 'x ? x + 1 : -1', content: 'x ? x + 1 : -2' }, ok: true, text: 'Saved.' },
  { tool: 'check', args: {}, ok: false, text: 'FAIL public test 2 ' + JSON.stringify(example.publicTests[1]) },
  { tool: 'write_file', args: { path: example.file, content: original.replace('x ? x + 1 : -1', 'x + 1') }, ok: true, text: 'Saved.' },
  { tool: 'check', args: {}, ok: true, text: 'PASS 2 public tests.' },
];

function respond(res, agent, index, steps) {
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
function verifyResults(agent, packet, index, steps) {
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

// Exercise both the no-manual-check path and the already-tested path. The
// scripted provider rejects the last request. Only this preflight simulates
// a completed turn to test actual finalization and the counts it returns.
async function mock(open, agent, arm, manual, expected) {
  const steps = manual ? [actions[0], actions[1], actions[2], actions[4], actions[5], actions[6]] :
    [actions[0], actions[1], actions[2], actions[3], actions[5]];
  const reports = receipts(agent);
  const hashes = [];
  const { result, tools, final, proof, host } = await open({
    agent, arm, item: example, completed: cli => cli.count === steps.length + 1 && !cli.capped,
  }, (run, markTurn) => bridge({
    agent, model: 'qwen3:4b-instruct', limit: steps.length + 1, run,
  }, ({ packet, index, res, reject }) => {
    assert.equal(index, hashes.length);
    const { body, hash } = prepare(agent, 'baseline', example, packet, index);
    assert.equal(hash, expected);
    verifyResults(agent, body, index, steps);
    if (index === 2) assert.ok(sawSource(agent, body, example));
    // Normalize client timing only on the audit copy. Meter actual requests.
    if (!index) hashes.push(inputDigest(agent, body));
    else {
      const history = agent === 'codex' ? body.input.filter(t => t.type === 'function_call_output')
        .map(t => t.output.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '')) :
        body.messages.flatMap(m => Array.isArray(m.content) ?
          m.content.filter(t => t.type === 'tool_result').map(t => t.content) : []);
      hashes.push(JSON.stringify(history));
    }
    reports.observe(body, index + 1);
    if (index === steps.length) return reject();
    markTurn(index + 1);
    respond(res, agent, index, steps);
  }));
  assert.equal(result.count, steps.length + 1);
  assert.deepEqual(tools.map(t => [t.tool, t.ok]), steps.map(t => [t.tool, t.ok]));
  assert.equal(final, original.replace('x ? x + 1 : -1', 'x + 1'));
  assert.ok(reports.mark(tools).filter(t => t.tool === 'check').every(t => t.received));
  const automatic = !manual && arm === 'optimized';
  assert.deepEqual(host.map(a => [a.stage, a.position, a.counts.passed]),
    automatic ? [['before', 3, 56], ['after', steps.length, 57]] : []);
  if (automatic || manual) {
    const { before, after } = proof;
    assert.equal(before.origin, manual ? 'manual' : 'host');
    assert.equal(after.origin, before.origin);
    assert.equal(before.counts.failed, 1);
    assert.equal(after.counts.passed, 57);
    assert.ok(proof.text && proof.text === formatProof(before, after));
  } else assert.equal(proof, null);
  return hashes;
}

export async function checkStable(open, agent, expected) {
  for (const manual of [false, true]) {
    const baseline = await mock(open, agent, 'baseline', manual, expected);
    const candidate = await mock(open, agent, 'optimized', manual, expected);
    assert.ok(same(baseline, candidate), 'Agent-visible scripted sequence changed at ' +
      baseline.findIndex((v, i) => v !== candidate[i]));
  }
  console.log(agent, 'matched opening and tool contents, two missing checks supplied and no manual checks repeated.');
}
