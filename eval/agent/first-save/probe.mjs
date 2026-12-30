import { once } from 'node:events';
import { createServer } from 'node:http';
import { attempt } from './attempt.mjs';
import { reads } from './read.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { guidance, withProjects } from '../nearby/client.mjs';
import { codec } from '../nearby/codec.mjs';
import { frames } from '../nearby/frames.mjs';
import { bridge } from './bridge.mjs';
import { inputDigest } from '../steady/stability.mjs';

const file = 'double.js';
const before = 'export function solve(x) {\n  return x + 2;\n}\n';
const fixed = before.replace('+ 2', '* 2');
export const sample = {
  file, request: 'Fix double.js to double each number and run the relevant tests.',
  files: { [file]: before, 'double.test.js': "import { solve } from '../nearby/double.js';\nif (solve(4) !== 8) throw Error();\n" },
  publicTests: [4, 1, 0].map(input => ({ input, expected: input * 2, preserveInput: true })),
};
export const wireModel = () => 'qwen3:4b-instruct';

function scripted(agent, cwd, index) {
  const codex = agent === 'codex';
  const model = wireModel(agent);
  const usage = { input_tokens: 80, output_tokens: 12 };
  const check = ['mcp__repo__check', { path: 'double.test.js' }];
  const path = file;
  const [name, args] = [
    ['mcp__repo__list_files', {}],
    codex ? ['mcp__repo__read_file', { path: file }] : ['Read', { file_path: path }],
    check,
    codex ? ['write_file', { path: file, content: fixed }] :
      ['Edit', { file_path: path, old_string: 'x + 2', new_string: 'x * 2' }],
    check,
  ][index] ?? [];
  const text = 'Done.';
  const call = 'call_' + index;
  if (codex) return { id: 'resp_' + index, model, object: 'response', status: 'completed',
    usage: { ...usage, total_tokens: 92, input_tokens_details: { cached_tokens: 0 } },
    output: [name ? { type: 'function_call', name, id: 'fc_' + index, call_id: call, arguments: JSON.stringify(args) } :
      { type: 'message', id: 'msg_last', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }] };
  return { id: 'msg_' + index, model, type: 'message', role: 'assistant', usage,
    stop_reason: name ? 'tool_use' : 'end_turn',
    content: [name ? { type: 'tool_use', name, id: call, input: args } : { type: 'text', text }] };
}

export async function probe(open, agent, debug = false) {
  let first, hash;
  for (const arm of ['baseline', 'guide']) {
    const { result, final } = await open({ agent, arm: 'baseline', item: sample }, async ({ run, cwd, authorize }) => {
      const trace = reads({ agent, cwd, item: sample, enabled: arm === 'guide' });
      const adapter = codec({ agent, arm: 'baseline', item: sample, guidance, model: wireModel('claude'), output: 1024, cwd, authorize });
      return bridge({ agent, model: wireModel(agent), limit: 6, run }, async ({ packet, index, res }) => {
        if (debug) {
          const parts = packet.input ?? packet.messages;
          const types = parts.slice(-2).map(m => [m.type, m.role, m.name, m.namespace, typeof m.output]);
          console.log(agent, arm, index, JSON.stringify(types), index ? '' : JSON.stringify(packet.tools.map(t => [t.type, t.name, t.tools?.map(p => p.name)])));
        }
        const current = await readFile(join(cwd, file), 'utf8');
        const prepared = adapter.prepare(packet, index);
        if (!index) {
          first ??= inputDigest(agent, prepared.body);
          assert.equal(inputDigest(agent, prepared.body), first);
        }
        hash ??= prepared.hash;
        assert.equal(prepared.hash, hash);
        assert.equal(prepared.notes, 0);
        const state = trace.apply(prepared.body, index, current, index >= 4);
        const guided = index >= 2 && arm === 'guide';
        assert.equal(state.sourceRead, index >= 2 ? 3 : 0);
        assert.equal(state.cue, guided ? 3 : 0);
        assert.equal(JSON.stringify(prepared.body).split('Project tools for requested').length - 1, +guided);
        if (agent === 'codex') {
          assert.ok(prepared.body.instructions.includes('apply_patch'));
          assert.ok(prepared.body.tools.some(t => t.name === 'write_file'));
        }
        assert.equal(prepared.checks.size, Number(index === 5));
        if (index === 3) assert.ok(JSON.stringify(prepared.body).includes('FAIL double.test.js'), 'Missing failing check.');
        assert.ok(current.replaceAll('\r\n', '\n') === (index >= 4 ? fixed : before), 'Unexpected file state.');
        const reply = scripted(agent, cwd, index);
        const snapshot = structuredClone(reply);
        adapter.decode(reply, current);
        trace.observe(snapshot, index);
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.end(frames(agent, reply));
      });
    });
    if (debug) console.log(agent, arm, result.ok, result.finished, result.code, result.count, result.capped, result.stdout?.length);
    assert.ok(result.ok && result.count === 6 && final.replaceAll('\r\n', '\n') === fixed, 'Probe failed.');
  }
  // Run the complete meter and grading path on public, scripted material.
  // Only public assertions exist for this control. Its counters never enter
  // the scored ledger.
  let index = 0;
  const provider = createServer((req, res) => {
    req.resume();
    res.end(JSON.stringify(scripted(agent, null, index++)));
  });
  try {
    provider.listen(0, '127.0.0.1');
    await once(provider, 'listening');
    const plan = { limit: 8, context: 16384, output: 1024, runtime: { model: wireModel() }, tools: { [agent]: hash } };
    const row = await attempt({ agent, open, arm: 'guide', repeat: 1, item: { ...sample, tests: [] }, plan,
      endpoint: 'http://127.0.0.1:' + provider.address().port, log: () => {} });
    assert.equal(row.status, 'complete');
    assert.equal(row.cue, 3);
    assert.ok(row.firstSave === 4 && row.firstWorking && row.working && row.verified);
    assert.equal(row.forwarded, 6);
    assert.equal(row.rejected, 0);
    assert.deepEqual(row.calls.map(c => c.action), ['list', 'read', 'check', 'edit', 'check', 'final']);
  } finally {
    provider.close();
    provider.closeAllConnections();
  }
  return hash;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await withProjects(async open => {
    for (const agent of ['codex', 'claude']) {
      if (!process.argv[2] || process.argv[2] === agent) console.log(agent, await probe(open, agent));
    }
  });
}
