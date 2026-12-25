import { parseReport } from '../early/fixture.mjs';

export function approvedCases(tests) {
  return JSON.stringify(tests.map(({ input, expected }) => ({ input, expected })));
}

// In this isolated renderer only, all non-public tests pass. Node prints
// the two fixed public test titles in order before the summary, and may
// repeat failed titles after it. Never send raw output through the adapter.
export function fromSuite(pair) {
  const counts = parseReport(pair);
  const lines = pair.baseline.split('\nℹ tests ')[0];
  const cases = [...lines.matchAll(/^([✔✖]) public case ([12]) \(time\)$/gm)];
  const publicPasses = cases.map(m => m[1] === '✔' ? '1' : '0').join('');
  if (cases.map(m => m[2]).join('') !== '12' || publicPasses.split('0').length - 1 !== counts.failed ||
      counts.skipped || counts.todo || counts.cancelled) throw new Error('Unexpected public test results.');
  return { counts, publicPasses };
}
