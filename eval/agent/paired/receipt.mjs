import { createHash } from 'node:crypto';

const check = 'mcp__repo__check';
const write = 'mcp__repo__write_file';

// A native call and its result must appear together in a metered request.
// Replaying the same context on another turn adds no new receipts.
export function receipts(agent) {
  const seen = new Map();
  function observe(body) {
    const calls = new Map();
    const ids = new Set();
    function call(id, name) {
      if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new Error('Ambiguous tool call ID.');
      ids.add(id);
      if (name === check || name === write) calls.set(id, name);
    }
    function record(id, text) {
      const name = calls.get(id);
      if (!calls.delete(id) || typeof text !== 'string') return;
      const value = text.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim();
      const hash = createHash('sha256').update(value).digest('hex');
      const key = name + ':' + hash;
      if (seen.has(id) && seen.get(id) !== key) throw new Error('Tool response changed.');
      seen.set(id, key);
    }
    if (agent === 'codex') {
      for (const t of body.input) {
        if (t.role !== undefined) continue;
        if (t.type === 'function_call') call(t.call_id, t.name);
        if (t.type === 'function_call_output') record(t.call_id, t.output);
      }
    } else {
      for (const m of body.messages) {
        if (!Array.isArray(m.content)) continue;
        for (const p of m.content) {
          if (m.role === 'assistant' && p.type === 'tool_use') call(p.id, p.name);
          if (m.role === 'user' && p.type === 'tool_result') {
            const text = Array.isArray(p.content) && p.content.length === 1 && p.content[0].type === 'text'
              ? p.content[0].text : p.content;
            record(p.tool_use_id, text);
          }
        }
      }
    }
  }
  function mark(actions) {
    const known = [...seen.values()];
    return actions.map(({ digest, ...action }) => {
      if (action.tool !== 'check' || !action.passes) return action;
      // One write result contains the after report and any before report.
      // Count it once. A partial match across identical results is ambiguous.
      const via = action.via === undefined ? undefined : 'after';
      const copies = actions.filter(a => a.tool === 'check' && a.via === via && a.digest === digest).length;
      const key = (via ? write : check) + ':' + digest;
      const delivered = known.filter(value => value === key).length;
      return { ...action, received: copies > 0 && copies === delivered };
    });
  }
  return { observe, mark };
}
