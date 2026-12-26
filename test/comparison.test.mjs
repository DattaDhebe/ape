import assert from 'node:assert/strict';
import test from 'node:test';
import { compareEdges, comparisons } from '../profiles/comparison.mjs';

const original = 'function eligible(days) {\r\n  return days > 30;\r\n}';
const revised = original.replace('>', '>=');
const range = 'function within(n) { return n > 0 && n < 10; }';
const none = probes => ({ probes, candidate: null, hint: null });
const run = (source, check, signal) => compareEdges({ approved: true, source, check, signal });

test('a unique passing copy gives the one-based source location without including private values', async () => {
  assert.deepEqual(comparisons(original), [
    { line: 2, column: 15, from: '>', to: '>=', candidate: revised },
  ]);
  const calls = [];
  const result = await run(original, async text => {
    calls.push(text);
    return [true, text === revised, true];
  });
  assert.deepEqual(calls, [original, revised]);
  assert.equal(result.probes, 2);
  assert.equal(result.candidate, revised);
  assert.match(result.hint, /line 2, column 15, changing > to >= passed 3 project cases/);
  assert.doesNotMatch(result.hint, /eligible|days|30/);
});

test('comparison edits leave quoted text, escapes, comments and arrow tokens untouched', () => {
  const source = [
    'function tally(xs) {',
    '  const note = "a > b and \\"c < d\\""; // x < 10',
    "  const tag = 'x >= 2'; /* ignore x <= 2 */",
    '  return xs.filter(x => x <= -1);',
    '}',
  ].join('\n');
  assert.deepEqual(comparisons(source), [{
    line: 4, column: 27, from: '<=', to: '<', candidate: source.replace('<= -1', '< -1'),
  }]);
});

test('at most four independent edits are tested against the same original snapshot', async () => {
  const source = 'function inside(n) { return n >= -2 && n < 2 || n > 4 && n <= 8; }';
  const copies = [['>= -2', '> -2'], ['< 2', '<= 2'], ['> 4', '>= 4'], ['<= 8', '< 8']]
    .map(([before, after]) => source.replace(before, after));
  const calls = [];
  const result = await run(source, text => {
    calls.push(text);
    return [text === copies[1], true];
  });
  assert.deepEqual(calls, [source, ...copies]);
  assert.equal(result.candidate, copies[1]);
  assert.equal(result.probes, 5);
});

test('unsupported syntax, a fifth edit, or missing approval cannot start a probe', async () => {
  let calls = 0;
  const check = () => { calls++; return [true, false]; };
  const wrap = body => 'function sample(n) { ' + body + ' return n > 9; }';
  for (const source of [
    undefined, null, 42, {}, '', '(x) => x < 3', 'function f(x) { return x === 5; }',
    original.padEnd(4097), original.replace('days', 'días'), original.replace('\r\n', '\r'),
    wrap('n = n << 1;'), wrap('n >>= 2;'), wrap('n /= 2;'), wrap('n = n / 3;'),
    wrap('const pattern = /n < 6/;'), wrap('const tag = `x > 2`;'),
    wrap('while (n < 0) n++;'), wrap('if (n > 0 && n < 10 && n >= 5 && n <= 8) return true;'),
    original + ' /* unfinished', original + ' "unfinished', wrap('<!-- x < 0'),
  ]) {
    assert.deepEqual(comparisons(source), []);
    assert.deepEqual(await run(source, check), none(0));
  }
  for (const approved of [false, undefined, null, 1, 'true']) {
    assert.deepEqual(await compareEdges({ approved, source: original, check }), none(0));
  }
  assert.deepEqual(await run(original, null), none(0));
  assert.equal(calls, 0);
});

test('a failing case and a passing control are both required before trying an edit', async () => {
  for (const marks of [[true, true], [false, false], [false], [], null, {}, ['true', false],
    [false, true, , false], Array(101).fill(true).with(0, false)]) {
    assert.deepEqual(await run(original, () => marks), none(1));
  }
  assert.deepEqual(await run(original, text => text === original ? [false, true] : [true, false]), none(2));
});

test('a second passing edit, a missing case or a probe error cancels an earlier winner', async () => {
  for (const last of [() => [true, true], () => [true], () => [true, true, true],
    () => [true, 1], () => null, async () => { throw Error('Private diagnostics'); }]) {
    const result = await run(range, text => {
      if (text === range) return [false, true];
      if (text === range.replace('>', '>=')) return [true, true];
      return last();
    });
    assert.deepEqual(result, none(3));
  }
});

test('cancellation propagates to the active check and prevents further probes', async () => {
  for (const stop of [0, 1, 2, 3]) {
    const controller = new AbortController();
    const signals = [];
    if (!stop) controller.abort();
    const result = await run(range, async (text, signal) => {
      signals.push(signal);
      if (signals.length === stop) controller.abort();
      return [true, text === range.replace('>', '>=')];
    }, controller.signal);
    assert.deepEqual(result, none(stop));
    assert.equal(signals.length, stop);
    assert.ok(signals.every(signal => signal === controller.signal));
  }
});
