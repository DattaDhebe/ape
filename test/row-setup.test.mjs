import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../row-setup.mjs', import.meta.url));
const source = new URL('../profiles/row-hook.mjs', import.meta.url);
const script = '.ape-row.mjs';
const receipt = '.ape-row.json';
const configs = { codex: '.codex/hooks.json', claude: '.claude/settings.json' };
const options = ['--file', 'stock.json', '--key', 'sku', '--fields', 'aisle,units,bin'];
const rows = ['AA-1234', 'AB-2345', 'AC-3456', 'AD-4567'].map((sku, i) => ({
  sku, aisle: 'X-' + (23 + i), units: 5 + i, bin: 'T-' + (456 + i),
}));
const stock = JSON.stringify(rows, null, 2) + '\n';

function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isSymbolicLink() ? 'link' : entry.isDirectory() ? tree(path) : readFileSync(path)];
  }));
}

function project(t) {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'ape-row-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp);
    assert.match(basename(root), /^ape-row-[a-zA-Z0-9]+$/);
    rmSync(root, { recursive: true, maxRetries: 4 });
  });
  const cwd = join(root, 'public lookup');
  mkdirSync(cwd);
  const file = name => join(cwd, name);
  const put = (name, text) => writeFileSync(file(name), text);
  const read = name => readFileSync(file(name), 'utf8');
  const snapshot = () => tree(root);
  put('stock.json', stock);
  function run(status, args, flags = []) {
    const before = status ? snapshot() : null;
    const result = spawnSync(process.execPath, [...flags, cli, ...args], {
      cwd, windowsHide: true, encoding: 'utf8', input: 'yes\n',
    });
    assert.ifError(result.error);
    const output = result.stdout + result.stderr;
    assert.equal(result.status, status, output);
    if (before) assert.deepEqual(snapshot(), before, 'Refusal must leave the project unchanged');
    return output;
  }
  return { cwd, file, put, read, snapshot, run,
    ok: (...args) => run(0, args), refuse: (...args) => run(1, args) };
}

test('preview and install the exact command, then execute it with just the two read grants', t => {
  const { cwd, file, put, read, snapshot, ok, refuse } = project(t);
  mkdirSync(file('.codex'));
  put('.codex/config.toml', '# Keep this file.\r\n');
  put('AGENTS.md', 'Existing instructions.\n');
  const before = snapshot();
  refuse('--check');
  const preview = ok(...options);
  assert.equal(preview, ok(...options, '--dry-run', '--agent', 'both'));
  assert.match(preview, /Preview only/);
  assert.match(preview, /trusted public data/i);
  assert.match(preview, /provider/i);
  assert.match(preview, /read permission/i);
  assert.deepEqual(snapshot(), before);
  const dir = cwd.replaceAll('\\', '/');
  const hash = createHash('sha256').update(stock).digest('hex');
  const command = 'node --permission --allow-fs-read="' + dir + '/.ape-row.mjs" --allow-fs-read="' +
    dir + '/stock.json" "' + dir + '/.ape-row.mjs" stock.json sku aisle,units,bin ' + hash;
  assert.ok(preview.includes(command));
  const installed = ok(...options, '--yes');
  assert.doesNotMatch(preview + installed + read(receipt), /AA-1234|X-23|T-456|Existing instructions/);
  assert.deepEqual(readFileSync(file(script)), readFileSync(source));
  for (const name of Object.values(configs)) assert.deepEqual(JSON.parse(read(name)), {
    hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command, timeout: 5 }] }] },
  });
  const active = snapshot();
  ok('--check');
  ok(...options, '--yes');
  ok('--undo');
  assert.deepEqual(snapshot(), active);

  const hook = JSON.parse(read(configs.codex)).hooks.UserPromptSubmit[0].hooks[0];
  function submit() {
    const result = spawnSync(hook.command, { cwd, shell: true, windowsHide: true, encoding: 'utf8',
      input: JSON.stringify({ cwd, hook_event_name: 'UserPromptSubmit', prompt: 'What is the aisle for AA-1234 in stock.json?' }),
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  const output = JSON.parse(submit()).hookSpecificOutput;
  assert.equal(output.hookEventName, 'UserPromptSubmit');
  assert.match(output.additionalContext, /"sku":"AA-1234","aisle":"X-23"/);
  assert.doesNotMatch(output.additionalContext, /bin|units|AB-2345/);
  assert.deepEqual(snapshot(), active);

  // Even equivalent, valid JSON with different raw bytes needs new approval.
  const changed = stock.replaceAll('\n', '\r\n');
  put('stock.json', changed);
  assert.equal(submit(), '');
  refuse('--check');
  refuse(...options, '--yes');
  ok('--undo', '--yes');
  before[basename(cwd)]['stock.json'] = Buffer.from(changed);
  assert.deepEqual(snapshot(), before);
  ok('--undo', '--yes');
  assert.deepEqual(snapshot(), before);
});

for (const agent of Object.keys(configs)) {
  test(agent + ' setup in a target preserves other settings and undoes with the table gone', t => {
    const { file, put, read, snapshot, ok, refuse } = project(t);
    const other = agent === 'codex' ? 'claude' : 'codex';
    const target = 'other project';
    const path = name => join(target, name);
    const args = ['--target', target];
    mkdirSync(file(path(dirname(configs[other]))), { recursive: true });
    put(path(configs[other]), '{"foreign":true}');
    put(path('stock.json'), stock);
    ok(...args, ...options, '--agent', agent, '--yes');
    assert.ok(read(path(configs[agent])).includes(script));
    assert.equal(read(path(configs[other])), '{"foreign":true}');
    ok(...args, '--check');
    refuse(...args, '--agent', other, '--undo', '--yes');
    unlinkSync(file(path('stock.json')));
    refuse(...args, '--check');
    put(path('.' + agent + '/extra.txt'), 'Keep');
    ok(...args, '--undo', '--yes');
    assert.deepEqual(snapshot()['public lookup'][target], {
      ['.' + other]: { [basename(configs[other])]: Buffer.from('{"foreign":true}') },
      ['.' + agent]: { 'extra.txt': Buffer.from('Keep') },
    });
  });
}

test('existing files, linked directories and linked or malformed data block installation', t => {
  const { file, put, refuse } = project(t);
  const install = () => refuse(...options, '--yes');
  mkdirSync(file('other'));
  symlinkSync(file('other'), file('.codex'), 'junction');
  install();
  unlinkSync(file('.codex'));
  mkdirSync(file('.codex'));
  mkdirSync(file('.claude'));
  for (const name of [script, receipt, ...Object.values(configs)]) {
    put(name, '{"foreign":true}');
    install();
    unlinkSync(file(name));
  }
  linkSync(file('stock.json'), file('copy'));
  install();
  unlinkSync(file('copy'));
  for (const bytes of ['[', JSON.stringify([rows[0], rows[0], rows[2]]), stock.replace('X-23', 'unexpected text')]) {
    put('stock.json', bytes);
    assert.doesNotMatch(install(), /unexpected text|X-23|AA-1234/);
  }
  unlinkSync(file('stock.json'));
  install();
});

test('changed, missing or hardlinked managed files block check and undo before any removal', t => {
  const { file, put, read, ok, refuse } = project(t);
  ok(...options, '--yes');
  for (const name of [script, receipt, ...Object.values(configs)]) {
    const original = read(name);
    put(name, original + '\n');
    refuse('--check');
    refuse('--undo', '--yes');
    put(name, original);
    linkSync(file(name), file('copy'));
    refuse('--undo', '--yes');
    unlinkSync(file('copy'));
  }
  const prior = read(receipt);
  for (const value of [{ file: '../stock.json' }, { key: 'password' }, { fields: ['bin&units'] },
    { dataDigest: 'a'.repeat(63) + '$' }, { created: [] }]) {
    put(receipt, JSON.stringify({ ...JSON.parse(prior), ...value }, null, 2) + '\n');
    refuse('--undo', '--yes');
  }
  put(receipt, prior);
  unlinkSync(file(configs.codex));
  refuse('--check');
  refuse('--undo', '--yes');
});

test('unsafe project paths and malformed arguments fail closed', t => {
  const { file, put, refuse } = project(t);
  mkdirSync(file('unsafe$project'));
  put('unsafe$project/stock.json', stock);
  refuse(...options, '--target', 'unsafe$project', '--yes');
  mkdirSync(file('safe'));
  put('safe/stock.json', stock);
  symlinkSync(file('safe'), file('alias'), 'junction');
  refuse(...options, '--target', 'alias', '--yes');
  for (const [index, value] of [[1, '../stock.json'], [1, 'secret.json'], [1, 'stock.json&cmd'],
    [3, 'token'], [3, 'SKU'], [5, 'aisle,units,bin|cmd'], [5, 'sku,aisle'], [5, 'bin,bin']]) {
    assert.match(refuse(...options.with(index, value), '--yes'), /filename|column/);
  }
  for (const extra of [['--agent', 'all'], ['--agent=both', '--agent', 'codex'], ['--target='],
    ['--yes'], ['--key', 'sku'], ['--check'], ['--undo'], ['--dry-run'], ['--trust'], ['extra']]) {
    refuse(...options, '--yes', ...extra);
  }
  refuse('--yes');
  refuse('--check', '--undo');
});

test('a refused second settings write rolls back the first settings file and script', t => {
  const { file, run } = project(t);
  mkdirSync(file('.codex'));
  mkdirSync(file('.claude'));
  const output = run(1, [...options, '--yes'], ['--permission', '--allow-fs-read=*',
    '--allow-fs-write=' + file(script), '--allow-fs-write=' + file(configs.codex)]);
  assert.match(output, /Create \.claude\/settings\.json/);
  assert.match(output, /restricted|access.*denied|--allow-fs-write/i);
  assert.doesNotMatch(output, /Rollback incomplete/);
});
