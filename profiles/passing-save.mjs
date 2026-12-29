import { testSummary } from './test-request.mjs';

// Trusted, serialized host only. The check runs on an immutable snapshot of
// the entire project, with a pinned suite and no arguments from the model.
// Call only after an authorized save succeeds. Keep the original save result
// and all manual tests available regardless of the outcome.
export function passingSave({ approved, total, revision, check } = {}) {
  let active = approved === true && Number.isSafeInteger(total) && total > 0 && total <= 1e6 &&
    typeof revision === 'function' && typeof check === 'function';
  let busy = false;
  const close = () => { active = false; };
  async function afterSave(saved) {
    if (!active) return null;
    if (busy || typeof saved !== 'string' || !/^[a-f0-9]{64}$/.test(saved)) {
      close();
      return null;
    }
    busy = true;
    try {
      if (await revision() === saved && active) {
        const result = await check();
        if (testSummary(result) && result.total === total) {
          const passed = result.passed === total;
          if (await revision() === saved && active) {
            return passed ? 'Project tests on this save passed (' + total + '/' + total + ').' : null;
          }
        }
      }
    } catch { /* Never forward exception text or runner logs to the model. */ }
    finally { busy = false; }
    close();
    return null;
  }
  return { afterSave, close };
}
