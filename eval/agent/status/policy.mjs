import { prepare as native } from '../compact/transport.mjs';
import { inputDigest } from '../steady/stability.mjs';
import { projectRole, noteSave } from '../../../profiles/project-status.mjs';

// Compare everything outside the authorized role and the native clean
// status difference in these disposable fixtures.
// The original workspace adapter checks the project rule and user text.
export function initial(agent, body, item) {
  const copy = structuredClone(body);
  // In this CLI version, a custom Claude role omits the automatic status
  // reminder from the first turn. Only normalize the comparison copy, and
  // only for this known clean, one-commit fixture. Price the original input.
  if (agent === 'claude') {
    const content = copy.messages[0].content;
    if (content.length === 3) {
      const status = content[1].text;
      if (content[1].type !== 'text' || !status.startsWith('<system-reminder>\nAs you answer') ||
          !status.includes('\n# gitStatus\n') ||
          !/\nCurrent branch: main\n\nMain branch \(you will usually use this for PRs\): main\n\nStatus:\n\(clean\)\n\nRecent commits:\n[0-9a-f]{7,40} Initial project\n\nClaude Code attached this context automatically;[^\n]*\n<\/system-reminder>\s*$/.test(status)) {
        throw new Error('Unexpected Claude project status.');
      }
      content.splice(1, 1);
    }
    if (content.length !== 2 || !content[0].text?.startsWith('<system-reminder>\nCodebase and user instructions') ||
        content[1].text !== item.request) throw new Error('Unexpected initial Claude layout.');
    content[0].text = content[0].text.trimEnd();
  }
  delete copy[agent === 'codex' ? 'instructions' : 'system'];
  return inputDigest(agent, copy);
}

export function prepare(agent, arm, item, packet, index) {
  if (!['baseline', 'optimized'].includes(arm)) throw new Error('Unexpected setup.');
  const { body, hash } = native(agent, 'baseline', item, packet, index);
  const system = agent === 'codex' ? body.instructions : body.system;
  const count = obj => JSON.stringify(obj).split(JSON.stringify(projectRole).slice(1, -1)).length - 1;
  const expected = Number(arm === 'optimized');
  if (count(body) !== expected || count(system) !== expected) throw new Error('Missing or duplicate project role.');
  return { body, hash };
}

// Work on the local provider copy only. Match exact write receipts by ID
// and name. No other string, including identical read output, can qualify.
export function remind(agent, arm, body) {
  if (arm === 'baseline') return [];
  if (arm !== 'optimized' || !['codex', 'claude'].includes(agent)) throw new Error('Unknown receipt source.');
  const calls = new Set();
  const applied = [];
  const ids = new Set();
  function call(id, name) {
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('Invalid action ID.');
    ids.add(id);
    if (name === 'mcp__repo__write_file') calls.add(id);
  }
  function result(id, part, key) {
    if (!calls.delete(id) || typeof part?.[key] !== 'string') return;
    const text = part[key];
    const prefix = agent === 'codex' ? text.match(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/)?.[0] ?? '' : '';
    const status = text.slice(prefix.length);
    const next = noteSave({ approved: true, tool: 'write_file', ok: status === 'Saved.', text: status });
    if (next === status) return;
    part[key] = prefix + next;
    applied.push(id);
  }
  if (agent === 'codex') {
    for (const t of body.input) {
      if (t.role !== undefined) continue;
      if (t.type === 'function_call') call(t.call_id, t.name);
      if (t.type === 'function_call_output') result(t.call_id, t, 'output');
    }
  } else {
    for (const m of body.messages) {
      if (!Array.isArray(m.content)) continue;
      for (const p of m.content) {
        if (m.role === 'assistant' && p.type === 'tool_use') call(p.id, p.name);
        if (m.role !== 'user' || p.type !== 'tool_result' || p.is_error) continue;
        if (typeof p.content === 'string') result(p.tool_use_id, p, 'content');
        else if (Array.isArray(p.content) && p.content.length === 1 && p.content[0].type === 'text') {
          result(p.tool_use_id, p.content[0], 'text');
        }
      }
    }
  }
  return applied;
}
