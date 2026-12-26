import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync, linkSync, mkdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { withProject } from '../scripts/check-setup.mjs';

const module = new URL('../proof-run.mjs', import.meta.url);
const invoke = 'import {runProject} from ' + JSON.stringify(module.href) +
  '; process.exitCode = await runProject(process.argv.slice(1))';
const target = 'src/cart.js', suite = 'test/cart.test.mjs';
const flags = ['--target', target, '--test', suite];
const edit = "require('node:fs').writeFileSync('src/cart.js','after')";
const spec = `import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
const state = fs.readFileSync('src/cart.js','utf8');
fs.appendFileSync('runs',state + '\\n');
console.log('PRIVATE TEST OUTPUT');
assert.equal(process.env.APE_PROOF_FIXTURE, undefined);
test('PRIVATE CASE', () => assert.equal(state, 'after'));
test('PRIVATE SECOND', () => assert.ok(state));
`;

function trial(work) {
  return withProject(({ cwd, options }) => {
    const path = name => join(cwd, name);
    const put = (name, text) => writeFileSync(path(name), text);
    const read = name => existsSync(path(name)) ? readFileSync(path(name), 'utf8') : null;
    mkdirSync(path('src'));
    mkdirSync(path('test'));
    put(target, 'before');
    put(suite, spec);
    function call(expected, ...args) {
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', invoke, '--', ...args], {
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
    const run = (code, program = edit, ...extras) =>
      call(code, ...flags, ...extras, '--yes', '--', process.execPath, '-e', program);
    return work({ path, put, read, call, run });
  });
}

test('help and preview never run the test or agent, or echo command arguments', () =>
  trial(({ call, read }) => {
    assert.match(call(0, '--help').out, /cannot see manual test calls/);
    const { out, err } = call(0, ...flags, '--before', '--', process.execPath, '-e', edit, 'PRIVATE REQUEST');
    assert.match(out, /Preview only[\s\S]*before launch/);
    assert.equal(err, '');
    assert.equal(read(target), 'before');
    assert.equal(read('runs'), null);
  }));

test('before and after test failures or passes are attributed to the host and kept off agent stdout', () =>
  trial(({ run, read }) => {
    const script = `const fs = require('node:fs');
      if (process.env.APE_PROOF_FIXTURE !== 'VALUE' || fs.readFileSync('runs','utf8') !== 'before\\n') process.exit(9);
      console.log('agent result');
      ` + edit;
    const { out, err } = run(0, script, '--before');
    assert.equal(out, 'agent result');
    assert.equal(err, 'Host · Project tests (before save) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.\n' +
      'Host · Project tests (after save) PASS. 2 total, 2 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.');
    assert.equal(read('runs'), 'before\nafter\n');
  }));

test('literal arguments are unchanged and only the final version is tested by default', () =>
  trial(({ call, read }) => {
    const script = "console.log(JSON.stringify(process.argv.slice(1))); " + edit.replace('after', 'intermediate') + '; ' + edit;
    const tail = ['--before', 'two words', 'hello & bye', '$value', '"quotes"', '--'];
    const { out, err } = call(0, '--target=' + target, '--test=' + suite, '--yes', '--', 'node',
      '-e', script, '--', ...tail);
    assert.deepEqual(JSON.parse(out), tail);
    assert.match(err, /after save\) PASS/);
    assert.doesNotMatch(err, /before save/);
    assert.equal(read('runs'), 'after\n');
  }));

test('require registered tests and matching totals when both versions run', () =>
  trial(({ run, put, read }) => {
    put(suite, '// No tests registered\n');
    assert.doesNotMatch(run(1, edit, '--before').err, /Host ·/);
    assert.equal(read(target), 'before');
    assert.doesNotMatch(run(1).err, /Host ·/);
    put(target, 'before');
    put(suite, spec + "if (state === 'before') test('extra', () => {});\n");
    assert.match(run(1, edit, '--before').err, /count changed/);
    put(target, 'before');
    put(suite, spec.slice(0, spec.indexOf("test('PRIVATE SECOND")));
    assert.match(run(0, edit, '--before').err, /PASS\. 1 total/);
  }));

test('failed, skipped and TODO final results never pass', () =>
  trial(({ run, read, put }) => {
    assert.match(run(1, edit.replace('after', 'wrong')).err, /after save\) FAIL/);
    for (const mode of ['skip', 'todo']) {
      put(target, 'before');
      put(suite, spec + `test.` + mode + "('PRIVATE OMITTED', () => {});\n");
      assert.match(run(1).err, /after save\) INCOMPLETE/);
    }
    assert.equal(read('runs'), 'wrong\nafter\nafter\n');
  }));

test('no follow-up runs on failure, termination, no edit, equal bytes or a changed suite', () =>
  trial(({ run, read, put }) => {
    assert.match(run(7, edit + '; process.exit(7)').err, /did not complete/);
    if (process.platform !== 'win32') {
      assert.match(run(1, edit + "; process.kill(process.pid,'SIGTERM')").err, /did not complete/);
    }
    put(target, 'before');
    assert.match(run(1, 'void 0').err, /unchanged/);
    assert.match(run(1, edit.replace('after', 'before')).err, /unchanged/);
    assert.match(run(1, edit + "; require('node:fs').appendFileSync('test/cart.test.mjs','\\n')").err, /Test file changed/);
    assert.equal(read('runs'), null);
  }));

test('an unsafe or changed snapshot during tests invalidates the receipt', () =>
  trial(({ run, read, put }) => {
    put(suite, spec + "fs.appendFileSync('src/cart.js', 'changed');\n");
    const pre = run(1, edit, '--before');
    assert.doesNotMatch(pre.err, /Host ·/);
    assert.equal(read(target), 'beforechanged');
    assert.equal(read('runs'), 'before\n');
    assert.doesNotMatch(run(1).err, /Host ·/);
    assert.equal(read('runs'), 'before\nafter\n');
    put(suite, spec + "fs.appendFileSync('test/cart.test.mjs','\\n');\n");
    put(target, 'before');
    assert.doesNotMatch(run(1).err, /Host ·/);
  }));

test('overflow and ambiguous TAP output never launch an agent after the initial check', () =>
  trial(({ put, read, run }) => {
    put(suite, spec + "console.log('X'.repeat(1100000));\n");
    assert.doesNotMatch(run(1, edit, '--before').err, /Host ·/);
    assert.equal(read(target), 'before');
    put(suite, spec + "console.log('tests 1');\n");
    assert.doesNotMatch(run(1, edit, '--before').err, /Host ·/);
    assert.equal(read(target), 'before');
  }));

test('malformed options, ambiguous paths and shell launchers fail before execution', () =>
  trial(({ call, path, read }) => {
    const tail = ['--yes', '--', process.execPath, '-e', edit];
    for (const invalid of [
      [], ['--before'], [...flags, '--bad'], [...flags, '--target', target], [...flags, '--yes'],
      ['--target', target, '--test', target], ['--target', target, '--test', 'test/*.test.mjs'],
      ['--target', target, '--test', 'test/cart.txt'],
      ...['src/../src/cart.js', 'src/Cart.js', 'src//cart.js', 'src/missing.js', 'src', path(target),
        'src/cart.js:log', 'src\\cart.js', 'test/cart.test.mjs'].map(name => ['--target', name, '--test', suite]),
    ]) call(2, ...invalid, ...tail);
    call(2, ...flags, '--yes');
    for (const name of ['cmd.exe', 'powershell', 'sh', 'bad.cmd', 'bad.bat', './agent', path(target)]) {
      call(2, ...flags, '--yes', '--', name, '-e', edit);
    }
    assert.equal(read(target), 'before');
    assert.equal(read('runs'), null);
  }));

test('ignored files, hard links, directory links and oversized targets are rejected', () =>
  trial(({ path, read, put, call }) => {
    const refuse = (name = target) =>
      call(2, '--target', name, '--test', suite, '--before', '--yes', '--', process.execPath, '-e', edit);
    for (const file of [target, suite]) {
      put('.gitignore', file + '\n');
      assert.match(refuse().err, /ignore rules/);
      unlinkSync(path('.gitignore'));
      linkSync(path(file), path('alias'));
      assert.match(refuse().err, /unlinked/);
      unlinkSync(path('alias'));
    }
    symlinkSync(path('src'), path('other'), process.platform === 'win32' ? 'junction' : 'dir');
    refuse('other/cart.js');
    put('big.js', Buffer.alloc(4194305));
    refuse('big.js');
    assert.equal(read(target), 'before');
    assert.equal(read('runs'), null);
  }));
