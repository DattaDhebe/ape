// Use with node --test --test-reporter=./profiles/sample-reporter.mjs
import { Readable } from 'node:stream';
import { spec } from 'node:test/reporters';

// Hide only adjacent, matching start/pass events for ordinary leaf tests.
// Keep Node's own renderer for everything else, including every summary,
// warning, failure, nested suite, skipped test and TODO. Never parse output text.
function ordinary(start, end) {
  if (end.type !== 'test:pass' || end.data?.details?.type !== 'test' ||
      end.data.skip !== undefined || end.data.todo !== undefined ||
      end.data.details.error !== undefined || typeof start.data?.name !== 'string') return false;
  return ['name', 'nesting', 'file', 'line', 'column', 'testId'].every(key =>
    start.data[key] === end.data[key]);
}

export const keep = 12;

// Keep the first few completed tests in full. No buffering of the entire
// suite. Print a notice only when the first name is actually omitted.
export async function* sample(source) {
  let passed = 0, notice = false;
  let start, pass;
  for await (const event of source) {
    if (start) {
      if (!pass && ordinary(start, event)) {
        pass = event;
        continue;
      }
      // A diagnostic can immediately follow a successful test. Preserve the
      // test name in that case, or if we cannot identify a complete pair.
      if (!pass || passed++ < keep || event.type === 'test:diagnostic' && event.data?.file !== undefined) {
        yield start;
        if (pass) yield pass;
      } else if (!notice) {
        notice = true;
        yield { type: 'test:diagnostic', data: { nesting: 0, message: 'APE hides further ordinary passes. Failures and totals remain visible.' } };
      }
      start = pass = undefined;
    }
    if (event.type === 'test:start') start = event;
    else yield event;
  }
  // A stream ending without a run summary might have been interrupted.
  if (start) yield start;
  if (pass) yield pass;
}

export default async function* report(source) {
  const events = Readable.from(sample(source));
  const renderer = new spec();
  events.on('error', error => renderer.destroy(error));
  try {
    yield* events.pipe(renderer);
  } finally {
    events.destroy();
  }
}
