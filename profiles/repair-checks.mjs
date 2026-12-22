import { testLine } from './verified-save.mjs';

// A trusted host creates one instance for a serialized, single-target turn.
// It authorizes the target, successful operations and a fixed sandboxed suite
// independently. No tool inputs or file contents are forwarded to check().
export function repairChecks({ approved, target, check } = {}) {
  const valid = typeof target === 'string' && target.length <= 240 &&
    target.split('/').every(s => /^[a-z0-9][a-z0-9_.-]*$/i.test(s) && !s.endsWith('.') &&
      !/^(?:con|aux|prn|nul|com\d|lpt\d)(?:\.|$)/i.test(s));
  let active = approved === true && valid && typeof check === 'function';
  let initial = true, running = false;

  function close() { active = false; }

  async function result(path, stage) {
    if (!active || path !== target) return null;
    if (running) {
      close();
      return null;
    }
    if (stage === 'current' && !initial) return null;
    initial = false;
    running = true;
    try {
      const line = testLine(await check(), stage);
      if (line && active) return line;
    } catch { /* Never forward private errors or logs to the model. */ }
    finally { running = false; }
    close();
    return null;
  }

  return {
    // Call only after the operation succeeded. A manual run on the initial
    // state replaces the first test even when that suite found failures.
    afterRead: path => result(path, 'current'),
    afterSave: path => result(path, 'after'),
    tested() { if (running) close(); initial = false; },
    close,
  };
}
