import { addAbortListener } from 'node:events';
import { types } from 'node:util';
import { testLine } from './verified-save.mjs';

const validRevision = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const keys = ['total', 'passed', 'failed', 'skipped', 'cancelled', 'todo'];

function plain(value, names) {
  if (!value || typeof value !== 'object' || types.isProxy(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
      Reflect.ownKeys(value).length !== names.length) return false;
  return names.every(key => {
    const d = Object.getOwnPropertyDescriptor(value, key);
    return d?.enumerable && Object.hasOwn(d, 'value');
  });
}

function valid(record) {
  return plain(record, ['origin', 'counts']) && ['manual', 'host'].includes(record.origin) &&
    plain(record.counts, keys) && !!testLine(record.counts, 'current');
}

export function formatProof(before, after) {
  const lines = [];
  for (const [stage, record] of [['before', before], ['after', after]]) {
    if (record === null) continue;
    if (!valid(record)) return null;
    const source = record.origin === 'host' ? 'Host' : 'Manual';
    lines.push(source + ' · ' + testLine(record.counts, stage));
  }
  return lines.join('\n') || null;
}

function transferable(state, before, automatic) {
  if (!plain(state, ['version', 'automatic', 'before', 'revision', 'first', 'last']) ||
      state.version !== 1 || state.automatic !== automatic || state.before !== before ||
      !validRevision(state.revision)) return false;
  const { first, last } = state;
  if (first !== null && (!before || !valid(first) || !automatic && first.origin !== 'manual')) return false;
  if (before && automatic && first === null) return false;
  return last === null || valid(last) && last.origin === 'manual';
}

// One trusted, serialized repair. The host owns the target, isolated suite,
// permissions, timeouts, immutable revision fingerprint and the write itself.
// No user text or tool arguments can opt in. Call save only after validation
// and throw on write failure. Closing cancels evidence only. The host still
// owns cancellation of the underlying callbacks.
export function repairProof({ approved, before = false, automatic = true, revision, check, state, signal } = {}) {
  let busy = false, closed = false, listener;
  let first = null, last = null, current = null, saved = false;
  const resumed = state !== undefined;
  function close() {
    closed = true;
    listener?.[Symbol.dispose]();
    listener = undefined;
  }
  if (approved !== true || typeof before !== 'boolean' || typeof automatic !== 'boolean' ||
      typeof revision !== 'function' || automatic && typeof check !== 'function' ||
      signal !== undefined && (!(signal instanceof AbortSignal) || signal.aborted)) close();
  if (!closed && resumed) {
    if (!transferable(state, before, automatic)) close();
    else {
      ({ first, last, revision: current } = structuredClone(state));
      saved = true;
    }
  }
  if (!closed && signal) listener = addAbortListener(signal, close);

  async function inspect(changed = false) {
    if (closed) return;
    try {
      const next = await revision();
      if (validRevision(next) && (changed || current === null || next === current)) {
        current = next;
        return;
      }
    } catch { /* Suppress private revision errors. */ }
    close();
  }

  async function capture(origin, counts) {
    if (closed) return null;
    const record = { origin, counts };
    if (!valid(record)) {
      close();
      return null;
    }
    const result = structuredClone(record);
    await inspect();
    return closed ? null : result;
  }

  async function run() {
    if (closed || !automatic) return null;
    try { return await capture('host', await check()); }
    catch { close(); return null; }
  }

  function begin() {
    if (busy) {
      close();
      throw new Error('Expected serialized repair actions.');
    }
    busy = true;
  }

  async function action(fn, write) {
    begin();
    try {
      if (resumed) throw new Error('A transferred repair can only be finished.');
      if (typeof fn !== 'function') throw new Error('Expected an authorized host callback.');
      await inspect();
      if (write && before && !saved && !first) first = await run();
      const value = await fn();
      if (!closed && write) {
        saved = true;
        last = null;
        await inspect(true);
      } else if (!closed) {
        const counts = value && typeof value === 'object' && !types.isProxy(value)
          ? Object.getOwnPropertyDescriptor(value, 'counts')?.value : null;
        const result = await capture('manual', counts);
        // Disagreement on the same unchanged files may indicate a flaky
        // suite. Never replace a known failure with a later apparent pass.
        const previous = saved ? last : first;
        if (result && previous && keys.some(k => result.counts[k] !== previous.counts[k])) close();
        else if (saved) last = result;
        else if (before) first = result;
      }
      return value;
    } catch (error) {
      close();
      throw error;
    } finally { busy = false; }
  }

  async function finish(complete) {
    begin();
    try {
      if (closed || complete !== true || !saved) return null;
      await inspect();
      if (!last) last = await run();
      if (closed) return null;
      const text = formatProof(first, last);
      return text ? { before: first, after: last, text } : null;
    } finally {
      close();
      busy = false;
    }
  }

  // For a trusted handoff between the tool server and the outer host.
  // Keep only the last snapshot, private to this turn. The owner must
  // consume it once, after confirming normal completion and draining tools.
  function snapshot() {
    if (busy) throw new Error('Cannot snapshot pending actions.');
    if (closed || !saved || resumed) return null;
    return structuredClone({ version: 1, automatic, before, revision: current, first, last });
  }

  return { save: fn => action(fn, true), manual: fn => action(fn, false), finish, close, snapshot };
}
