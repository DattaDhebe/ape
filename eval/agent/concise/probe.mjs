import assert from 'node:assert/strict';
import { execute } from './transport.mjs';
const model = 'qwen3:4b-instruct';
const item = { id: 'practice', request: 'Which number is larger, 6 or 9? Reply with a digit.' };
function respond(res, agent, index, text) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function send(type, fields) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = { type: 'message', role: 'assistant', id: 'msg_final_' + index,
        content: [{ type: 'output_text', text, annotations: [] }] };
    const response = { id: 'resp_' + index, object: 'response', model, status: 'in_progress', output: [] };
    send('response.created', { response });
    send('response.output_item.added', { item: { ...item, content: [] }, output_index: 0 });
    send('response.output_text.delta',
      { delta: text, item_id: item.id, output_index: 0, content_index: 0 });
    send('response.output_item.done', { item, output_index: 0 });
    send('response.completed', { response: { ...response, output: [item], status: 'completed',
      usage: { input_tokens: 16, output_tokens: 8, total_tokens: 24, input_tokens_details: { cached_tokens: 0 } } } });
  } else {
    send('message_start', { message: { type: 'message', id: 'msg_' + index, model, role: 'assistant',
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 16, output_tokens: 0 } } });
    send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { output_tokens: 8 } });
    send('message_stop', {});
  }
  res.end();
}


export async function checkStable(open, agent, expected) {
  let initial, fingerprint;
  for (const arm of ['baseline', 'optimized', 'optimized', 'baseline']) {
    const row = await execute({
      open, agent, arm, item, endpoint: 'http://127.0.0.1:1',
      plan: { runtime: { model }, output: 768, toolHashes: { [agent]: expected } },
      firstInput(hash) { assert.equal(hash, initial ??= hash); },
      practice({ res, hash, index }) {
        assert.equal(hash, fingerprint ??= hash);
        respond(res, agent, index, '9');
      },
    });
    assert.equal(row.status, 'complete');
    assert.equal(row.answer, '9');
  }
  console.log(agent, 'matched openings outside the role and verified project rule', fingerprint);
  return fingerprint;
}
