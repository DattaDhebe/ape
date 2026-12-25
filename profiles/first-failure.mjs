import { types } from 'node:util';
import { readExample } from './read-example.mjs';
import { testSummary } from './test-request.mjs';

// The frozen experiment used a trusted runner returning a plain record.
// At the public boundary, never resolve a foreign thenable or propagate a
// runner's live object across the async boundary. Copy only plain data.
function snapshot(run) {
  if (!run || typeof run !== 'object' || types.isProxy(run)) return;
  const field = key => Object.getOwnPropertyDescriptor(run, key)?.value;
  const counts = field('counts');
  if (!testSummary(counts)) return;
  const { total, passed, failed, skipped, cancelled, todo } = counts;
  const bits = field('publicPasses');
  return {
    counts: { total, passed, failed, skipped, cancelled, todo },
    publicPasses: typeof bits === 'string' ? bits : undefined,
  };
}

// The host owns permission, confinement, scheduling and the fixed suite.
// Use a new adapter for each authorized, serialized project turn.
export function firstFailure({ target, approved, check, signal, shareExamples, publicCases } = {}) {
  return readExample({
    target, approved: approved === true && typeof check === 'function', signal, shareExamples, publicCases,
    check() {
      const result = check();
      if (types.isPromise(result)) return Promise.prototype.then.call(result, snapshot);
      return snapshot(result);
    },
  });
}
