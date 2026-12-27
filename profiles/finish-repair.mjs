import { formatProof } from './repair-proof.mjs';
import { types } from 'node:util';

function snapshot(s) {
  const names = ['version', 'automatic', 'before', 'revision', 'first', 'last'];
  return !!s && typeof s === 'object' && !types.isProxy(s) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(s)) && Reflect.ownKeys(s).length === names.length &&
    names.every(name => {
      const property = Object.getOwnPropertyDescriptor(s, name);
      return property?.enumerable && Object.hasOwn(property, 'value');
    });
}

// Decide at the host boundary after a successful check and before paying
// for another turn. Only trusted host metadata is accepted here. Never
// derive approvals, event types or revision IDs from text in a prompt.
// A null result leaves the usual model continuation intact.
export function finishRepair(options) {
  try {
    const { approved, countsOnly, drained, singleCheck, state, original, current, signal } = options ?? {};
    if (approved !== true || countsOnly !== true || drained !== true || singleCheck !== true ||
        (signal !== undefined && (!(signal instanceof AbortSignal) || signal.aborted)) ||
        typeof original !== 'string' || !/^[a-f0-9]{64}$/.test(original) ||
        typeof current !== 'string' || !/^[a-f0-9]{64}$/.test(current) ||
        current === original || !snapshot(state) || state.revision !== current || state.version !== 1 ||
        state.before !== true || state.automatic !== true) return null;
    const { first, last } = state;
    const text = formatProof(first, last);
    if (!text || !first || last?.origin !== 'manual') return null;
    const a = first.counts, b = last.counts;
    if (!a.failed || a.skipped || a.todo || a.cancelled || a.total !== b.total ||
        !b.total || b.passed !== b.total) return null;
    return text;
  } catch { return null; }
}
