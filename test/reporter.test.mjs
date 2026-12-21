import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compact } from '../reporter.mjs';

const start = { type: 'test:start', data: { name: 'example', file: 'a', line: 1, column: 2, nesting: 0 } };
const pass = { type: 'test:pass', data: { ...start.data, details: { type: 'test' } } };
const end = { type: 'test:summary', data: { success: true } };
const run = events => Array.fromAsync(compact(events));

test('compact reporter drops only adjacent ordinary passes, keeping user output and run totals', async () => {
  const log = { type: 'test:stdout', data: { message: '✔ fake name (22ms)' } };
  const error = { type: 'test:stderr', data: { message: 'warning' } };
  assert.deepEqual(await run([log, start, pass, start, pass, error, end]), [log, error, end]);
  const diagnostic = { type: 'test:diagnostic', data: { file: 'a', message: 'Details on the last test' } };
  for (const events of [[start, pass, diagnostic, end], [start, log, pass, end], [start], [pass], [start, pass],
    [start, { type: 'test:fail', data: pass.data }, end]]) {
    assert.deepEqual(await run(events), events);
  }
  for (const change of [{ todo: true }, { skip: '' }, { details: { type: 'suite' } }, { details: {} },
    { details: { type: 'test', error: {} } }, { file: 'b' }, { name: 'unrelated' }, { nesting: 1 }, { testId: 2 }]) {
    const events = [start, { ...pass, data: { ...pass.data, ...change } }, end];
    assert.deepEqual(await run(events), events);
  }
});

function pair(t, code, flags = []) {
  const cwd = mkdtempSync(join(tmpdir(), 'ape test output '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  writeFileSync(join(cwd, 'reporter.mjs'), readFileSync(new URL('../reporter.mjs', import.meta.url)));
  writeFileSync(join(cwd, 'examples.mjs'), "import {test,describe} from 'node:test';\n" + code);
  // Render twice from the same execution. Durations and stack traces match
  // exactly. The reporter cannot change the exit code or retry a test.
  const child = spawnSync(process.execPath, ['--test', ...flags,
    '--test-reporter=spec', '--test-reporter-destination=full.txt',
    '--test-reporter=./reporter.mjs', '--test-reporter-destination=short.txt', 'examples.mjs'],
  { cwd, env, windowsHide: true, encoding: 'utf8', timeout: 30000 });
  assert.ifError(child.error);
  assert.equal(child.stderr, '');
  const read = name => readFileSync(join(cwd, name + '.txt'), 'utf8');
  return { status: child.status, full: read('full'), short: read('short') };
}

test('a real passing run keeps warning text, summary, skips, TODOs and diagnostics', t => {
  const { status, full, short } = pair(t, `
    test('ordinary pass', () => {});
    test('another success', () => console.error('warning still visible'));
    test('with details', t => t.diagnostic('important diagnostic'));
    test('skipped case', t => t.skip('platform missing'));
    test.todo('future case');
  `);
  assert.equal(status, 0);
  assert.ok(full.includes('ordinary pass'));
  assert.ok(!short.includes('ordinary pass'));
  for (const token of ['warning still visible', 'important diagnostic', 'skipped case', 'platform missing',
    'future case', 'tests 5', 'pass 3', 'fail 0', 'skipped 1', 'todo 1']) assert.ok(short.includes(token), token);
  assert.ok(Buffer.byteLength(short) < Buffer.byteLength(full));
});

test('failure traces and parent suites survive, including a failure after a passing sibling', t => {
  const { status, full, short } = pair(t, `
    describe('cart', () => {
      test('empty cart', () => {});
      test('invalid coupon', () => { throw Error('discount exceeds total'); });
    });
    test('other failure', () => { throw Error('receipt missing'); });
  `);
  assert.equal(status, 1);
  assert.ok(full.includes('empty cart') && !short.includes('empty cart'));
  for (const token of ['cart', 'invalid coupon', 'discount exceeds total', 'other failure', 'receipt missing', 'fail 2']) {
    assert.ok(short.includes(token), token);
  }
  assert.equal(short, full.split('\n').filter(line => !line.includes('empty cart')).join('\n'));
});

test('Node retains cancellation and timeout details even when no test succeeds', t => {
  const { status, full, short } = pair(t, `
    test('never finishes', { timeout: 20 }, async () => {
      await new Promise(resolve => setTimeout(resolve, 80));
    });
  `);
  assert.equal(status, 1);
  assert.ok(short.includes('never finishes'));
  assert.equal(short, full);
});
