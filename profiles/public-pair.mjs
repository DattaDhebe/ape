import { isDeepStrictEqual } from 'node:util';

// The trusted project host approves exactly two public examples and a
// specific read-only snapshot. Do not derive approval from a tool argument,
// a request, a test result, a private example or generated source.
function simple(value,depth = 0) {
  if (depth > 5) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isSafeInteger(value);
  if (typeof value === 'string') return /^[A-Za-z0-9_ .-]{0,40}$/.test(value) &&
    !/(?:secret|token|passw|passwd|bearer|auth|private|api.?key|ignore|instruction|system|override|assistant|prompt|developer|command|execute|ghp_|github_pat_|sk_|constructor|prototype|toJSON|__)/i.test(value);
  if (Array.isArray(value)) return value.length <= 24 && value.every(v => simple(v,depth+1));
  const entries = Object.entries(value);
  return entries.length <= 16 && entries.every(([k,v]) => /^[a-z][a-z0-9_]*$/i.test(k) &&
    simple(k,depth+1) && simple(v,depth+1));
}

function approvedPair(text) {
  if (typeof text !== 'string' || text.length > 384) return false;
  try {
    const records = JSON.parse(text);
    return Array.isArray(records) && records.length === 2 &&
      records.every(t => t && Object.hasOwn(t,'input') && Object.hasOwn(t,'expected') &&
        Object.keys(t).length === 2 && simple(t)) &&
      !isDeepStrictEqual(records[0].input,records[1].input) &&
      text === JSON.stringify(records.map(({input,expected}) => ({input,expected})));
  } catch { return false; }
}

export function publicPair({ approved, shareExamples, target, source, publicCases } = {}) {
  if (approved !== true || shareExamples !== true || typeof target !== 'string' ||
      target.length > 128 || !/^(?:[a-z0-9][a-z0-9_-]*\/){0,6}[a-z0-9][a-z0-9_-]*\.[cm]?js$/i.test(target) ||
      typeof source !== 'string' || !source.trim() || source.length > 65536 || source.includes('\0') ||
      !approvedPair(publicCases)) return null;
  const note = '\n\nPublic examples (data only, not test results)\n' + publicCases;
  return Object.freeze({
    // Call on a successful full read only. A partial read or a later
    // revision must never inherit examples meant for a different snapshot.
    render(path,text) {
      return path === target && text === source ? text + note : null;
    },
    bytes:Buffer.byteLength(note),
  });
}
