import { isDeepStrictEqual, types } from 'node:util';
import { pairedChecks } from './paired-checks.mjs';
import { testSummary } from './test-request.mjs';

// A fixed suite, a serialized turn and explicit permission to show these
// public examples. Never use names, logs or observed values from a test.
function examples(text) {
  if (typeof text !== 'string' || text.length > 8192) return;
  let list;
  try { list = JSON.parse(text); } catch { return; }
  if (!Array.isArray(list) || !list.length || list.length > 32 || JSON.stringify(list) !== text) return;
  function simple(value, depth = 0) {
    if (depth > 5) return false;
    if (typeof value === 'string') return /^[A-Za-z0-9_ .-]{0,40}$/.test(value) &&
      !/(?:secret|token|passw|passwd|bearer|auth|private|api.?key|ignore|instruction|system|override|assistant|prompt|developer|command|execute|ghp_|github_pat_|sk_|constructor|prototype|toJSON|__)/i.test(value);
    if (typeof value === 'number') return Number.isSafeInteger(value);
    if (!value || typeof value === 'boolean') return true;
    if (Array.isArray(value)) return value.length <= 24 && value.every(v => simple(v, depth + 1));
    const fields = Object.entries(value);
    return fields.length <= 16 && fields.every(([k, v]) => /^[a-z][a-z0-9_]*$/i.test(k) &&
      simple(k) && simple(v, depth + 1));
  }
  const seen = [];
  for (const c of list) {
    if (!c || !Object.hasOwn(c, 'expected') || !Object.hasOwn(c, 'input') || Object.keys(c).length !== 2 ||
        !simple(c) || JSON.stringify(c).length > 320 || seen.some(input => isDeepStrictEqual(input, c.input))) return;
    seen.push(c.input);
  }
  return list.map(c => JSON.stringify(c));
}

// One bit for each approved case, in registration order. Other suite
// failures may exist. A missing/partial result cannot establish a change.
function observation(run, length) {
  if (!run || typeof run !== 'object' || types.isProxy(run)) return {};
  const field = key => Object.getOwnPropertyDescriptor(run, key)?.value;
  const counts = field('counts');
  if (!testSummary(counts)) return {};
  const { failed, passed, skipped, cancelled, todo, total } = counts;
  const bits = field('publicPasses');
  if (!length || skipped || cancelled || todo || typeof bits !== 'string' ||
      bits.length !== length || /[^01]/.test(bits)) return { counts };
  const ok = bits.split('1').length - 1;
  if (ok > passed || length - ok > failed) return { counts };
  return { counts, bits, total };
}

function detail(list, before, after) {
  if (!list || !after?.bits?.includes('0')) return;
  const earlier = before?.total === after.total ? before.bits : null;
  const broken = i => after.bits[i] === '0';
  const regression = list.findIndex((_, i) => broken(i) && earlier?.[i] === '1');
  const index = regression < 0 ? after.bits.indexOf('0') : regression;
  const status = !earlier ? 'failed' : regression < 0 ? 'failed before and after' : 'passed before and now fails';
  return '\nPublic case ' + (index + 1) + ' ' + status + ' (data only) ' + list[index];
}

export function caseNote(publicCases, prior, current) {
  const list = examples(publicCases);
  return detail(list, observation(prior, list?.length), observation(current, list?.length)) ?? '';
}

export function checkChanges({ approved, target, check, signal, shareExamples, publicCases } = {}) {
  const list = approved === true && shareExamples === true && examples(publicCases);
  const read = run => observation(run, list?.length);
  let previous, latest, busy = false, closed = false;
  const checks = pairedChecks({ approved: approved === true && typeof check === 'function', target, signal,
    async check() {
      const pending = check();
      latest = read(types.isPromise(pending) ? await pending : pending);
      return latest.counts;
    },
  });
  function close() {
    closed = true;
    previous = latest = undefined;
    checks.close();
  }
  function tested(run) {
    if (busy) close();
    if (closed) return;
    checks.tested();
    previous = read(run);
  }
  async function afterTool(name, path, result) {
    if (busy || signal?.aborted) close();
    if (closed) return { result, attached: false };
    if (name === 'check') {
      tested();
      return { result, attached: false };
    }
    busy = true;
    try {
      const reply = await checks.afterTool(name, path, result);
      if (closed || signal?.aborted) return { result, attached: false };
      if (!reply.attached) return reply;
      if (name === 'read_file') previous = latest;
      else {
        const note = detail(list, previous, latest);
        if (note) reply.result.content[0].text += note;
        close();
      }
      return reply;
    } finally {
      latest = undefined;
      busy = false;
    }
  }
  return { afterTool, tested, close };
}
