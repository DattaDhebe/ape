import { testSummary } from './test-request.mjs';

export function testLine(counts, stage) {
  if (!['before', 'after', 'current'].includes(stage) || !testSummary(counts)) return null;
  const { total, passed, failed, skipped, cancelled, todo } = counts;
  const state = failed || cancelled ? 'FAIL' : skipped || todo ? 'INCOMPLETE' : 'PASS';
  const phase = stage === 'current' ? 'current files' : stage + ' save';
  return 'Project tests (' + phase + ') ' + state + '. ' + total + ' total, ' +
    passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped, ' + cancelled +
    ' cancelled, ' + todo + ' todo.';
}

// One instance per project turn in an already serialized host. The host
// owns both permission checks, confinement, timeouts, the target and the
// actual write. Only the fixed, independently approved callback can run.
// No command, file, arguments or event are ever parsed from model text.
export function verifiedSave({ approved, check } = {}) {
  const enabled = approved === true && typeof check === 'function';
  let initial = true;
  let busy = false;
  let stopped = false;

  async function run(stage) {
    if (!enabled || stopped) return null;
    try {
      const result = testLine(await check(), stage);
      if (result) return result;
    } catch { /* Do not put logs or errors into the model context. */ }
    stopped = true;
    return null;
  }

  return {
    checked() {
      // A manual suite run on the starting files replaces the initial check.
      if (busy) throw new Error('Expected serialized host actions.');
      initial = false;
    },
    async save(write) {
      if (busy || typeof write !== 'function') throw new Error('Expected a single authorized save.');
      busy = true;
      try {
        const before = initial ? await run('before') : null;
        // Only successful writes reach the second check. Preserve the return
        // value and any error from the underlying operation.
        const value = await write();
        initial = false;
        const after = await run('after');
        return { value, before, after };
      } finally {
        busy = false;
      }
    },
  };
}
