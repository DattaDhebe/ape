import { createHash } from 'node:crypto';

// A report counts only when a subsequent metered request carries the
// corresponding result. Ignore ordinary text including quoted transcripts.
export function receipts(agent) {
  const seen = new Map();
  function observe(body) {
    const calls = new Set();
    const ids = new Set();
    function call(id, name) {
      if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new Error('Ambiguous tool call ID.');
      ids.add(id);
      if (name === 'mcp__repo__check') calls.add(id);
    }
    function record(id, text) {
      if (!calls.delete(id) || typeof text !== 'string') return;
      const value = text.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim();
      const hash = createHash('sha256').update(value).digest('hex');
      if (seen.has(id) && seen.get(id) !== hash) throw new Error('Check response changed.');
      seen.set(id, hash);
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
    return actions.map(action => {
      if (!action.passes) return action;
      const { digest, ...rest } = action;
      // Equal reports can straddle a save. If only some of those reports
      // reached the model, there is no safe way to assign them to actions.
      const copies = actions.filter(a => a.digest === digest).length;
      const delivered = known.filter(value => value === digest).length;
      return { ...rest, received: copies === delivered };
    });
  }
  return { observe, mark };
}
