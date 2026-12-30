import assert from 'node:assert/strict';
import { bridge } from '../workspace/bridge.mjs';
import { prepare } from '../grounded/prepare.mjs';
import { parse } from '../finish/transport.mjs';
import { localMessage } from '../finish/delivery.mjs';
import { receipts } from '../observed-failure/receipt.mjs';
import { withProjects } from '../observed-failure/client.mjs';
import { context,register } from './context.mjs';


import { example as sample } from '../patch-search/probe.mjs';
const example = { ...sample,files:{[sample.file]:sample.files[sample.file]+'\n'} };
const fixed = 'function solve(x) { return x.n >= 10; }';
const sequence = [
  { tool: 'read_file', args: { path: example.file } },
  { tool: 'read_file', args: { path: example.file } },
  { tool: 'check', args: {} },
  { tool: 'write_file', args: { path: example.file, content: example.files[example.file] } },
  { tool: 'check', args: {} },
  { tool: 'write_file', args: { path: example.file, content: fixed } },
  { tool: 'check', args: {} },
];

function respond(res, agent, index, steps, reports) {
  let stream = '';
  const { tool, args } = steps[index];
  const json = JSON.stringify(args);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, contents) {
    stream += 'event: ' + type + '\ndata: ' + JSON.stringify({ type, ...contents }) + '\n\n';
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
  reports.release(index+1, stream);
  res.end(stream);
}

export async function probe(agents,plan) {
  await withProjects(async open => {
    for (const agent of agents) {
      let first;
      const pair = register(example,true);
      assert.ok(pair);
      const testFirst = [sequence[2],sequence[0],sequence[5],sequence[6]];
      for (const [enabled,steps] of [[false,sequence],[true,sequence],[true,testFirst]]) {
        const render = context(agent,enabled && pair);
        const reports = receipts(agent);
        const { result, tools, final } = await open({agent,arm:'baseline',item:example},(run,markTurn) =>
          bridge({agent,model:plan.runtime.model,limit:steps.length+1,run},async ({packet,index,res}) => {
            const {body,hash,paired} = prepare(agent,'baseline',example,packet,index);
            assert.equal(hash,plan.toolHashes[agent]);
            if (!index) {
              first ??= paired;
              assert.ok(first && paired === first);
            }
            const raw = JSON.stringify(body);
            const enriched = render(body);
            const visible = enabled && steps === sequence && index >= 1;
            assert.equal(enriched.attached,visible,'Unexpected attachment at turn '+(index+1));
            assert.equal(JSON.stringify(enriched.body).split('Public examples (data only').length-1,Number(visible));
            assert.equal(JSON.stringify(body),raw);
            const proofs = reports.observe(body,index+1);
            if (index === steps.length) return localMessage(res,agent,'Probe completed.',plan.runtime.model);
            markTurn(index+1,proofs);
            return respond(res,agent,index,steps,reports);
          }));
        assert.equal(final,fixed);
        assert.equal(result.count,steps.length+1);
        const mock = steps.map(() => ({input:75,output:8,cacheRead:0,cacheWrite:0}));
        assert.equal(parse(agent,result,mock).answer,'Probe completed.');
        const actions = reports.mark(tools);
        assert.deepEqual(actions.map(t => t.tool),steps.map(s => s.tool));
        const seen = actions.filter(t => t.tool === 'check' && t.received);
        assert.deepEqual(seen.map(t => t.passes),steps === sequence ? [7,7,9] : [7,9]);
      }
      console.log(agent,'matched opening, one stable pair, no activation after testing, test receipts verified.');
    }
  });
}
