import { prepare as original } from '../grounded/prepare.mjs';
import { reminder } from '../../../profiles/after-edit.mjs';

const tool = 'mcp__repo__write_file';
const wrapper = 'PostToolUse:' + tool + ' hook additional context: ';

// The local model has no late developer-message role. Verify native
// delivery first, then carry only the fixed note as lower-privilege text
// after its corresponding tool result. Never modify result bytes.
export function prepare(agent, arm, item, packet, index) {
  const codex = agent === 'codex';
  const key = codex ? 'input' : 'messages';
  const messages = packet[key];
  const plain = [];
  const notes = [];
  let started = false;
  for (const part of messages) {
    if (part.type === 'function_call' || part.role === 'assistant') started = true;
    if (!started || part.role !== (codex ? 'developer' : 'system')) {
      plain.push(part);
      continue;
    }
    const text = !codex && typeof part.content === 'string' ? part.content :
      Array.isArray(part.content) && part.content.length === 1 &&
      part.content[0]?.type === (codex ? 'input_text' : 'text') && part.content[0]?.text;
    if (!index || arm === 'baseline' || !item.file || text !== (codex ? reminder : wrapper + reminder)) {
      throw Error('Unexpected hook output.');
    }
    notes.push(plain.length);
  }
  if (JSON.stringify(plain).includes(reminder) && !index) throw Error('Instruction in the opening request.');
  const result = original(agent, 'baseline', item, { ...packet, [key]: plain }, index);
  const list = [...result.body[key]];
  const positions = notes.map(n => codex ? n + list.length - plain.length : n - 1);
  const saves = new Set();
  const results = new Map();
  for (const [i, part] of list.entries()) {
    const array = Array.isArray(part.content) ? part.content : [];
    const calls = codex ? part.type === 'function_call' ? [part] : [] :
      part.role === 'assistant' ? array.filter(c => c.type === 'tool_use') : [];
    for (const call of calls) {
      if (call.name !== tool) continue;
      const id = codex ? call.call_id : call.id;
      let args;
      try { args = codex ? JSON.parse(call.arguments) : call.input; } catch { continue; }
      if (args?.path === item.file && item.file && id) saves.add(id);
    }
    const replies = codex ? part.type === 'function_call_output' ? [part] : [] :
      part.role === 'user' ? array.filter(c => c.type === 'tool_result') : [];
    for (const reply of replies) {
      const id = codex ? reply.call_id : reply.tool_use_id;
      const content = codex ? reply.output : reply.content;
      const value = Array.isArray(content) && content.length === 1 ? content[0].text : content;
      if (saves.delete(id) && !reply.is_error && typeof value === 'string' &&
          value.replace(/^Wall time: \d+(?:\.\d+)? seconds\nOutput:\n/, '').trim() === 'Saved.') {
        results.set(i, (results.get(i) ?? 0) + 1);
      }
    }
  }
  for (const i of positions.reverse()) {
    if (!results.get(i)) throw Error('Reminder without a matching save.');
    results.set(i, results.get(i) - 1);
    const note = { role: 'user', content: [{ type: codex ? 'input_text' : 'text', text: reminder }] };
    list.splice(i + 1, 0, codex ? { type: 'message', ...note } : note);
  }
  result.body = { ...result.body, [key]: list };
  return { ...result, shown: positions.length };
}
