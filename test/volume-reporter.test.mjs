import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import report, { keep, sample } from '../profiles/sample-reporter.mjs';

const notice = 'APE hides further ordinary passes. Failures and totals remain visible.';
const summary = { type: 'test:summary', data: { success: true } };
const render = events => Array.fromAsync(sample(events));
function pair(n, nesting = 0) {
  const data = { name: 'check ' + n, testId: n, file: 'cases.mjs', line: n, column: 1, nesting };
  return [{ type: 'test:start', data }, { type: 'test:pass', data: { ...data, details: { type: 'test' } } }];
}
const ordinary = n => Array.from({ length: n }, (_, i) => pair(i + 1)).flat();

test('volume reporter preserves short runs and emits exactly one notice at the first omitted pass', async () => {
  assert.equal(keep, 12);
  for (const size of [0, 1, keep - 1, keep]) {
    const events = [...ordinary(size), summary];
    assert.deepEqual(await render(events), events);
  }
  const expected = [...ordinary(keep), { type: 'test:diagnostic', data: { nesting: 0, message: notice } }, summary];
  for (const size of [keep + 1, keep + 2, 500]) {
    assert.deepEqual(await render([...ordinary(size), summary]), expected);
  }
  assert.deepEqual(await render([...pair(1), summary]), [...pair(1), summary]);
});

test('eligibility excludes skipped, TODO, errored, nested suite and malformed or unmatched events', async () => {
  const [start, pass] = pair(91);
  const warning = { type: 'test:stderr', data: { message: 'warning' } };
  const mismatch = [
    { name: 'different' }, { file: 'other.mjs' }, { line: 92 }, { nesting: 1 }, { column: 4 },
    { testId: 92 }, { testId: undefined }, { todo: true }, { skip: '' }, { details: {} },
    { details: { type: 'suite' } }, { details: { type: 'test', error: Error('unexpected') } },
  ].flatMap(change => [start, { ...pass, data: { ...pass.data, ...change } }]);
  const uncertain = [
    ...mismatch, start, warning, pass, start, { type: 'test:fail', data: pass.data },
    start, { type: 'test:pass' }, { type: 'test:start' }, pass, start, start, warning, pass,
  ];
  for (const events of [[...uncertain, ...ordinary(keep), summary], [...ordinary(keep), ...uncertain, summary]]) {
    assert.deepEqual(await render(events), events);
  }
  for (const tail of [[start], [pass], [start, pass], [start, start], [start, warning, pass]]) {
    const events = [...ordinary(keep), ...tail];
    assert.deepEqual(await render(events), events);
  }
});

test('a file diagnostic keeps its test visible even after sampling starts, with other output in order', async () => {
  const diagnostic = { type: 'test:diagnostic', data: { file: 'cases.mjs', message: 'inspect these values' } };
  const details = [...pair(13), diagnostic];
  const events = [...ordinary(keep), ...details, summary];
  assert.deepEqual(await render(events), events);
  const before = [...ordinary(keep), ...details, { type: 'test:stdout', data: { message: '✔ example (7ms)' } }];
  const after = [...pair(15), diagnostic, { type: 'test:stderr', data: { message: 'warning' } }, summary];
  const actual = await render([...before, ...pair(14), ...after]);
  assert.deepEqual(actual, [...before, { type: 'test:diagnostic', data: { nesting: 0, message: notice } }, ...after]);
});

test('an upstream exception reaches both the sampler and Node renderer', async () => {
  async function* broken() {
    yield* ordinary(keep + 2);
    throw Error('interrupted event stream');
  }
  for (const transform of [sample, report]) {
    await assert.rejects(Array.fromAsync(transform(broken())), /interrupted event stream/);
  }
});

// Both reporters observe the same execution, so timings, locations and traces
// can be checked byte for byte without filtering volatile fields.
function compare(t, body) {
  const cwd = mkdtempSync(join(tmpdir(), 'ape-volume-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  copyFileSync(new URL('../profiles/sample-reporter.mjs', import.meta.url), join(cwd, 'sample.mjs'));
  writeFileSync(join(cwd, 'cases.mjs'), "import { describe, test } from 'node:test';\n" + body);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const child = spawnSync(process.execPath, ['--test',
    '--test-reporter=spec', '--test-reporter-destination=spec.txt',
    '--test-reporter=./sample.mjs', '--test-reporter-destination=sample.txt', 'cases.mjs'],
  { cwd, env, windowsHide: true, encoding: 'utf8', timeout: 30000 });
  assert.ifError(child.error);
  assert.equal(child.stderr, '');
  const read = file => readFileSync(join(cwd, file), 'utf8');
  return { status: child.status, full: read('spec.txt'), sampled: read('sample.txt') };
}

test('real Node output matches spec exactly through the threshold', t => {
  const { status, full, sampled } = compare(t, `
    for (let i = 1; i <= 12; i++) test('ordinary number ' + i, () => {});
    test.skip('requires a fixture');
    test.todo('future behavior');
  `);
  assert.equal(status, 0);
  assert.match(full, /ordinary number 12/);
  assert.equal(sampled, full);
});

test('real Node output preserves nested failures, stack, diagnostics, skips, TODOs and totals', t => {
  const { status, full, sampled } = compare(t, `
    for (let i = 1; i <= 12; i++) test('ordinary number ' + i, () => {});
    test('omitted alpha', () => {});
    describe('invoice', () => {
      test('omitted beta', () => {});
      test('details visible', t => t.diagnostic('important context'));
      test('bad total', () => { throw Error('wrong subtotal'); });
    });
    test('skipped rate', t => t.skip('unavailable rate'));
    test.todo('new currency');
    test('omitted gamma', () => {});
  `);
  assert.equal(status, 1);
  assert.equal(sampled.split(notice).length - 1, 1);
  for (const text of ['omitted alpha', 'omitted beta', 'omitted gamma']) {
    assert.ok(full.includes(text), text);
    assert.ok(!sampled.includes(text), text);
  }
  for (const text of ['ordinary number 12', 'invoice', 'details visible', 'important context', 'bad total',
    'wrong subtotal', 'cases.mjs', 'skipped rate', 'unavailable rate', 'new currency', 'fail 1', 'todo 1']) {
    assert.ok(sampled.includes(text), text);
  }
  const without = (text, token) => text.split('\n').filter(line => !line.includes(token)).join('\n');
  assert.equal(without(sampled, notice), without(full, 'omitted '));
});
