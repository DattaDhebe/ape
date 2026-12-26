import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../recovery/transport.mjs';
import { advisor } from './attach.mjs';

// Same local protocol as ../boundary/probe.mjs, with an independent
// development example. No provider receives a real prompt during this check.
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

const file = 'age.js', source = 'function solve(age) { return age > 16; }';
export const example = {
  files: { [file]: source }, file, report: 'focus',
  request: 'Fix age.js to include 16. Run tests before and after.',
  publicTests: [{ input: 16, expected: true }, { input: 12, expected: false }],
};
const fixed = source.replace('>', '>=');
const steps = [
  { tool: 'read_file', args: { path: file } },
  { tool: 'read_file', args: { path: file } },
  { tool: 'write_file', args: { path: file, content: fixed } },
];

export async function checkStable(open, agent, expected) {
  let opening;
  for (const arm of ['baseline', 'optimized']) {
    const enabled = arm === 'optimized';
    const edge = advisor(agent, arm, example);
    const { result, tools, final, proof, host } = await open({
      agent, arm, item: example, completed: cli => cli.count === steps.length + 1 && !cli.capped,
    }, (run, markTurn) => bridge({
      agent, model: 'qwen3:4b-instruct', limit: steps.length + 1, run,
    }, async ({ packet, index, res, reject }) => {
      const { body, hash, paired } = prepare(agent, 'baseline', example, packet, index);
      assert.equal(hash, expected);
      if (!index) {
        if (enabled) assert.equal(paired, opening);
        else opening = paired;
      }
      const before = JSON.stringify(body);
      await edge.attach(body, index + 1);
      const added = JSON.stringify(body);
      const hint = 'Local trial on a copy';
      assert.equal(added.split(hint).length - 1, Number(enabled && index > 0));
      if (!index || !enabled) assert.equal(added, before);
      else assert.ok(added.includes(source + '\\n\\n' + hint));
      if (index === steps.length) return reject();
      markTurn(index + 1);
      respond(res, agent, index, steps);
    }));
    assert.equal(result.count, 4);
    assert.ok(tools.length === 3 && tools.every(t => t.ok));
    assert.equal(final, fixed);
    assert.deepEqual(edge.summary(4, final), enabled ? [2, 2, true, true] : null);
    assert.equal(host.length, enabled ? 2 : 0);
    if (enabled) {
      assert.equal(proof.before.counts.failed, 1);
      assert.equal(proof.after.counts.failed, 0);
    } else assert.equal(proof, null);
  }
  console.log(agent, 'matched opening, two full reads, one local trial, accepted edit and independent test receipts.');
}
