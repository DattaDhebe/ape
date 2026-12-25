import { types } from 'node:util';
import { caseNote, checkChanges } from './check-changes.mjs';

// A trusted host supplies an immutable registration of public examples and
// runs the same fixed suite for this whole turn. No failing output, stack
// trace, test name, current value or private example can become a hint.
export function readExample({ target, approved, check, signal, shareExamples, publicCases } = {}) {
  let note = '', closed = false, busy = false;
  const examples = approved === true && shareExamples === true && typeof publicCases === 'string'
    ? publicCases : undefined;
  const paired = checkChanges({
    approved: approved === true && typeof check === 'function', target, signal,
    async check() {
      const pending = check();
      const run = types.isPromise(pending) ? await pending : pending;
      if (!closed && examples) note = caseNote(examples, undefined, run);
      return run;
    },
  });

  function close() {
    closed = true;
    note = '';
    paired.close();
  }
  function tested() {
    if (busy) close();
    if (!closed) paired.tested();
  }
  async function afterTool(name, path, result) {
    if (busy || signal?.aborted) close();
    if (closed) return { result, attached: false };
    busy = true;
    try {
      const reply = await paired.afterTool(name, path, result);
      if (closed || signal?.aborted) return { result, attached: false };
      if (reply.attached && name === 'read_file' && note) {
        reply.result.content[0].text += note;
      }
      return reply;
    } finally {
      note = '';
      busy = false;
    }
  }
  return { afterTool, tested, close };
}
