import { sawSource } from '../map/lookup.mjs';

function* events(agent, body) {
  if (agent === 'codex' && Array.isArray(body?.input)) {
    for (const part of body.input) {
      if (!part || part.role !== undefined) continue;
      if (part.type === 'function_call') yield { id: part.call_id, call: part };
      if (part.type === 'function_call_output') yield { id: part.call_id, result: part };
    }
  }
  if (agent === 'claude' && Array.isArray(body?.messages)) {
    for (const message of body.messages) {
      if (!Array.isArray(message?.content)) continue;
      for (const part of message.content) {
        if (message.role === 'assistant' && part?.type === 'tool_use') yield { id: part.id, call: part };
        if (message.role === 'user' && part?.type === 'tool_result') yield { id: part.tool_use_id, result: part };
      }
    }
  }
}

// Validate one pair at a time to distinguish which tool delivered the source
// first, even when parallel calls return in a different order.
function delivered(agent, item, call, result) {
  if (call.namespace !== undefined || (call.status !== undefined && call.status !== 'completed')) return false;
  if (agent === 'claude') {
    return sawSource(agent, { messages: [
      { role: 'assistant', content: [call] }, { role: 'user', content: [result] },
    ] }, item);
  }
  if (sawSource(agent, { input: [call, result] }, item)) return true;
  // The native timing header can use Windows newlines. Preserve the payload
  // exactly, including its leading spaces and any terminal newline.
  if (typeof result.output !== 'string') return false;
  const output = result.output.replace(/^(Wall time: \d+(?:\.\d+)? seconds)\r?\nOutput:\r?\n/, '$1\nOutput:\n');
  return output !== result.output && sawSource(agent, { input: [call, { ...result, output }] }, item);
}

export function sourceReceipts(agent, item) {
  const seen = new Map();
  function observe(body, turn) {
    if (item?.file || !item?.source || !Number.isSafeInteger(turn) || turn < 2) return;
    const calls = new Map();
    const pairs = [];
    for (const { id, call, result } of events(agent, body)) {
      if (typeof id !== 'string' || !id.trim()) return;
      if (call ? calls.has(id) : !calls.get(id)) {
        seen.set(id, null);
        return;
      }
      if (call) calls.set(id, call);
      else {
        pairs.push({ id, call: calls.get(id), result });
        calls.set(id, null);
      }
    }

    // A replay cannot advance the turn or turn a different command into a
    // source read. Permanently disqualify a conflicting ID.
    for (const { id, call, result } of pairs) {
      const valid = delivered(agent, item, call, result);
      const key = valid && JSON.stringify([call.name, agent === 'codex' ? call.arguments : call.input]);
      if (!valid || (seen.has(id) && seen.get(id)?.key !== key)) seen.set(id, null);
      else if (!seen.has(id)) seen.set(id, { key, tool: call.name.slice('mcp__repo__'.length), turn });
    }
  }
  function received() {
    for (const receipt of seen.values()) {
      if (receipt) return { tool: receipt.tool, turn: receipt.turn };
    }
    return null;
  }
  return { observe, received };
}
