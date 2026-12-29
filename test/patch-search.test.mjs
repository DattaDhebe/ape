import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { findPatch, singleEdits } from '../integrations/patch-search/review.mjs';
import { parse, version } from '../integrations/patch-search/vendor/acorn.mjs';

test('the offline parser matches the documented Acorn release and includes its license', async () => {
  const vendor = new URL('../integrations/patch-search/vendor/', import.meta.url);
  const module = await readFile(new URL('acorn.mjs', vendor));
  const digest = createHash('sha256').update(module).digest('hex');
  assert.equal(version, '8.16.0');
  assert.equal(digest, 'efb0124a960b34d53f9928c4926bfcfd300bb6a3d7ab64ee949b3a8bed1c7e5f');
  assert.ok((await readFile(new URL('README.md', vendor), 'utf8')).includes(digest));
  assert.match(await readFile(new URL('LICENSE', vendor), 'utf8'), /MIT License/);
});

test('each edit replaces only the operator token and reports its one-based position', () => {
  const source = 'function compare(a, b) {\r\n  return (a + 1) /* <= */ <= b;\r\n}';
  const edits = singleEdits(source);
  assert.deepEqual(edits.map(e => [e.from, e.to, e.line, e.column]), [
    ['<=', '<', 2, 27], ['<=', '>', 2, 27], ['<=', '>=', 2, 27], ['+', '-', 2, 13],
  ]);
  for (const edit of edits) {
    const { start, end, from, to, candidate } = edit;
    assert.equal(source.slice(start, end), from);
    assert.equal(candidate, source.slice(0, start) + to + source.slice(end));
    assert.ok(candidate.includes('/* <= */'));
  }
});

test('method replacements distinguish Math, ordinary calls and empty sort calls', () => {
  const changes = expr => singleEdits('function transform(a) { return ' + expr + '; }')
    .map(({ from, to }) => [from, to]);
  assert.deepEqual(changes('Math.floor(a)'), [['floor', 'ceil'], ['floor', 'round'], ['floor', 'trunc']]);
  assert.deepEqual(changes('a.trimStart().toUpperCase()'), [
    ['toUpperCase', 'toLowerCase'], ['trimStart', 'trimEnd'],
  ]);
  assert.deepEqual(changes('a.sort()'), [['()', '((a, b) => a - b)'], ['()', '((a, b) => b - a)']]);
  for (const expr of ['a.floor()', 'Math.trimStart()', 'a["trimStart"]()', 'a?.trimEnd()',
    'a.some?.(Boolean)', 'a.sort(compare)', 'a.sort(/* keep */)', 'a.\\u0074rimEnd()', '/<|>/.test("a + b")']) {
    assert.deepEqual(changes(expr), [], expr);
  }
});

test('invalid logical mixes are excluded and parentheses still allow valid alternatives', () => {
  const plain = singleEdits('function fallback(a,b,c) { return a || b && c; }');
  assert.deepEqual(plain.map(e => e.to), ['&&', '||']);
  const grouped = singleEdits('function fallback(a,b,c) { return a || (b && c); }');
  assert.equal(grouped.filter(e => e.to === '??').length, 2);
  for (const { candidate } of [...plain, ...grouped]) {
    parse(candidate, { ecmaVersion: 2022, sourceType: 'module' });
  }
});

test('loop headers stay unchanged but expressions in their bodies can be edited', () => {
  for (const loop of ['for (let i = a+1; i < b; i = i+1) BODY', 'while (a > b) BODY',
    'do BODY while (a !== b);', 'for (const v of a || b) BODY', 'for (const k in a || b) BODY']) {
    const source = 'function scan(a,b) { ' + loop.replace('BODY', '{ return b - a; }') + ' }';
    assert.deepEqual(singleEdits(source).map(e => e.candidate), [source.replace('b - a', 'b + a')]);
  }
});

test('unsupported input, malformed syntax and overly broad searches yield no partial suggestions', () => {
  const small = 'function step(n) { return n + 1; }';
  for (const source of [null, 7, {}, '', '  ', 'function f( {', 'n => n+1', 'export ' + small,
    'async ' + small, small.replace('step', '*step'), small + '\nconst flag = true;',
    small + '\r', small + '//\u202e', small + '//\ud800', small + '\u2028', small.padEnd(4097)]) {
    assert.deepEqual(singleEdits(source), []);
  }
  assert.equal(singleEdits(small.padEnd(4096)).length, 1);
  const many = n => 'function shift(x) { return x' + ' + 1'.repeat(n) + '; }';
  assert.equal(singleEdits(many(24)).length, 24);
  assert.deepEqual(singleEdits(many(25)), []);
});

// The runner is a synthetic host. Never execute generated programs here.
const source = 'function canJoin(age) {\n  return age > 18;\n}';
const fixed = source.replace('> 18', '>= 18');
const failing = () => [[true, false], [false, true, true]];
const passing = () => [[true, true], [true, true, true]];
const run = (check, options) => findPatch({ source, approved: true, check, ...options });
const stop = (reason, probes) => ({ reason, probes, edit: null });

test('approval must be explicit and an unsupported or cancelled search never probes the host', async () => {
  let calls = 0;
  const check = () => { calls++; return failing(); };
  assert.deepEqual(await findPatch(), stop('inactive', 0));
  for (const options of [{ approved: 1 }, { approved: 'true' }, { approved: false }, { approved: undefined },
    { check: null }, { signal: { aborted: false } }, { signal: AbortSignal.abort() }]) {
    assert.deepEqual(await run(check, options), stop('inactive', 0));
  }
  assert.deepEqual(await run(check, { source: 'function id(x) {return x}' }), stop('unsupported', 0));
  assert.equal(calls, 0);
});

test('a single winner requires an exhaustive search and stable checks of both original and candidate', async () => {
  const seen = [];
  const { signal } = new AbortController();
  const result = await run(async (copy, current) => {
    assert.equal(current, signal);
    seen.push(copy);
    return copy === fixed ? passing() : failing();
  }, { signal });
  assert.deepEqual(seen, [source, ...singleEdits(source).map(e => e.candidate), source, fixed]);
  assert.equal(result.reason, 'review');
  assert.equal(result.probes, seen.length);
  assert.equal(result.checks, 5);
  assert.equal(result.edit.candidate, fixed);
  assert.match(result.hint, /changing > to >= at line 2, column 14 passed 5 project cases/);
  assert.ok(!result.hint.includes(source));
});

test('each baseline suite must contain both a passing and a failing assertion', async () => {
  for (const i of [0, 1]) for (const value of [true, false]) {
    const marks = failing();
    marks[i].fill(value);
    assert.deepEqual(await run(() => marks), stop('weak evidence', 1));
  }
});

test('partial corrections and two equally successful replacements produce no hint', async () => {
  assert.deepEqual(await run(copy => copy === source ? failing() : [[true, true], [true, true, false]]),
    stop('no match', 4));
  assert.deepEqual(await run(copy => copy === source ? failing() : passing()), stop('ambiguous', 3));
});

test('drifting baseline bits or a failed candidate recheck invalidate a previously unique winner', async () => {
  for (const changed of [source, fixed]) {
    const seen = new Set();
    const result = await run(copy => {
      if (copy === changed && seen.has(copy)) return [[false, true], [false, true, true]];
      seen.add(copy);
      return copy === fixed ? passing() : failing();
    });
    assert.deepEqual(result, stop('unstable', changed === source ? 5 : 6));
  }
});

test('malformed, sparse, undersized and oversized suites cannot stand in for failed assertions', async () => {
  const [a, b] = failing();
  for (const bad of [null, false, {}, [a], [a, b, b], [a, null], [a, [true, false]],
    [[false], b], [a, Array(101).fill(true)], [[true, 0], b], [a, [true, , false]],
    [a, [true, 'false', false]], [new Uint8Array([1, 0]), b]]) {
    assert.deepEqual(await run(() => bad), stop('incomplete', 1));
  }
  for (const changed of [[[true, true, true], b], [a, [true, false, false, true]]]) {
    assert.deepEqual(await run(copy => copy === source ? failing() : changed), stop('incomplete', 2));
  }
});

test('a custom iterator cannot skip a failed check or invent a passing suite', async () => {
  let reads = 0;
  const result = await run(copy => {
    if (copy !== fixed) return failing();
    const suites = passing();
    suites[1][2] = false;
    Object.defineProperty(suites[1], Symbol.iterator, {
      value: function* () { reads++; yield true; yield true; },
    });
    return suites;
  });
  assert.ok(['inactive', 'incomplete'].includes(result.reason));
  assert.equal(result.edit, null);
  assert.equal(reads, 0);
});

test('only dense own data elements count in either the two suites or their outer pair', async () => {
  for (const at of ['pair', 'first', 'second']) for (const kind of ['hole', 'inherited', 'getter', 'hidden']) {
    let reads = 0;
    const result = await run(copy => {
      if (copy !== fixed) return failing();
      const suites = passing();
      const target = at === 'pair' ? suites : suites[at === 'first' ? 0 : 1];
      const original = target[1];
      delete target[1];
      if (kind === 'inherited') {
        const prototype = Object.create(Array.prototype, { 1: { value: original } });
        Object.setPrototypeOf(target, prototype);
      }
      if (kind === 'getter') Object.defineProperty(target, '1', {
        enumerable: true, get() { reads++; return original; },
      });
      if (kind === 'hidden') Object.defineProperty(target, '1', { value: original });
      return suites;
    });
    assert.ok(['inactive', 'incomplete'].includes(result.reason), at + ' ' + kind);
    assert.equal(result.edit, null);
    assert.equal(reads, 0);
  }
});

test('the host accepts fixed-size frozen suites through 100 cases but refuses proxies', async () => {
  const complete = await run(copy => {
    const suite = () => Object.freeze([copy === fixed, ...Array(99).fill(true)]);
    return Object.freeze([suite(), suite()]);
  });
  assert.equal(complete.reason, 'review');
  assert.equal(complete.checks, 200);
  const invalid = await run(copy => {
    if (copy !== fixed) return failing();
    const suites = passing();
    suites[0] = new Proxy(suites[0], {});
    return suites;
  });
  assert.deepEqual(invalid, stop('incomplete', 4));
});

test('a runner fault or cancellation discards provisional successes including during the final probe', async () => {
  for (const at of [1, 2, 5, 6]) for (const fault of ['abort', 'throw', 'invalid']) {
    const controller = new AbortController();
    let calls = 0;
    const result = await run(async copy => {
      if (++calls === at) {
        if (fault === 'throw') throw Error('synthetic detail');
        if (fault === 'invalid') return undefined;
        controller.abort('synthetic cancellation');
      }
      return copy === fixed ? passing() : failing();
    }, { signal: controller.signal });
    assert.deepEqual(result, stop('incomplete', at));
    assert.equal(calls, at);
  }
});
