import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { setupReporter } from '../reporter-setup.mjs';

const pkg = 'package.json';
const copy = 'ape-reporter.mjs';
const receipt = '.ape-reporter.json';
const files = [pkg, copy, receipt];
const plain = '{"scripts":{"test":"node --test"}}';
const installed = 'node --test --test-reporter=./ape-reporter.mjs';

function fixture(t) {
  const temp = fs.realpathSync(tmpdir());
  const root = fs.mkdtempSync(join(temp, 'ape-reporter-'));
  const cwd = join(root, 'test project');
  fs.mkdirSync(cwd);
  t.after(() => {
    assert.equal(dirname(fs.realpathSync(root)), temp);
    assert.match(basename(root), /^ape-reporter-[A-Za-z0-9]+$/);
    fs.rmSync(root, { recursive: true });
  });
  const file = name => join(cwd, name);
  const put = (name, data) => fs.writeFileSync(file(name), data);
  const snapshot = () => Object.fromEntries(fs.readdirSync(cwd, { withFileTypes: true }).map(entry =>
    [entry.name, entry.isFile() ? fs.readFileSync(file(entry.name)) : 'link or directory']));
  const log = [];
  t.mock.method(console, 'log', (...args) => log.push(args.join(' ')));
  const run = (...args) => setupReporter(['--target', cwd, ...args]);
  async function refuses(...args) {
    const before = snapshot();
    await assert.rejects(run(...args));
    assert.deepEqual(snapshot(), before);
  }
  return { root, cwd, file, put, snapshot, run, refuses, log };
}

test('reporter setup and undo require explicit approval, preserve unrelated bytes and store only hashes', async t => {
  const { put, snapshot, run, refuses, log } = fixture(t);
  const source = fs.readFileSync(new URL('../docs/reporter/reporter.mjs', import.meta.url));
  const original = '\uFEFF{\r\n  "note": "private café \\"test\\": }",\r\n' +
    '  "x": [{"scripts":{"test":"node --test"}}, 12345678901234567890],\r\n' +
    '  "scr\\u0069pts": { "other":"node --test", "te\\u0073t" : "node \\u002d-test" }\r\n}  ';
  put(pkg, original);
  put('AGENTS.md', 'keep these project rules');
  put('CLAUDE.md', 'keep these too');
  const before = snapshot();
  await run();
  await run('--dry-run');
  assert.deepEqual(snapshot(), before);
  assert.match(log.join('\n'), /Preview only/);
  await refuses('--check');
  await refuses('--undo', '--yes');
  await run('--yes');
  const after = snapshot();
  assert.deepEqual(after, {
    ...before, [copy]: source, [receipt]: after[receipt],
    [pkg]: Buffer.from(original.replace('node \\u002d-test"', 'node \\u002d-test --test-reporter=./ape-reporter.mjs"')),
  });
  const record = JSON.parse(after[receipt]);
  assert.deepEqual(Object.keys(record), ['version', 'original', 'installed', 'reporter']);
  for (const key of ['original', 'installed', 'reporter']) assert.match(record[key], /^[0-9a-f]{64}$/);
  assert.doesNotMatch(log.join('\n'), /private café/);
  await run('--check');
  await run('--yes');
  await run('--undo');
  await run('--undo', '--dry-run');
  assert.deepEqual(snapshot(), after);
  await run('--undo', '--yes');
  assert.deepEqual(snapshot(), before);
});

test('sample mode preserves the original test selection, hides only later passes and supports normal undo', async t => {
  const { cwd, put, snapshot, run, refuses, log } = fixture(t);
  const selection = ' --test-concurrency=1 totals.test.mjs';
  const text = plain.replace('node --test', 'node --test' + selection);
  put(pkg, text);
  put('totals.test.mjs', `
    import test from 'node:test';
    for (let i = 1; i <= 16; i++) test('total case ' + i, () => {});
    test('regression', () => { throw Error('mismatched line items'); });
  `);
  const original = snapshot();
  await run('--sample');
  assert.deepEqual(snapshot(), original);
  assert.match(log.join(' '), /first 12 ordinary passes/);
  await run('--sample', '--yes');
  const applied = snapshot();
  assert.equal(JSON.parse(applied[pkg]).scripts.test, installed + selection);
  assert.match(applied[copy].toString(), /MIT License/);
  await run('--check');
  await run('--sample', '--check');
  await run('--yes');
  assert.deepEqual(snapshot(), applied);
  const env = { ...process.env, NO_COLOR: '1' };
  delete env.NODE_TEST_CONTEXT;
  delete env.FORCE_COLOR;
  const result = spawnSync(process.execPath, JSON.parse(applied[pkg]).scripts.test.split(' ').slice(1), {
    cwd, encoding: 'utf8', windowsHide: true, timeout: 30000, env,
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /total case 12/);
  assert.doesNotMatch(result.stdout, /total case 13/);
  assert.match(result.stdout, /mismatched line items/);
  assert.match(result.stdout, /pass 16/);
  assert.match(result.stdout, /fail 1/);
  put(copy, 'changed');
  await refuses('--undo', '--yes');
  await refuses('--sample', '--check');
  put(copy, applied[copy]);
  await run('--undo', '--yes');
  assert.deepEqual(snapshot(), original);
  await run('--yes');
  await refuses('--sample', '--yes');
  await refuses('--sample', '--check');
  await run('--undo', '--yes');
  assert.deepEqual(snapshot(), original);
});

test('reporter setup rejects invalid flags, command chains and untrusted manifest structures without running scripts', async t => {
  const { put, snapshot, run, refuses, log } = fixture(t);
  await run('--help');
  assert.match(log.join(' '), /--undo/);
  assert.deepEqual(snapshot(), {});
  await refuses('--yes');
  put(pkg, plain);
  for (const args of [['--check', '--yes'], ['--yes', '--dry-run'], ['--check', '--undo'],
    ['--yes', '--yes'], ['--target', '.', '--yes'], ['--yes', 'extra'], ['--yes', '--unknown']]) {
    await refuses(...args);
  }
  for (const script of ['node --test --test-reporter=spec', installed, 'node --test && echo changed',
    'node --test\nwhoami', 'node --test ; echo changed', 'node --test | tee test.log', 'node --test file.js',
    'node --test $ARGS', 'node --test >output', 'node --test ', false, 42, ['node --test']]) {
    put(pkg, JSON.stringify({ scripts: { test: script } }));
    await refuses('--yes');
  }
  for (const invalid of [
    '{"test":"node --test"}', '[{"scripts":{"test":"node --test"}}]', '{"scripts":{"test":null}}',
    '{"scripts":{"test":"node --test","te\\u0073t":"node --test"}}',
    '{"scripts":{"test":"custom"},"scr\\u0069pts":{"test":"node --test"}}',
    '{"scripts":{"test":"node --test"},"extra":{"a":"one","a":"two"}}',
    '{"scripts":{"test":"node --test","ci":"node ./APE-REPORTER.mjs"}}',
    '{"scripts":{"test":"node --test"},"files":[".ape-report\\u0065r.json"]}',
    Buffer.concat([Buffer.from(plain), Buffer.from([255])]), ' '.repeat(1024 * 1024 - plain.length) + plain,
  ]) {
    put(pkg, invalid);
    await refuses('--yes');
  }
  put(pkg, '{"private":"do not disclose",}');
  await assert.rejects(run('--yes'), error => !error.message.includes('do not disclose'));
  assert.deepEqual(Object.keys(snapshot()), [pkg]);
});

test('reporter setup leaves collisions, later edits and missing setup files alone', async t => {
  const { put, file, snapshot, run, refuses } = fixture(t);
  put(pkg, plain);
  for (const name of [copy, receipt]) {
    put(name, name === copy ? fs.readFileSync(new URL('../reporter.mjs', import.meta.url)) : '{}');
    await refuses('--yes');
    fs.unlinkSync(file(name));
  }
  await run('--yes');
  const original = snapshot();
  for (const name of files) {
    put(name, original[name] + '\n');
    await refuses('--yes');
    await refuses('--check');
    await refuses('--undo', '--yes');
    fs.unlinkSync(file(name));
    await refuses('--undo', '--yes');
    await refuses('--yes');
    put(name, original[name]);
  }
  await run('--check');
});

test('reporter setup rejects hard links and directory junctions, including linked ancestors', async t => {
  const { file, cwd, root, put, run, refuses } = fixture(t);
  put(pkg, plain);
  const link = join(root, 'linked');
  const nested = join(cwd, 'nested');
  fs.mkdirSync(nested);
  fs.writeFileSync(join(nested, pkg), plain);
  fs.symlinkSync(cwd, link, 'junction');
  await assert.rejects(setupReporter(['--target', join(link, 'nested'), '--yes']), /without links/);
  assert.deepEqual(fs.readdirSync(nested), [pkg]);
  fs.unlinkSync(link);
  const alias = join(root, 'other-name');
  fs.linkSync(file(pkg), alias);
  await refuses('--yes');
  fs.unlinkSync(alias);
  fs.symlinkSync(nested, file(copy), 'junction');
  await refuses('--yes');
  fs.unlinkSync(file(copy));
  await run('--yes');
  for (const name of files) {
    fs.linkSync(file(name), alias);
    await refuses('--check');
    await refuses('--undo', '--yes');
    fs.unlinkSync(alias);
  }
});

test('a read-only manifest blocks setup and a staged edit preserves manifest permissions', async t => {
  const { file, put, run, refuses } = fixture(t);
  put(pkg, plain);
  fs.chmodSync(file(pkg), 0o444);
  try { await refuses('--yes'); }
  finally { fs.chmodSync(file(pkg), 0o640); }
  const mode = name => fs.statSync(file(name)).mode & 0o777;
  const original = mode(pkg);
  await run('--yes');
  assert.equal(mode(pkg), original);
  assert.equal(mode(copy) & 0o044, original & 0o044);
  await run('--undo', '--yes');
  assert.equal(mode(pkg), original);
});

test('a manual package edit during staging prevents replacement and cleans up the managed copies', async t => {
  const { put, snapshot, run } = fixture(t);
  put(pkg, plain);
  const flush = fs.fsyncSync;
  let writes = 0;
  t.mock.method(fs, 'fsyncSync', fd => {
    flush(fd);
    if (++writes === 3) put(pkg, '{"scripts":{"test":"other"}}');
  });
  await assert.rejects(run('--yes'), /File changed during setup/);
  assert.deepEqual(snapshot(), { [pkg]: Buffer.from('{"scripts":{"test":"other"}}') });
});

test('a failed manifest replacement rolls back owned files and leaves intervening edits untouched', async t => {
  const { put, snapshot, run } = fixture(t);
  put(pkg, plain);
  const errors = [];
  t.mock.method(console, 'error', (...args) => errors.push(args.join(' ')));
  t.mock.method(fs, 'renameSync', () => {
    put(copy, 'concurrent changes');
    throw new Error('simulated replacement failure');
  });
  await assert.rejects(run('--yes'), /simulated replacement failure/);
  assert.deepEqual(snapshot(), { [pkg]: Buffer.from(plain), [copy]: Buffer.from('concurrent changes') });
  assert.match(errors.join(' '), /ape-reporter\.mjs/);
});

test('an interrupted undo restores the installed script and reporter without overwriting updated files', async t => {
  const { file, put, snapshot, run } = fixture(t);
  put(pkg, plain);
  await run('--yes');
  const before = snapshot();
  const unlink = fs.unlinkSync;
  t.mock.method(fs, 'unlinkSync', path => {
    if (path !== file(receipt)) return unlink(path);
    put(receipt, 'changed');
    throw new Error('simulated deletion failure');
  });
  await assert.rejects(run('--undo', '--yes'), /simulated deletion failure/);
  assert.deepEqual(snapshot(), { ...before, [receipt]: Buffer.from('changed') });
});

test('real test script suppresses ordinary passes and preserves failures, diagnostics and exit codes', async t => {
  const { cwd, put, snapshot, run } = fixture(t);
  put(pkg, plain);
  const tests = [
    "import test from 'node:test';",
    "test('ordinary example', () => {});",
    "test('with diagnostic', t => t.diagnostic('useful detail'));",
    "test.skip('skipped example', () => {});",
  ].join('\n');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  function execute(status) {
    const script = JSON.parse(snapshot()[pkg]).scripts.test;
    assert.ok([installed, 'node --test'].includes(script));
    const child = spawnSync(process.execPath, script.split(' ').slice(1),
      { cwd, env, encoding: 'utf8', windowsHide: true, timeout: 30000 });
    assert.ifError(child.error);
    const log = child.stdout + child.stderr;
    assert.equal(child.status, status, log);
    assert.match(log, /useful detail/);
    assert.match(log, /skipped example/);
    return log;
  }
  put('demo.test.mjs', tests);
  assert.match(execute(0), /ordinary example/);
  await run('--yes');
  assert.doesNotMatch(execute(0), /ordinary example/);
  put('demo.test.mjs', tests + "\ntest('invalid example', () => { throw Error('bad input'); });");
  const failure = execute(1);
  assert.match(failure, /invalid example/);
  assert.match(failure, /bad input/);
  assert.doesNotMatch(failure, /ordinary example/);
  await run('--undo', '--yes');
  assert.match(execute(1), /ordinary example/);
});
