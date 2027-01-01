import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { setupReporter } from '../reporter-setup.mjs';
import { compact } from '../reporter.mjs';

const flag = ' --test-reporter=./ape-reporter.mjs';
const manifest = script => JSON.stringify({ scripts: { test: script } });

function project(t) {
  const temp = fs.realpathSync(tmpdir());
  const cwd = fs.mkdtempSync(join(temp, 'ape-selection-'));
  t.after(() => {
    assert.equal(dirname(fs.realpathSync(cwd)), temp);
    assert.match(basename(cwd), /^ape-selection-[A-Za-z0-9]+$/);
    fs.rmSync(cwd, { recursive: true });
  });
  const put = (name, data) => {
    const file = join(cwd, name);
    fs.mkdirSync(dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  const read = name => fs.readFileSync(join(cwd, name));
  const snapshot = () => Object.fromEntries(fs.readdirSync(cwd).map(name => [name, read(name)]));
  const setup = (...args) => setupReporter(['--target', cwd, ...args]);
  const log = [];
  t.mock.method(console, 'log', (...args) => log.push(args.join(' ')));
  return { cwd, put, read, snapshot, setup, log };
}

test('preview, install and undo retain file operands and concurrency in order', async t => {
  const { put, snapshot, setup, log } = project(t);
  for (const suffix of ['', ' --test-concurrency=999', ' a.test.js', ' ./a.spec.mjs b.test.cjs',
    ' test/a.test.mjs lib/b.spec.cjs', ' ./*.test.js', ' test/*.test.js', ' test/**/*.spec.js', ' test/**/a.test.js',
    ' --test-concurrency=1 test/a.test.mjs lib/b.spec.cjs']) {
    const original = 'node --test' + suffix;
    const installed = 'node --test' + flag + suffix;
    put('package.json', manifest(original));
    const before = snapshot();
    log.length = 0;
    await setup();
    assert.deepEqual(snapshot(), before);
    assert.match(log.join('\n'), /Preview only/);
    assert.ok(log.some(line => line.includes(installed)), installed);
    await setup('--yes');
    const after = snapshot();
    assert.deepEqual(after['package.json'], Buffer.from(manifest(installed)));
    await setup('--check');
    await setup('--yes');
    log.length = 0;
    await setup('--undo', '--dry-run');
    assert.ok(log.some(line => line.includes(original)), original);
    assert.deepEqual(snapshot(), after);
    await setup('--undo', '--yes');
    assert.deepEqual(snapshot(), before);
  }
});

test('insertion respects escaped JSON boundaries and later edits prevent undo', async t => {
  const { put, snapshot, setup } = project(t);
  const prefix = '\uFEFF{\r\n  "note": 12345678901234567890, "test": "node --test a.test.js",\r\n' +
    '  "scr\\u0069pts": { "te\\u0073t" : "no\\u0064e\\u0020--tes\\u0074';
  const suffix = '\\u0020--test-concurrency=12 test\\/a.test.mjs lib\\/b.spec.cjs" }\r\n}\r\n';
  put('package.json', prefix + suffix);
  const before = snapshot();
  await setup('--yes');
  const after = snapshot();
  assert.deepEqual(after['package.json'], Buffer.from(prefix + flag + suffix));
  await setup('--check');
  for (const edit of [suffix.replace('=12', '=2'), suffix.replace('b.spec', 'c.spec'),
    suffix.replace('lib\\/', 'lib/')]) {
    put('package.json', prefix + flag + edit);
    const changed = snapshot();
    for (const args of [['--check'], ['--yes'], ['--undo', '--yes']]) {
      await assert.rejects(setup(...args));
      assert.deepEqual(snapshot(), changed);
    }
  }
  put('package.json', after['package.json']);
  await setup('--undo', '--yes');
  assert.deepEqual(snapshot(), before);
});

test('unsupported flags, unsafe paths and shell syntax leave the project untouched', async t => {
  const { put, setup, snapshot } = project(t);
  for (const operand of [
    'file.js', 'test/file.mjs', 'a.test.ts', 'a.spec.js.bak', '-a.test.js', '--watch', '-- a.test.js',
    '--test-reporter=spec a.test.js', 'a.test.js --test-reporter=dot', '--test-concurrency=1 --test-concurrency=1',
    '--test-concurrency 2', 'a.test.js --test-concurrency=2', '--test-concurrency=0', '--test-concurrency=01',
    '--test-concurrency=-1', '--test-concurrency=1000', '--test-concurrency=1.5', '--test-concurrency=2x',
    '/root/a.test.js', 'C:/a.test.js', 'test\\a.test.js', '../a.test.js', 'test/../a.test.js', 'test//a.test.js',
    '*.test.js', '**/*.spec.js', 'test/a*.test.js', 'test/*/a.test.js', 'test/**.spec.js', 'test/?.test.js',
    'test/[ab].spec.js', 'test/{a,b}.test.js', '"test/*.test.js"', "'a.test.js'", '$TEST.test.js',
    '%TEST%.test.js', 'a.test.js && echo b.test.js', 'a.test.js|b.test.js', 'a.test.js;echo b.test.js',
    'a.test.js>log.test.js', '$(echo).test.js', ' a.test.js', 'a.test.js ', 'a.test.js  b.spec.js',
    'a.test.js\tb.spec.js', 'a.test.js\nb.spec.js', 'a.test.js\n', 'a.test.js\u00a0b.spec.js',
  ]) {
    put('package.json', manifest('node --test ' + operand));
    const before = snapshot();
    await assert.rejects(setup('--yes'), operand);
    assert.deepEqual(snapshot(), before);
  }
});

test('a concurrent file event between start and pass keeps the test visible', async () => {
  const data = { name: 'ordinary pass', file: 'a.test.js', line: 2, column: 1, nesting: 0 };
  const start = { type: 'test:start', data };
  const pass = { type: 'test:pass', data: { ...data, details: { type: 'test' } } };
  const end = { type: 'test:summary', data: { success: true } };
  const other = { type: 'test:enqueue', data: { name: 'with details', file: 'b.test.js', nesting: 0 } };
  const mixed = [start, other, pass, end];
  assert.deepEqual(await Array.fromAsync(compact(mixed)), mixed);
  assert.deepEqual(await Array.fromAsync(compact([start, pass, other, end])), [other, end]);
});

for (const [selection, files, failure] of [
  ['test/a.test.mjs lib/b.spec.cjs', ['test/a.test.mjs', 'lib/b.spec.cjs'], false],
  ['test/*.test.js', ['test/a.test.js', 'test/b.test.js'], true],
  ['--test-concurrency=1 test/**/*.spec.js', ['test/sub/a.spec.js', 'test/sub/b.spec.js'], false],
]) {
  test('real Node selection preserves results for ' + selection, async t => {
    const { cwd, put, read, setup } = project(t);
    put('package.json', manifest('node --test ' + selection));
    put('unrelated.test.cjs', "throw Error('unrelated failure');");
    const common = "const test = require('node:test');\n";
    put(files[0], (files[0].endsWith('.mjs') ? "import test from 'node:test';\n" : common) +
      "test('ordinary pass', () => {});");
    put(files[1], common + "test('with details', t => t.diagnostic('selected diagnostic'));\n" +
      (failure ? "test('broken example', () => { throw Error('selected failure'); });" : ''));
    const env = { ...process.env, NO_COLOR: '1' };
    for (const key of ['NODE_TEST_CONTEXT', 'NODE_OPTIONS', 'FORCE_COLOR']) delete env[key];
    function execute(installed, serial) {
      const script = JSON.parse(read('package.json')).scripts.test;
      assert.equal(script, 'node --test' + (installed ? flag : '') + ' ' + selection);
      const args = script.split(' ').slice(1);
      if (serial && !selection.startsWith('--test-concurrency=')) args.splice(1, 0, '--test-concurrency=1');
      const child = spawnSync(process.execPath, args,
        { cwd, env, encoding: 'utf8', timeout: 30000, windowsHide: true });
      assert.ifError(child.error);
      const output = child.stdout + child.stderr;
      assert.equal(child.status, Number(failure), output);
      assert.doesNotMatch(output, /unrelated failure/);
      // Concurrent files can separate start and pass. Check suppression
      // with one file at a time and check the actual command's results too.
      if (serial || !installed) assert.equal(output.includes('ordinary pass'), !installed, output);
      for (const text of ['selected diagnostic', 'pass 2', 'fail ' + Number(failure),
        'tests ' + (2 + Number(failure)), ...(failure ? ['broken example', 'selected failure'] : [])]) {
        assert.ok(output.includes(text), output);
      }
    }
    const parallel = !selection.startsWith('--test-concurrency=');
    if (parallel) execute(false, false);
    execute(false, true);
    await setup('--yes');
    if (parallel) execute(true, false);
    execute(true, true);
  });
}
