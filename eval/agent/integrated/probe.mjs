import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { sha256 } from '../../run.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { sawSource } from '../map/lookup.mjs';
import { guidance, rule } from '../workspace/client.mjs';
import { formatProof } from '../../../profiles/repair-proof.mjs';
import { execute } from './transport.mjs';

// A development-only project and scripted loopback provider. Exercise the
// full transport, native clients, real saves and checks without inference.
const model = 'qwen3:4b-instruct';
const reply = 'Saved the increment fix.';
const original = 'function solve(x) {\n' + '  // mock integration fixture\n'.repeat(18) +
  '  return x ? x + 1 : -1;\n}\n';
export const example = {
  id: 'practice', files: { 'increment.js': original }, file: 'increment.js', report: 'green',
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

function respond(res, agent, index, step) {
  const name = step && 'mcp__repo__' + step.tool;
  const json = JSON.stringify(step?.args);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = step ? { type: 'function_call', name, id: 'fc_' + index,
      call_id: 'call_' + index, arguments: json } : { type: 'message', role: 'assistant',
      id: 'msg_' + index, content: [{ type: 'output_text', text: reply, annotations: [] }] };
    const completed = { id: 'resp_' + index, object: 'response', status: 'completed', output: [item],
      usage: { input_tokens: 75, output_tokens: 8, total_tokens: 83, input_tokens_details: { cached_tokens: 0 } } };
    send('response.created', { response: { ...completed, output: [], status: 'in_progress', usage: null } });
    send('response.output_item.added', { output_index: 0,
      item: step ? { ...item, arguments: '' } : { ...item, content: [] } });
    if (step) send('response.function_call_arguments.delta', { delta: json, item_id: item.id, output_index: 0 });
    else send('response.output_text.delta', { delta: reply, item_id: item.id, output_index: 0, content_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: completed });
  } else {
    send('message_start', { message: { model, id: 'msg_' + index, type: 'message', role: 'assistant', content: [],
      stop_reason: null, stop_sequence: null, usage: { input_tokens: 75, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: step ? { type: 'tool_use', id: 'toolu_' + index,
      name, input: {} } : { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: step ? { type: 'input_json_delta', partial_json: json } :
      { type: 'text_delta', text: reply } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: step ? 'tool_use' : 'end_turn', stop_sequence: null },
      usage: { input_tokens: 75, cache_read_input_tokens: 0, output_tokens: 8 } });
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
  // Ignore native timing only in the audit copy of tool results.
  return sha256(JSON.stringify(results.map(r => codex ?
    r.output.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '') : r.content)));
}

// The provider receives the exact request that would be billed. Check both
// the unmodified opening and the in-memory comparison hash supplied by execute.
async function mock(open, agent, arm, manual, expected) {
  const steps = manual ? [actions[0], actions[1], actions[2], actions[4], actions[5], actions[6]] :
    [actions[0], actions[1], actions[2], actions[3], actions[5]];
  const history = [], charges = [];
  let opening, paired, row, failure;
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'POST' || req.headers.origin ||
          req.url !== (agent === 'codex' ? '/v1/responses' : '/v1/messages')) return res.writeHead(404).end();
      const index = history.length;
      assert.ok(index <= steps.length);
      let raw = '';
      for await (const chunk of req.setEncoding('utf8')) {
        raw += chunk;
        assert.ok(raw.length <= 4 * 1024 * 1024);
      }
      const body = JSON.parse(raw);
      assert.equal(body.model, model);
      assert.equal(raw.split(rule).length - 1, Number(arm === 'optimized'));
      assert.ok(raw.includes(JSON.stringify(guidance + (arm === 'optimized' ? '\n\n' + rule : '')).slice(1, -1)));
      if (!index) opening = inputDigest(agent, body);
      if (index === 2) assert.ok(sawSource(agent, body, example));
      history.push(verifyResults(agent, body, index, steps));
      respond(res, agent, index, steps[index]);
    } catch (error) {
      failure ??= error;
      res.writeHead(400).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    row = await execute({
      open, agent, arm, item: example, endpoint: 'http://127.0.0.1:' + server.address().port,
      plan: { runtime: { model }, limit: 8, context: 24576, output: 2048, toolHashes: { [agent]: expected } },
      firstInput(hash) { assert.ok(hash && !paired); paired = hash; },
      onCharge(charge) { charges.push(charge); },
    });
  } catch (error) {
    throw failure ?? error;
  } finally {
    server.close();
    server.closeAllConnections();
  }
  const { tools, answer, proof, host } = row;
  assert.equal(row.status, 'complete');
  assert.equal(row.reply, reply);
  assert.equal(row.delivered, reply + (proof ? '\n\n' + proof.text : ''));
  assert.ok(opening && paired);
  assert.equal(history.length, steps.length + 1);
  assert.equal(charges.length, history.length);
  assert.deepEqual(charges, row.calls);
  assert.deepEqual(tools.map(t => [t.tool, t.ok]), steps.map(t => [t.tool, t.ok]));
  assert.equal(answer, original.replace('x ? x + 1 : -1', 'x + 1'));
  assert.ok(tools.filter(t => t.tool === 'check').every(t => t.received));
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
  return { opening, paired, history };
}

export async function checkStable(open, agent, expected) {
  let stock, installed;
  for (const manual of [false, true]) {
    const baseline = await mock(open, agent, 'baseline', manual, expected);
    const candidate = await mock(open, agent, 'optimized', manual, expected);
    assert.equal(baseline.opening, stock ??= baseline.opening);
    assert.equal(candidate.opening, installed ??= candidate.opening);
    assert.notEqual(stock, installed);
    assert.equal(baseline.paired, candidate.paired);
    assert.deepEqual(baseline.history, candidate.history);
  }
  console.log(agent, 'verified installed rule, matched normalized openings and tools, supplied two missing checks and reused manual checks.');
}
