import { suggest } from './screen.mjs';

const read = 'mcp__repo__read_file', write = 'mcp__repo__write_file';
const header = /^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/;

// Operate only on the local, adapted model request. A native client
// replays earlier turns, so bind the note to one immutable tool ID.
// Never match quoted text, search results, slices, failed reads or
// reads first seen in a request that already contains a write.
function find(agent, body, file, source, bound) {
  const events = [];
  if (agent === 'codex') {
    for (const p of body.input) {
      if (p.role !== undefined) continue;
      if (p.type === 'function_call') events.push([p.call_id, p]);
      if (p.type === 'function_call_output') events.push([p.call_id, null, p]);
    }
  } else if (agent === 'claude') {
    for (const m of body.messages) {
      if (!Array.isArray(m.content)) continue;
      for (const p of m.content) {
        if (m.role === 'assistant' && p.type === 'tool_use') events.push([p.id, p]);
        if (m.role === 'user' && p.type === 'tool_result') events.push([p.tool_use_id, null, p]);
      }
    }
  }
  const calls = new Map();
  let match;
  for (const [id, call, result] of events) {
    if (typeof id !== 'string' || !id.trim()) return;
    if (call) {
      if (calls.has(id) || (!bound && call.name === write)) return;
      calls.set(id, call);
      continue;
    }
    const prior = calls.get(id);
    if (!prior) return;
    calls.set(id, null);
    if (match || (bound && id !== bound) || prior.name !== read || prior.namespace !== undefined ||
        (result.is_error !== undefined && result.is_error !== false) ||
        (result.status !== undefined && result.status !== 'completed')) continue;
    let args = prior.input, part = result, key = 'content';
    if (agent === 'codex') {
      if (typeof prior.arguments !== 'string') continue;
      try { args = JSON.parse(prior.arguments); } catch { continue; }
      key = 'output';
    } else if (Array.isArray(result.content)) {
      if (result.content.length !== 1 || result.content[0]?.type !== 'text') continue;
      part = result.content[0];
      key = 'text';
    }
    if (args?.path !== file || Object.keys(args).length !== 1 || typeof part[key] !== 'string') continue;
    if ((agent === 'codex' ? part[key].replace(header, '') : part[key]) === source) match = { id, part, key };
  }
  return match;
}

export function advisor(agent, arm, { file, files, publicTests }) {
  let trial, bound, at;
  return {
    async attach(body, turn) {
      if (arm !== 'optimized' || !file || turn < 2) return;
      const source = files[file];
      const match = find(agent, body, file, source, bound);
      if (!match) {
        if (trial?.hint) throw Error('Original read missing or changed.');
        return;
      }
      if (!bound) {
        bound = match.id;
        at = turn;
        trial = await suggest(source, publicTests);
      }
      if (trial.hint) match.part[match.key] += '\n\n' + trial.hint;
    },
    summary(charged, final) {
      if (!trial) return null;
      const hinted = at <= charged && !!trial.hint;
      return [at, trial.probes, hinted, hinted && final === trial.candidate];
    },
  };
}
