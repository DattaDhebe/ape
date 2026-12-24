import { addAbortListener } from 'node:events';
import { repairFeedback } from './repair-feedback.mjs';
import { repairExample } from './repair-example.mjs';

// Public host lifecycle for the feedback modes. The two underlying
// adapters are pinned in published experiments. Stop delivery even when
// cancellation arrives between a completed test and the adapter's return.
export function repairTurn({ mode = 'counts', signal, ...options } = {}) {
  const active = ['counts', 'reminder', 'example', 'initial'].includes(mode) &&
    (signal === undefined || signal instanceof AbortSignal && !signal.aborted);
  let closed = !active, busy = false, listener;
  const adapter = !active ? null : mode === 'example' ? repairExample(options) :
    repairFeedback({ ...options, recovery: mode === 'reminder' });

  function close() {
    if (closed) return;
    closed = true;
    listener?.[Symbol.dispose]();
    adapter.close();
  }
  if (active && signal) listener = addAbortListener(signal, close);

  function tested(counts) {
    if (busy || mode === 'initial') close();
    if (!closed) adapter.tested(counts);
  }
  async function afterTool(name, path, result) {
    const original = { result, attached: false };
    // A host may authorize a single check of the starting state only.
    // Stop even on an ambiguous write. Never run that check after an edit.
    if (busy || mode === 'initial' && (name === 'write_file' || name === 'check')) close();
    if (closed) return original;
    busy = true;
    try {
      const reply = await adapter.afterTool(name, path, result);
      return closed || signal?.aborted ? original : reply;
    } finally {
      busy = false;
    }
  }
  return { afterTool, tested, close };
}
