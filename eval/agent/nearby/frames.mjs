// Buffer a complete local response before forwarding any calls. Preserve
// generated text, argument data and disjoint usage on the native wire.
export function frames(agent, reply) {
  const lines = [];
  const emit = (type, payload) => lines.push('event: ' + type + '\ndata: ' +
    JSON.stringify({ type, ...payload }) + '\n\n');
  if (agent === 'codex') {
    const response = { ...reply, output: [], status: 'in_progress', usage: null };
    emit('response.created', { response });
    for (const [output_index, item] of reply.output.entries()) {
      const keys = { item_id: item.id, output_index };
      if (item.type === 'message') {
        emit('response.output_item.added', { item: { ...item, content: [] }, output_index });
        for (const [content_index, part] of item.content.entries()) {
          if (part.type !== 'output_text' || typeof part.text !== 'string') throw Error('Expected text.');
          emit('response.output_text.delta', { ...keys, delta: part.text, content_index });
        }
      } else {
        const custom = item.type === 'custom_tool_call';
        const field = custom ? 'input' : 'arguments';
        emit('response.output_item.added', { item: { ...item, [field]: '' }, output_index });
        emit(custom ? 'response.custom_tool_call_input.delta' : 'response.function_call_arguments.delta',
          { ...keys, delta: item[field] });
      }
      emit('response.output_item.done', { item, output_index });
    }
    emit('response.completed', { response: reply });
  } else {
    emit('message_start', { message: { ...reply, content: [], stop_reason: null,
      usage: { ...reply.usage, output_tokens: 0 } } });
    for (const [index, part] of reply.content.entries()) {
      const text = part.type === 'text';
      emit('content_block_start', { index, content_block: text ?
        { ...part, text: '' } : { ...part, input: {} } });
      emit('content_block_delta', { index, delta: text ?
        { type: 'text_delta', text: part.text } : { type: 'input_json_delta', partial_json: JSON.stringify(part.input) } });
      emit('content_block_stop', { index });
    }
    emit('message_delta', { delta: { stop_reason: reply.stop_reason, stop_sequence: null }, usage: reply.usage });
    emit('message_stop', {});
  }
  return lines.join('');
}
