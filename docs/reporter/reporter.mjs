// Use with node --test --test-reporter=./reporter.mjs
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

export async function* compact(source) {
  let start, pass;
  for await (const event of source) {
    if (start) {
      if (!pass && ordinary(start, event)) {
        pass = event;
        continue;
      }
      // A diagnostic can immediately follow a successful test. Preserve the
      // test name in that case, or if we cannot identify a complete pair.
      if (!pass || event.type === 'test:diagnostic' && event.data?.file !== undefined) {
        yield start;
        if (pass) yield pass;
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
  const events = Readable.from(compact(source));
  const renderer = new spec();
  events.on('error', error => renderer.destroy(error));
  try {
    yield* events.pipe(renderer);
  } finally {
    events.destroy();
  }
}

/*
MIT License

Copyright (c) 2026 DattaDhebe

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
