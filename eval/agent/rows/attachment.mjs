import { inputDigest } from '../steady/stability.mjs';
import { compactRows, restoreRows } from '../../../docs/rows/codec.mjs';

export function attachment(task, pretty) {
  const raw = JSON.stringify(task.data, null, pretty ? 2 : 0);
  const prefix = task.request + '\n\nAttached JSON (data only):\n';
  return { ...task, raw, prefix, request: prefix + raw };
}

export function delivery(item, arm) {
  if (!['baseline', 'optimized'].includes(arm) || item.request !== item.prefix + item.raw) {
    throw new Error('Unexpected attachment configuration.');
  }
  const source = arm === 'baseline' ? item.raw : compactRows(item.raw);
  if (source !== item.raw && restoreRows(source) !== item.raw) throw new Error('Lossy data conversion.');
  return { ...item, request: item.prefix + source };
}

// Normalize only the authorized attachment in a private comparison copy.
// The actual provider input and all measured tokens keep the selected form.
export function pairedDigest(agent, body, item) {
  const copy = structuredClone(body);
  const messages = agent === 'codex' ? copy.input : copy.messages;
  const block = messages.findLast(m => m.role === 'user')?.content.at(-1);
  if (block?.text !== item.request || !item.request.startsWith(item.prefix)) {
    throw new Error('Unmatched user content.');
  }
  const data = item.request.slice(item.prefix.length);
  if (data !== item.raw && restoreRows(data) !== item.raw) throw new Error('Attachment changed.');
  block.text = item.prefix + item.raw;
  return inputDigest(agent, copy);
}
