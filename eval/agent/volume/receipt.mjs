import { createHash } from 'node:crypto';

export const digest = text => createHash('sha256').update(text.trim()).digest('hex');

// Claude Code can clip long tool errors to the first and last 5000
// characters. Only recognize that exact projection when every affected
// line is a rendered ordinary pass. This is evidence handling, never
// a change to what either agent receives.
export function clippedDigest(report) {
  const text = report.trim();
  if (text.length <= 10000) return null;
  const first = text.lastIndexOf('\n', 4999) + 1;
  const last = text.indexOf('\n', text.length - 5000);
  if (last < first || !text.slice(first, last).split('\n').every(line =>
    /^✔ [^\r\n]+ \(time\)$/.test(line))) return null;
  return digest(text.slice(0, 5000) + '\n\n... [' + (text.length - 10000) +
    ' characters truncated] ...\n\n' + text.slice(-5000));
}

// The pinned Codex CLI instead keeps a UTF-8 byte prefix and suffix.
// Compare both verbatim, normalizing just the client's token-count marker.
export function codexDigest(report) {
  const bytes = Buffer.from(report);
  const size = 5982;
  if (bytes.length <= size * 2) return null;
  const head = bytes.subarray(0, size).toString();
  const tail = bytes.subarray(-size).toString();
  if (head.includes('\uFFFD') || tail.includes('\uFFFD')) return null;
  const start = report.lastIndexOf('\n', head.length - 1) + 1;
  const end = report.indexOf('\n', report.length - tail.length);
  if (end < start || !report.slice(start, end).split('\n').every(line =>
    /^✔ [^\r\n]+ \(time\)$/.test(line))) return null;
  return digest(head + '…tokens truncated…' + tail);
}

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
      const hash = digest(agent === 'codex' ? value.replace(/…\d+ tokens truncated…/, '…tokens truncated…') : value);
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
      const { digest, clippedDigest: claude, codexClip, ...rest } = action;
      const field = agent === 'codex' ? 'codexClip' : 'clippedDigest';
      const shorter = agent === 'codex' ? codexClip : !action.ok && claude;
      // Equal reports can straddle a save. If only some of those reports
      // reached the model, there is no safe way to assign them to actions.
      const copies = actions.filter(a => a.digest === digest).length;
      const full = known.filter(value => value === digest).length;
      const clipped = shorter
        ? known.filter(value => value === shorter).length : 0;
      const unique = !clipped || !actions.some(a => a[field] === shorter && a.digest !== digest);
      const received = unique && (copies === full && !clipped || copies === clipped && !full);
      return { ...rest, received, clipped: received && clipped > 0 };
    });
  }
  return { observe, mark };
}
