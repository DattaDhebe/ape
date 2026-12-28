// Strict checks run in a separate Node test process. Preserve the normal TAP
// stream for the wrapper's exit, output and trailer checks. Only a complete,
// consistent set of registered tests receives a private fingerprint.
import { createHash } from 'node:crypto';
import { tap } from 'node:test/reporters';

function assertion(error) {
  const cause = error?.cause;
  return error?.code === 'ERR_TEST_FAILURE' && error.failureType === 'testCodeFailure' &&
    cause instanceof Error && cause.name === 'AssertionError' && cause.code === 'ERR_ASSERTION' &&
    typeof cause.operator === 'string' && typeof cause.generatedMessage === 'boolean';
}

export default async function* report(source) {
  const hash = createHash('sha256');
  let complete = true, file, end;
  let tests = 0, suites = 0, failed = 0, assertions = 0;

  function observe({ type, data }) {
    if (end) return false;
    if (type === 'test:summary') {
      if (data.file === undefined) end = data;
      else if (file) return false;
      else file = data;
      return true;
    }
    if (type !== 'test:fail' && type !== 'test:pass') return true;
    // A skipped suite can be absent from Node's summary counters.
    const { details, name, nesting, line, column } = data;
    // Node 22.12 identifies suites explicitly and leaves the type off tests.
    const kind = details && details.type === undefined ? 'test' : details?.type;
    if (file || data.skip !== undefined || data.todo !== undefined ||
        !['test', 'suite'].includes(kind) || typeof name !== 'string' || !name ||
        typeof data.file !== 'string' || !data.file || !Number.isSafeInteger(nesting) || nesting < 0 ||
        !Number.isSafeInteger(line) || line < 1 || !Number.isSafeInteger(column) || column < 1) return false;
    hash.update(JSON.stringify([kind, name, data.file, line, column, nesting]) + '\n');
    if (kind === 'suite') suites++;
    else tests++;
    if (type === 'test:pass') return details.error === undefined;
    if (kind === 'test') failed++;
    // Failed parents summarize their children. Reject hook, timeout,
    // cancellation and ordinary exception failures even in a mixed run.
    const error = details.error;
    if (error?.code === 'ERR_TEST_FAILURE' && error.failureType === 'subtestsFailed') return true;
    if (kind !== 'test' || !assertion(error)) return false;
    assertions++;
    return true;
  }

  async function* events() {
    for await (const event of source) {
      if (!observe(event)) complete = false;
      yield event;
    }
  }

  function matches(summary) {
    const counts = summary?.counts;
    return counts && summary.success === (failed === 0) && counts.tests === tests && counts.suites === suites &&
      counts.failed === failed && counts.passed === tests - failed &&
      counts.skipped === 0 && counts.cancelled === 0 && counts.todo === 0;
  }

  yield* tap(events());
  // An empty or crashed file can itself appear as a test in the aggregate
  // summary. Require a matching, nonempty per-file summary too.
  if (complete && tests && (!failed || assertions) && matches(file) && matches(end)) {
    yield 'APE-PROOF ' + hash.digest('hex') + ' ' + tests + ' ' + failed + '\n';
  }
}
