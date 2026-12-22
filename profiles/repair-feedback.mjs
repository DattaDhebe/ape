import { types } from 'node:util';
import { repairChecks } from './repair-checks.mjs';
import { testSummary } from './test-request.mjs';

// Only accept a completed, plain, single-text MCP result. Do not drop
// annotations or structured content, or turn an error into a success.
function fields(object, keys) {
  return object !== null && typeof object === 'object' && !types.isProxy(object) &&
    [null, Object.prototype].includes(Object.getPrototypeOf(object)) &&
    Reflect.ownKeys(object).length === keys.length &&
    keys.every(k => {
      const field = Object.getOwnPropertyDescriptor(object, k);
      return field?.enumerable && Object.hasOwn(field, 'value');
    });
}

function textOf(result) {
  if (!fields(result, ['content', 'isError']) || result.isError !== false) return;
  const parts = result.content;
  if (types.isProxy(parts) || !Array.isArray(parts) || Object.getPrototypeOf(parts) !== Array.prototype ||
      parts.length !== 1 || Reflect.ownKeys(parts).length !== 2) return;
  const part = Object.getOwnPropertyDescriptor(parts, '0')?.value;
  if (fields(part, ['type', 'text']) && part.type === 'text' && typeof part.text === 'string') return part.text;
}

// One instance per authorized project turn. The host serializes actions,
// resolves paths and owns both the operation and the approved test runner.
// Pass completed results here, never a pending tool request or raw model text.
export function repairFeedback({ target, approved, check, recovery = false } = {}) {
  // Opt in only for one fixed suite with stable tests. Compare adjacent
  // completed runs. Equal counts cannot establish that the same test failed.
  let compare = recovery === true && approved === true && typeof check === 'function';
  let previous, current;
  function observe(counts) {
    previous = current;
    current = undefined;
    if (!compare || !testSummary(counts)) return;
    const { total, passed, failed, skipped, cancelled, todo } = counts;
    if (failed && !skipped && !cancelled && !todo) current = { total, passed };
  }
  const checks = repairChecks({ target, approved, check: compare ? async () => {
    const counts = await check();
    observe(counts);
    return counts;
  } : check });
  function tested(counts) {
    checks.tested();
    observe(counts);
  }
  function close() {
    compare = false;
    previous = current = undefined;
    checks.close();
  }
  async function afterTool(name, path, result) {
    // Nest the original object so async returns never invoke its "then" field.
    const original = { result, attached: false };
    if (path !== target || (name !== 'read_file' && name !== 'write_file')) return original;
    const text = textOf(result);
    if (text === undefined) {
      // An unknown save format could mean the initial state has changed.
      if (name === 'write_file' && !(fields(result, ['content', 'isError']) && result.isError === true)) {
        close();
      }
      return original;
    }
    const line = name === 'read_file' ? await checks.afterRead(path) : await checks.afterSave(path);
    if (!line) return original;
    let advice = '';
    if (compare && name === 'write_file' && current && previous &&
        current.total === previous.total && current.passed <= previous.passed) {
      compare = false;
      advice = '\nThe pass count ' + (current.passed === previous.passed ? 'stayed the same' : 'fell') +
        '. Compare a failing case with the requested behavior before editing again.';
    }
    return { result: { content: [{ type: 'text', text: text + '\n' + line + advice }], isError: false }, attached: true };
  }
  return { afterTool, tested, close };
}
