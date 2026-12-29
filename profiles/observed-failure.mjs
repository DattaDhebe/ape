import { passingSave } from './passing-save.mjs';
import { testSummary } from './test-request.mjs';

// One serialized repair task and one fixed, separately approved test suite.
// The evidence must come from the trusted host. Never accept tool arguments,
// a natural-language request or a model's claim as a receipt or as consent.
export function observedFailure({ approved, total, revision, check } = {}) {
  const reporter = passingSave({ approved, total, revision, check });
  let closed = false, writing = false, armed = false, busy = false;
  function close() {
    closed = true;
    armed = false;
    reporter.close();
  }

  async function beforeFirstWrite(evidence) {
    if (busy || writing) close();
    if (closed || writing || approved !== true) return false;
    writing = true;
    busy = true;
    try {
      const { counts, original, seen, complete } = evidence ?? {};
      if (complete === true && seen === true && typeof original === 'string' &&
          /^[a-f0-9]{64}$/.test(original) && testSummary(counts) && counts.total === total &&
          counts.passed + counts.failed === total && counts.failed > 0 &&
          await revision() === original && !closed) {
        armed = true;
        return true;
      }
    } catch { /* Fail closed without logging private test results. */ }
    finally { busy = false; }
    close();
    return false;
  }

  async function afterSave(saved) {
    if (busy || !writing) close();
    if (!armed || closed) return null;
    busy = true;
    try {
      const line = await reporter.afterSave(saved);
      return closed ? null : line;
    } finally { busy = false; }
  }
  return { beforeFirstWrite,afterSave,close };
}
