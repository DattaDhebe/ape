// Cross-check the native continuation with the trusted single-action log.
// The fixture accepts writes to exactly one pre-existing file. Its bound
// revision and the on-disk bytes are independently checked by the host.
export function matchingSave(agent, body, target) {
  if (!body || typeof target !== 'string' || !target.trim()) return false;
  let call, result, args, output, id;
  if (agent === 'codex') {
    const events = body.input;
    if (!Array.isArray(events) || events.some(t => !t || typeof t !== 'object')) return false;
    [call, result] = events.slice(-2);
    if (call?.type !== 'function_call' || result?.type !== 'function_call_output' ||
        call.role !== undefined || result.role !== undefined || call.call_id !== result.call_id ||
        call.status !== undefined && call.status !== 'completed' ||
        result.status !== undefined && result.status !== 'completed' || events.at(-3)?.type === 'function_call') return false;
    id = result.call_id;
    if (events.filter(t => t.call_id === id).length !== 2) return false;
    try { args = JSON.parse(call.arguments); } catch { return false; }
    output = result.output;
    if (typeof output === 'string') output = output.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '');
  } else if (agent === 'claude') {
    if (!Array.isArray(body.messages) || body.messages.some(t => !t || typeof t !== 'object')) return false;
    const [previous, last] = body.messages.slice(-2);
    if (previous?.role !== 'assistant' || last?.role !== 'user' || !Array.isArray(previous.content) ||
        !Array.isArray(last.content) || last.content.length !== 1 ||
        previous.content.some(p => !p || typeof p !== 'object') ||
        previous.content.filter(p => p.type === 'tool_use').length !== 1) return false;
    call = previous.content.at(-1);
    result = last.content[0];
    if (result?.type !== 'tool_result' || call?.type !== 'tool_use' || call.id !== result.tool_use_id ||
        result.is_error !== undefined && result.is_error !== false) return false;
    id = call.id;
    const parts = body.messages.flatMap(m => Array.isArray(m.content) ? m.content : []);
    if (parts.filter(p => p?.id === id || p?.tool_use_id === id).length !== 2) return false;
    args = call.input;
    output = result.content;
    if (Array.isArray(output)) {
      if (output.length !== 1 || output[0]?.type !== 'text') return false;
      output = output[0].text;
    }
  } else return false;
  return typeof id === 'string' && !!id.trim() && call.name === 'mcp__repo__write_file' &&
    args?.path === target && typeof args.content === 'string' && !!args.content.trim() &&
    typeof output === 'string' && output.trim() === 'Saved.';
}
