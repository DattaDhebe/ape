import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { protocol, task, score } from './run.mjs';
import { withProjects } from '../precheck/fixture.mjs';
import { execute } from '../precheck/transport.mjs';

// Exercise the actual final-answer and retry paths with a scripted local
// provider before collection. Mock charges never enter a trial ledger.
function stream(res, agent, model, text) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  let sequence = 0;
  const send = (type, payload) => res.write('event: ' + type + '\ndata: ' +
    JSON.stringify({ type, ...payload }) + '\n\n');
  if (agent === 'codex') {
    const emit = (type, fields) => send('response.' + type, { sequence_number: sequence++, ...fields });
    const item = { type: 'message', id: 'msg_probe', role: 'assistant', content: [{ type: 'output_text', text }] };
    const response = { id: 'resp_probe', model, object: 'response' };
    emit('created', { response: { ...response, status: 'in_progress', output: [] } });
    emit('output_item.added', { output_index: 0, item: { ...item, status: 'in_progress', content: [] } });
    emit('output_text.delta', { item_id: item.id, output_index: 0, content_index: 0, delta: text });
    emit('output_item.done', { output_index: 0, item: { ...item, status: 'completed' } });
    emit('completed', { response: { ...response, status: 'completed', output: [item],
      usage: { input_tokens: 75, output_tokens: 8, total_tokens: 83, input_tokens_details: { cached_tokens: 0 } } } });
  } else {
    const usage = { input_tokens: 75, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    send('message_start', { message: { id: 'msg_probe', type: 'message', role: 'assistant', content: [],
      model, stop_reason: null, stop_sequence: null, usage } });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { ...usage, output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}

const { plan } = await protocol();
const request = 'A pond has 3 fish. Return just a JSON object with integer field fish.';
const raw = '{"fish":3}';
const fenced = '\x60\x60\x60json\n' + raw + '\n\x60\x60\x60';
await withProjects(async open => {
  for (const agent of Object.keys(plan.agents)) {
    const starts = [];
    for (const arm of ['baseline', 'optimized']) {
      let calls = 0;
      const server = createServer((req, res) => {
        req.resume();
        stream(res, agent, plan.runtime.model, calls++ ? raw : fenced);
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        const tries = await task({ arm, request, spec: 'fish:integer', suffix: plan.retrySuffix,
          attempt: query => execute({ open, agent, arm: 'baseline', plan,
            item: { request: query, files: { 'README.md': 'Sample project.\n' }, inline: true },
            endpoint: 'http://127.0.0.1:' + server.address().port,
            firstInput(hash) { if (query === request) starts.push(hash); }, onCharge() {},
          }),
        });
        assert.equal(tries[0].raw, fenced);
        assert.equal(tries.length, arm === 'optimized' ? 1 : 2);
        assert.equal(calls, tries.length);
        assert.equal(tries[0].changed, arm === 'optimized');
        assert.ok(score(tries, { fish: 3 }).at(-1).pass);
      } finally {
        server.close();
        server.closeAllConnections();
      }
    }
    assert.equal(starts.length, 2);
    assert.equal(starts[0], starts[1]);
    console.log(agent, 'matched starts, two standard sessions, one filtered session');
  }
});
