import { createHash } from 'node:crypto';

const read = 'mcp__repo__read_file';
const check = 'mcp__repo__check';
const write = 'mcp__repo__write_file';

// A native call and its result must appear together in a metered request.
// Replaying the same context on another turn adds no new receipts.
export function receipts(agent) {
  const seen = new Map();
  function observe(body, turn) {
    const calls = new Map();
    const ids = new Set();
    function call(id, name) {
      if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new Error('Ambiguous tool call ID.');
      ids.add(id);
      if ([check, write, read].includes(name)) calls.set(id, name);
    }
    function record(id, text) {
      const name = calls.get(id);
      if (!calls.delete(id) || typeof text !== 'string') return;
      const value = text.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim();
      const hash = createHash('sha256').update(value).digest('hex');
      const key = name + ':' + hash;
      if (seen.has(id) && seen.get(id).key !== key) throw new Error('Tool response changed.');
      if (!seen.has(id)) seen.set(id, { key, turn });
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
      // Require every identical result to be delivered. Use the latest
      // first observation when copies could straddle a save, so an ambiguous
      // earlier test cannot get credit for reaching the model before editing.
      const { via } = action;
      const copies = actions.filter(a => a.tool === 'check' && a.via === via && a.digest === digest).length;
      const key = (via === 'read' ? read : via === 'save' ? write : check) + ':' + digest;
      const delivered = known.filter(value => value.key === key);
      const received = copies > 0 && copies === delivered.length;
      return { ...action, received, receivedAt: received ? Math.max(...delivered.map(v => v.turn)) : null };
    });
  }
  return { observe, mark };
}
