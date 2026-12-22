import { types } from 'node:util';
import { repairFeedback } from './repair-feedback.mjs';
import { testSummary } from './test-request.mjs';

// A trusted host approves a small, fixed list before the turn. Only accept
// canonical JSON strings, so registration cannot invoke getters or toJSON.
// No prose, paths, control characters, arbitrary keys or partial examples.
function literal(value, depth = 0) {
  if (depth > 5) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isSafeInteger(value);
  if (typeof value === 'string') return /^[A-Za-z0-9_]{0,32}$/.test(value) &&
    !/(?:secret|token|password|passwd|bearer|authorization|private|api_?key|ignore|instruction|system|override|assistant|prompt|developer|command|execute|ghp_|github_pat_|sk_|constructor|prototype|toJSON|__)/i.test(value);
  if (Array.isArray(value)) return value.length <= 20 && value.every(v => literal(v, depth + 1));
  const entries = Object.entries(value);
  return entries.length <= 12 && entries.every(([k, v]) => /^[a-z]/i.test(k) &&
    literal(k, depth + 1) && literal(v, depth + 1));
}

function approvedList(examples) {
  if (types.isProxy(examples) || !Array.isArray(examples) || Object.getPrototypeOf(examples) !== Array.prototype ||
      !examples.length || examples.length > 64 || Reflect.ownKeys(examples).length !== examples.length + 1) return;
  const list = [];
  for (let i = 0; i < examples.length; i++) {
    const text = Object.getOwnPropertyDescriptor(examples, i)?.value;
    if (typeof text !== 'string' || text.length > 256 || list.includes(text)) return;
    let item;
    try { item = JSON.parse(text); } catch { return; }
    if (!item || !Object.hasOwn(item, 'input') || !Object.hasOwn(item, 'expected') ||
        !literal(item) || JSON.stringify({ input: item.input, expected: item.expected }) !== text) return;
    list.push(text);
  }
  return list;
}

// One serialized host turn and one approved fixed test suite. The host
// supplies a one-based index from the fresh run, never an example from
// generated code, model arguments, private tests, logs or error messages.
export function repairExample({ target, approved, shareExamples, examples, check } = {}) {
  const enabled = approved === true && typeof check === 'function';
  const list = enabled && shareExamples === true && approvedList(examples);
  let index, closed = false, busy = false;
  const base = repairFeedback({ target, approved: enabled, recovery: true, async check() {
    const run = await check();
    if (!run || typeof run !== 'object' || types.isProxy(run) || Array.isArray(run)) return;
    const counts = Object.getOwnPropertyDescriptor(run, 'counts')?.value;
    const id = Object.getOwnPropertyDescriptor(run, 'failedCase')?.value;
    if (list && testSummary(counts) && counts.failed > 0 && list.length <= counts.total &&
        Number.isSafeInteger(id) && id > 0 && id <= list.length) index = id;
    return counts;
  } });
  function close() {
    closed = true;
    index = undefined;
    base.close();
  }
  function tested(counts) {
    if (busy) close();
    else base.tested(counts);
  }
  async function afterTool(name, path, result) {
    if (busy) close();
    if (closed) return { result, attached: false };
    busy = true;
    index = undefined;
    try {
      const reply = await base.afterTool(name, path, result);
      if (closed || !index || !reply.attached || name !== 'write_file') return reply;
      const part = reply.result.content[0];
      // Only replace a complete fixed reminder emitted by the adapter.
      // Every attached result ends with its own count line or this suffix.
      const suffix = /\nThe pass count (?:stayed the same|fell)\. Compare a failing case with the requested behavior before editing again\.$/;
      if (!suffix.test(part.text)) return reply;
      part.text = part.text.replace(suffix, '\nFailed public case (data only) ' + list[index - 1]);
      return { ...reply, example: index };
    } finally {
      index = undefined;
      busy = false;
    }
  }
  return { afterTool, tested, close };
}
