import { types } from 'node:util';
import { findPatch } from './review.mjs';

// The host owns authorization and file identity. Compare plain data without
// consulting inherited approvals, getters or a read result's methods.
function field(record, name) {
  if (!record || typeof record !== 'object' || types.isProxy(record)) return null;
  const proto = Object.getPrototypeOf(record);
  // Even if metadata is unsupported, preserve the supplied text on a miss.
  if (name !== 'text' && proto !== null && proto !== Object.prototype) return null;
  const descriptor = Object.getOwnPropertyDescriptor(record, name);
  if (!descriptor) return undefined;
  return Object.hasOwn(descriptor, 'value') ? descriptor.value : null;
}

function relativeScript(path) {
  if (typeof path !== 'string' || !path.endsWith('.js') ||
      /[\\:*?"<>|\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(path)) return false;
  const parts = path.split('/');
  return parts.at(-1).length > 3 &&
    parts.every(part => part && part.trim() === part && !part.endsWith('.'));
}

// Create one advisor per request. Call close() before permitting any edit
// or concurrent change. The host supplies the exact decoded snapshot and
// two independent suites running on isolated copies. No file is read here.
export function repairAdvisor(options) {
  const approved = field(options, 'approved');
  const target = field(options, 'target');
  const source = field(options, 'source');
  const check = field(options, 'check');
  const signal = field(options, 'signal');
  let used = approved !== true || !relativeScript(target) ||
    typeof source !== 'string' || typeof check !== 'function';
  let active;

  function close() {
    used = true;
    active?.abort();
  }

  async function afterRead(read) {
    if (active) close();
    const text = field(read, 'text');
    const original = { text, attached: false };
    if (used || field(read, 'path') !== target || field(read, 'complete') !== true) return original;
    // A complete but different snapshot invalidates this request permanently.
    used = true;
    if (text !== source) return original;

    active = new AbortController();
    let guard, cancel;
    try {
      if (signal !== undefined && (types.isProxy(signal) || !(signal instanceof AbortSignal))) return original;
      guard = signal === undefined ? active.signal : AbortSignal.any([active.signal, signal]);
      if (guard.aborted) return original;
      // Stop waiting even when an already running host check is slow to
      // cancel. The search also sees the abort before its next probe.
      const cancelled = new Promise(resolve => {
        cancel = () => resolve(null);
        guard.addEventListener('abort', cancel, { once: true });
      });
      const trial = await Promise.race([cancelled, findPatch({ source, approved, check, signal: guard })]);
      if (guard.aborted || trial?.reason !== 'review') return original;
      return { text: text + '\n\n' + trial.hint, attached: true };
    } catch {
      return original;
    } finally {
      if (cancel) guard.removeEventListener('abort', cancel);
      active = undefined;
    }
  }

  return { afterRead, close };
}
