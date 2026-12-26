import { types } from 'node:util';
import { firstFailure } from './first-failure.mjs';
import { listingPreview } from './listing.mjs';

// One serialized repair turn. The host authorizes a single file and suite
// independently of all tool arguments. Pass completed full reads, writes and
// listings here. Call skip() for an earlier search, partial or rejected action.
export function repairPreview({ approved, target, shareSource, read, check, signal, shareExamples, publicCases } = {}) {
  const feedback = firstFailure({ approved, target, check, signal, shareExamples, publicCases });
  const preview = listingPreview({
    approved: approved === true && shareSource === true && typeof check === 'function' &&
      typeof read === 'function' && typeof target === 'string' &&
      target.split('/').every(part => /^[a-z0-9]/i.test(part)),
    target, signal,
    read() {
      // Never pass a foreign thenable to the listing adapter.
      const value = read();
      const text = v => typeof v === 'string' ? v : undefined;
      return types.isPromise(value) ? Promise.prototype.then.call(value, text) : text(value);
    },
  });
  let busy = false, closed = false;

  function close() {
    closed = true;
    preview.close();
    feedback.close();
  }
  function skip() {
    if (busy) close();
    else preview.close();
  }
  function tested() {
    skip();
    feedback.tested();
  }

  async function afterTool(name, path, result) {
    const original = { result, attached: false };
    if (busy || signal?.aborted) close();
    if (closed) return original;
    busy = true;
    try {
      let reply;
      if (name === 'list_files') {
        const listing = await preview.afterTool(name, result);
        if (!listing.attached || closed || signal?.aborted) return original;
        // The authorized preview is a complete read. It consumes the same
        // initial check as a direct read. Never release a partial attachment.
        reply = await feedback.afterTool('read_file', target, listing.result);
      } else {
        preview.close();
        if (name === 'search') return original;
        reply = await feedback.afterTool(name, path, result);
      }
      return reply.attached && !closed && !signal?.aborted ? reply : original;
    } finally {
      busy = false;
    }
  }
  return { afterTool, tested, skip, close };
}
