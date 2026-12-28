import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withProject } from '../scripts/check-setup.mjs';

const cli = fileURLToPath(new URL('../ape-cli.mjs', import.meta.url));
const target = 'src.mjs', focused = 'focused.mjs', extra = 'extra.mjs';
const flags = ['--target', target, '--test', focused];
const edit = "fs.writeFileSync('src.mjs', 'after');";
const agent = "const fs = require('node:fs'); fs.appendFileSync('runs', 'agent\\n'); console.log('agent result');";
const suite = name => `import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
const state = fs.readFileSync('src.mjs','utf8');
fs.appendFileSync('runs', '${name} ' + state + '\\n');
console.log('PRIVATE STDOUT');
console.error('PRIVATE STDERR');
`;
const check = "test('PRIVATE CASE', () => assert.equal(state, 'after'));\n";
const regression = suite('extra') + check +
  "test('PRIVATE ENV', () => assert.equal(process.env.APE_PROOF_FIXTURE, undefined));\n";

function trial(work) {
  return withProject(({ cwd, options }) => {
    const path = name => join(cwd, name);
    const put = (name, text) => writeFileSync(path(name), text);
    const read = name => existsSync(path(name)) ? readFileSync(path(name), 'utf8') : null;
    put(target, 'before');
    put(focused, suite('focused') + check);
    put(extra, regression);
    function call(expected, ...args) {
      const result = spawnSync(process.execPath, [cli, 'proof', 'run', ...args], {
        ...options, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 40000,
        env: { ...options.env, APE_PROOF_FIXTURE: 'VALUE', NODE_TEST_CONTEXT: 'child-v8' },
      });
      assert.ifError(result.error);
      const out = result.stdout.replaceAll('\r\n', '\n').trimEnd();
      const err = result.stderr.replaceAll('\r\n', '\n').trimEnd();
      assert.equal(result.status, expected, 'Unexpected exit ' + result.status + '\n' + out + '\n' + err);
      assert.doesNotMatch(out + err, /PRIVATE|node:internal|ERR_ASSERTION/);
      return { out, err };
    }
    const run = (code, program = edit, ...extras) => call(code, ...flags, '--regression', extra, ...extras,
      '--yes', '--', process.execPath, '-e', agent + program);
    return work({ path, put, read, call, run });
  });
}

test('help and preview identify the optional regression suite without launching anything', () =>
  trial(({ call, put, read }) => {
    assert.match(call(0, '--help').out, /--regression/);
    for (const name of [extra, 'extra.js', 'extra.cjs']) {
      if (name !== extra) put(name, "require('node:test').test('PRIVATE CASE', () => {});");
      const { out, err } = call(0, ...flags, '--regression=' + name, '--before', '--',
        process.execPath, '-e', agent + edit, 'PRIVATE REQUEST');
      assert.match(out, /regression/i);
      for (const file of [target, focused, name]) assert.ok(out.includes(file));
      assert.equal(err, '');
    }
    assert.equal(read(target), 'before');
    assert.equal(read('runs'), null);
  }));

test('only the focused tests run before launch and regression runs once after a passing repair', () =>
  trial(({ run, read }) => {
    const { out, err } = run(0, edit, '--before');
    assert.equal(out, 'agent result');
    assert.match(err, /regression.*PASS.*2 total, 2 passed/i);
    assert.equal(read('runs'), 'focused before\nagent\nfocused after\nextra after\n');
  }));

test('a failed regression returns failure with separate counts and no retry', () =>
  trial(({ run, put, read }) => {
    put(extra, regression + "test('PRIVATE FAILURE', () => assert.fail('PRIVATE DETAIL'));\n");
    const { out, err } = run(1);
    assert.equal(out, 'agent result');
    assert.match(err, /PASS.*1 total, 1 passed/);
    assert.match(err, /regression.*FAIL.*3 total, 2 passed, 1 failed/i);
    assert.equal(read('runs'), 'agent\nfocused after\nextra after\n');
  }));

test('empty and incomplete regression suites cannot certify a repair', () =>
  trial(({ run, put, read }) => {
    for (const cases of ['', check + "test.skip('PRIVATE OMITTED', () => {});"]) {
      put(target, 'before');
      put(extra, suite('extra') + cases);
      run(1);
    }
    assert.equal(read('runs'), 'agent\nfocused after\nextra after\n'.repeat(2));
  }));

test('an unsuccessful agent, unchanged target or non-passing focused suite prevents regression', () =>
  trial(({ run, put, read }) => {
    run(7, edit + 'process.exit(7)');
    put(target, 'before');
    run(1, '');
    run(1, edit.replace('after', 'wrong'));
    put(focused, suite('focused') + check + "test.todo('PRIVATE TODO');\n");
    run(1);
    assert.equal(read('runs'), 'agent\nagent\nagent\nfocused wrong\nagent\nfocused after\n');
  }));

test('a change to the approved regression file stops verification before it can run', () =>
  trial(({ run, put, read }) => {
    const modify = "fs.appendFileSync('extra.mjs', '\\n');";
    run(1, edit + modify);
    assert.equal(read('runs'), 'agent\n');
    put(target, 'before');
    put(focused, suite('focused') + check + modify);
    run(1, edit, '--before');
    assert.equal(read('runs'), 'agent\nfocused before\n');
    assert.equal(read(target), 'before');
  }));

test('regression cannot change the target or either suite and still report success', () =>
  trial(({ run, put, read }) => {
    for (const file of [target, focused, extra]) {
      put(target, 'before');
      put(extra, regression + `fs.appendFileSync('${file}', '\\n');\n`);
      assert.doesNotMatch(run(1).err, /\bPASS\b/);
    }
    assert.equal(read('runs'), 'agent\nfocused after\nextra after\n'.repeat(3));
  }));

test('invalid, duplicate, aliased or ignored regression paths fail before launch', () =>
  trial(({ call, path, put, read }) => {
    const refuse = (...args) => call(2, ...flags, ...args, '--before', '--yes', '--', process.execPath, '-e', agent + edit);
    put('extra.txt', regression);
    for (const name of [target, focused, 'FOCUSED.mjs', 'extra.txt', 'missing.mjs', '../extra.mjs']) {
      refuse('--regression', name);
    }
    refuse('--regression=');
    refuse('--regression', extra, '--regression', extra);
    put('.gitignore', extra + '\n');
    refuse('--regression', extra);
    put('.gitignore', '');
    linkSync(path(extra), path('alias.mjs'));
    refuse('--regression', extra);
    assert.equal(read('runs'), null);
    assert.equal(read(target), 'before');
  }));

// One change per candidate. Each faulty edit passes the actual focused
// exercise and fails a different case in its optional second suite.
const solution = `export function createSaveButton(send) {
  let busy = false;
  return async function save(text) {
    if (busy) return;
    busy = true;
    try { return await send(text); }
    finally { busy = false; }
  };
}`;
for (const [label, candidate] of [
  ['saves once per button until the request settles', solution],
  ['ignores later saves of identical text', solution.replace('let busy', 'let last; let busy')
    .replace('return await send(text);', 'if (last === text) return; const value = await send(text); last = text; return value;')],
  ['locks all buttons sharing a sender', solution.replace('let busy = false;', '').replaceAll('busy', 'send.busy')],
  ['leaves retries unprotected', solution.replace('let busy', 'let failed = false; let busy')
    .replace('if (busy)', 'if (failed) return send(text); if (busy)')
    .replace('finally', 'catch (err) { failed = true; throw err; } finally')],
]) {
  test('Save button with regression tests · ' + label, () => trial(({ put, call }) => {
    for (const file of ['save.mjs', 'suite.mjs', 'check.mjs', 'regression.mjs']) {
      put(file, readFileSync(new URL('../examples/save-button/' + file, import.meta.url)));
    }
    const correct = candidate === solution;
    const { err } = call(correct ? 0 : 1, '--target', 'save.mjs', '--test', 'suite.mjs',
      '--regression', 'regression.mjs', '--before', '--yes', '--', process.execPath,
      '-e', "require('fs').writeFileSync('save.mjs', process.argv[1]);", candidate);
    assert.match(err, /before save\) FAIL\. 1 total, 0 passed/);
    assert.match(err, /after save\) PASS\. 1 total, 1 passed/);
    assert.match(err, correct ? /Regression.*PASS\. 3 total, 3 passed/ : /Regression.*FAIL\. 3 total, 2 passed, 1 failed/);

    // Every candidate passes the focused suite. The combined check must
    // still launch for each broken candidate and skip the correct one.
    put('all.mjs', readFileSync(new URL('../examples/save-button/all.mjs', import.meta.url)));
    const next = call(correct ? 1 : 0, '--target', 'save.mjs', '--test', 'all.mjs', '--require-failure',
      '--guard', 'check.mjs', '--guard', 'suite.mjs', '--guard', 'regression.mjs',
      '--yes', '--', process.execPath, '-e', "require('fs').writeFileSync('save.mjs', process.argv[1]);", solution);
    if (correct) assert.match(next.err, /No failing assertion.*not launched/);
    else {
      assert.match(next.err, /before save\) FAIL\. 4 total, 3 passed/);
      assert.match(next.err, /after save\) PASS\. 4 total, 4 passed/);
    }
  }));
}
