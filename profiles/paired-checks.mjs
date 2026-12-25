import { addAbortListener } from 'node:events';
import { repairFeedback } from './repair-feedback.mjs';

// One serialized repair turn. The host reports full reads and completed
// writes, and owns authorization and cancellation of the fixed suite.
export function pairedChecks({ approved, target, check, signal } = {}) {
  const feedback = repairFeedback({ approved, target, check });
  let closed = signal !== undefined && (!(signal instanceof AbortSignal) || signal.aborted);
  let busy = false, listener;

  function close() {
    if (closed) return;
    closed = true;
    listener?.[Symbol.dispose]();
    feedback.close();
  }
  if (!closed && signal) listener = addAbortListener(signal, close);

  // A manual run replaces only the starting check. Never reuse its counts.
  function tested() {
    if (busy) close();
    if (!closed) feedback.tested();
  }

  async function afterTool(name, path, result) {
    const original = { result, attached: false };
    if (busy) close();
    if (closed) return original;
    if (name === 'check') {
      tested();
      return original;
    }
    if (name !== 'read_file' && !(name === 'write_file' && path === target)) {
      close();
      return original;
    }
    busy = true;
    try {
      const reply = await feedback.afterTool(name, path, result);
      if (closed || signal?.aborted) return original;
      // The adapter preserves explicit rejections and stops on an uncertain
      // write or invalid run. A valid after-save report spends the last check.
      if (name === 'write_file' && reply.attached) close();
      return reply;
    } finally {
      busy = false;
    }
  }
  return { afterTool, tested, close };
}
