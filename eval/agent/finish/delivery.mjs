import { createHash } from 'node:crypto';

// Require the current native request to end with the check that actually
// ran. The digest is from the trusted server's ledger, never from the model.
export function matchingCheck(agent, body, digest) {
  let call, id, output;
  if (agent === 'codex') {
    const events = body.input;
    if (!Array.isArray(events)) return false;
    const result = events.at(-1);
    call = events.at(-2);
    if (result?.type !== 'function_call_output' || call?.type !== 'function_call' ||
        result.role !== undefined || call.role !== undefined ||
        call.call_id !== result.call_id || result.status && result.status !== 'completed') return false;
    id = result.call_id;
    if (events.filter(t => t.call_id === id).length !== 2) return false;
    output = result.output;
    if (typeof output === 'string') output = output.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '');
  } else if (agent === 'claude') {
    if (!Array.isArray(body.messages)) return false;
    const [previous, last] = body.messages.slice(-2);
    if (previous?.role !== 'assistant' || last?.role !== 'user' || !Array.isArray(previous.content) ||
        !Array.isArray(last.content) || last.content.length !== 1) return false;
    const result = last.content[0];
    call = previous.content.at(-1);
    if (result?.type !== 'tool_result' || call?.type !== 'tool_use' || call.id !== result.tool_use_id ||
        result.is_error !== undefined && result.is_error !== false) return false;
    id = call.id;
    const parts = body.messages.flatMap(m => Array.isArray(m.content) ? m.content : []);
    if (parts.filter(p => p?.id === id || p?.tool_use_id === id).length !== 2) return false;
    output = result.content;
    if (Array.isArray(output)) {
      if (output.length !== 1 || output[0]?.type !== 'text') return false;
      output = output[0].text;
    }
  } else return false;
  return typeof id === 'string' && !!id.trim() && call.name === 'mcp__repo__check' &&
    typeof output === 'string' && !!output.trim() &&
    createHash('sha256').update(output.trim()).digest('hex') === digest;
}

// A local, non-generative reply. Native clients must exit normally and
// deliver the exact same text. A receipt pays no inference charge and is
// never counted as the model having observed or called another tool.
export function localMessage(res, agent, text, model) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  function emit(type, fields) {
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n');
  }
  if (agent === 'codex') {
    const item = { type: 'message', role: 'assistant', id: 'msg_local',
      content: [{ type: 'output_text', text, annotations: [] }] };
    const response = { id: 'resp_local', object: 'response', model, status: 'in_progress', output: [] };
    emit('response.created', { response });
    emit('response.output_item.added', { item: { ...item, content: [] }, output_index: 0 });
    emit('response.output_text.delta', { delta: text, item_id: item.id, output_index: 0, content_index: 0 });
    emit('response.output_item.done', { item, output_index: 0 });
    emit('response.completed', { response: { ...response, output: [item], status: 'completed',
      usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0, input_tokens_details: { cached_tokens: 0 } } } });
  } else {
    emit('message_start', { message: { type: 'message', id: 'msg_local', model, role: 'assistant',
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } } });
    emit('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    emit('content_block_delta', { index: 0, delta: { type: 'text_delta', text } });
    emit('content_block_stop', { index: 0 });
    emit('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 0 } });
    emit('message_stop', {});
  }
  res.end();
}
