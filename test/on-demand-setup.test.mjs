import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, parse } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { hookCommand } from '../on-demand-setup.mjs';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const bin = fileURLToPath(new URL('../' + manifest.bin.ape, import.meta.url));
const receipt = '.ape-on-demand.json';
const script = '.ape-sibling.mjs';
const configs = { codex: '.codex/hooks.json', claude: '.claude/settings.json' };
const opt = '--on-demand';

function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isSymbolicLink() ? 'link' : entry.isDirectory() ? tree(path) : readFileSync(path)];
  }));
}

function project(t) {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'ape-hint-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp);
    assert.match(basename(root), /^ape-hint-[a-zA-Z0-9]+$/);
    rmSync(root, { recursive: true, maxRetries: 4 });
  });
  const cwd = join(root, 'sample project');
  mkdirSync(cwd);
  const file = name => join(cwd, name);
  const put = (name, text) => writeFileSync(file(name), text);
  const read = name => readFileSync(file(name), 'utf8');
  const snapshot = () => tree(root);
  function run(status, args, flags = []) {
    const before = status ? snapshot() : null;
    const r = spawnSync(process.execPath, [...flags, bin, 'setup', ...args], {
      cwd, windowsHide: true, encoding: 'utf8', input: 'yes\n',
    });
    assert.ifError(r.error);
    assert.equal(r.status, status, r.stdout + r.stderr);
    if (before) assert.deepEqual(snapshot(), before, 'Refused setup must leave the project unchanged');
    return r.stdout + r.stderr;
  }
  return { cwd, file, put, read, snapshot, run, ok: (...args) => run(0, [opt, ...args]),
    refuse: (...args) => run(1, [opt, ...args]) };
}

test('both packaged commands include the on-demand installer and the standalone hook', () => {
  assert.equal(manifest.bin.ape, 'ape-start.mjs');
  assert.equal(manifest.bin['agent-prompt-engineer'], manifest.bin.ape);
  for (const path of [manifest.bin.ape, 'on-demand-setup.mjs', 'profiles/sibling-test.mjs',
    'profiles/coding.md', 'setup-entry.mjs']) {
    assert.ok(manifest.files.includes(path), path);
    assert.ok(readFileSync(new URL('../' + path, import.meta.url)).length > 0, path);
  }
});

test('preview both clients, preserve existing rules and remove only owned files', t => {
  const { cwd, file, put, read, snapshot, ok, refuse } = project(t);
  put('AGENTS.md', '\uFEFFPrivate policy.\r\nKeep accents café.  ');
  put('CLAUDE.md', 'Local policy.\n@AGENTS.md\n');
  mkdirSync(file('.codex'));
  put('.codex/config.toml', '# Existing config\n');
  const before = snapshot();
  refuse('--check');
  const preview = ok();
  assert.equal(preview, ok('--dry-run', '--agent', 'both'));
  assert.match(preview, /Preview only/);
  assert.match(preview, /read permission for the entire project/i);
  const dir = cwd.replaceAll('\\', '/');
  const command = 'node --permission --allow-fs-read="' + dir + '" "' + dir + '/' + script + '"';
  assert.ok(preview.includes(command));
  for (const name of [script, receipt, ...Object.values(configs)]) assert.ok(preview.includes(name));
  assert.deepEqual(snapshot(), before);
  const installed = ok('--yes');
  assert.doesNotMatch(preview + installed + read(receipt), /Private policy|Local policy|Keep accents/);
  assert.equal(read(script), readFileSync(new URL('../profiles/sibling-test.mjs', import.meta.url), 'utf8'));
  for (const name of Object.values(configs)) assert.deepEqual(JSON.parse(read(name)), {
    hooks: { PostToolUse: [{ matcher: '^(apply_patch|Edit|Write)$', hooks: [{ type: 'command', command, timeout: 5 }] }] },
  });
  const active = snapshot();
  const original = before[basename(cwd)];
  for (const name of ['AGENTS.md', 'CLAUDE.md']) assert.deepEqual(active[basename(cwd)][name], original[name]);
  ok('--check');
  ok('--agent=both', '--yes');
  ok('--undo');
  ok('--undo', '--dry-run');
  assert.deepEqual(snapshot(), active);
  put('.claude/notes.txt', 'Added later');
  ok('--check');
  ok('--undo', '--yes');
  original['.claude'] = { 'notes.txt': Buffer.from('Added later') };
  assert.deepEqual(snapshot(), before);
  ok('--undo', '--yes');
  assert.deepEqual(snapshot(), before);
});

for (const agent of Object.keys(configs)) {
  test('targeted ' + agent + ' setup verifies and undoes without changing the other client', t => {
    const { file, put, snapshot, run, refuse } = project(t);
    const other = agent === 'codex' ? 'claude' : 'codex';
    const target = 'Équipe 予約';
    mkdirSync(file(join(target, dirname(configs[other]))), { recursive: true });
    put(join(target, configs[other]), '{"owned":"elsewhere"}\n');
    const before = snapshot();
    const args = ['--target', target, opt];
    run(0, [...args, '--agent', agent, '--yes']);
    const current = snapshot();
    const path = file(target);
    assert.ok(readFileSync(join(path, configs[agent]), 'utf8').includes(script));
    assert.equal(readFileSync(join(path, configs[other]), 'utf8'), '{"owned":"elsewhere"}\n');
    run(0, [...args, '--check']);
    run(0, [...args, '--yes']);
    refuse('--target', target, '--agent', other, '--undo', '--yes');
    assert.deepEqual(snapshot(), current);
    run(0, [...args, '--undo', '--yes']);
    assert.deepEqual(snapshot(), before);
  });
}

test('existing scripts, settings, receipts and active coding rules block all writes', t => {
  const { file, put, refuse } = project(t);
  for (const id of Object.keys(configs)) mkdirSync(file('.' + id));
  for (const name of [script, ...Object.values(configs), receipt]) {
    put(name, '{"foreign":true}');
    refuse('--yes');
    unlinkSync(file(name));
  }
  const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8').trim();
  for (const guide of ['AGENTS.md', 'CLAUDE.local.md', '.claude/CLAUDE.md']) {
    put(guide, 'Existing policy\n' + rule.replaceAll(' ', '  '));
    refuse('--yes');
    unlinkSync(file(guide));
  }
});

test('ordinary and on-demand setups cannot overlap in either order', t => {
  const { cwd, run, ok, refuse, snapshot } = project(t);
  const ordinary = ['--target=' + cwd, '--agent', 'both', '--yes'];
  const original = snapshot();
  run(0, ordinary);
  refuse('--yes');
  run(0, ['--undo', '--yes']);
  ok('--yes');
  run(1, ordinary);
  run(1, ['--yes', '--verify', '--agent=both']);
  ok('--undo', '--yes');
  assert.deepEqual(snapshot(), original);
});

test('tampering, missing settings and hardlinks stop verification and undo before removal', t => {
  const { file, put, read, ok, refuse } = project(t);
  ok('--yes');
  for (const path of [script, receipt, ...Object.values(configs)]) {
    const original = read(path);
    put(path, original + '\n');
    refuse('--check');
    refuse('--undo', '--yes');
    put(path, original);
    linkSync(file(path), file('other-copy'));
    refuse('--undo', '--yes');
    unlinkSync(file('other-copy'));
  }
  unlinkSync(file(configs.codex));
  refuse('--yes');
  refuse('--undo', '--yes');
});

test('unsafe paths, linked directories and malformed invocations cannot install hooks', t => {
  const { cwd, file, refuse } = project(t);
  for (const path of ['relative', homedir(), parse(cwd).root, ...['.git', '.claude', '.codex', 'CON',
    'a$b', 'a"b', 'a%b', 'two&three', 'a\nb', 'a\u200Db', 'a\uFF04b', 'bad.'].map(file)]) {
    assert.throws(() => hookCommand(path), /path|directory/);
  }
  mkdirSync(file('unsafe$dir'));
  refuse('--target', 'unsafe$dir', '--yes');
  mkdirSync(file('elsewhere'));
  symlinkSync(file('elsewhere'), file('.claude'), 'junction');
  refuse('--yes');
  unlinkSync(file('.claude'));
  for (const args of [[opt], ['--agent', 'all'], ['--target='], ['--target', 'missing'], ['--yes'],
    ['--dry-run'], ['--check'], ['--verify'], ['--local'], ['extra'], ['--agent=both', '--agent', 'codex']]) {
    refuse('--yes', ...args);
  }
  refuse('--check', '--undo');
});

test('a failed second settings write rolls back the first settings file and script', t => {
  const { file, run } = project(t);
  for (const id of Object.keys(configs)) mkdirSync(file('.' + id));
  // Only the CLI subprocess is restricted. Let its first two writes succeed,
  // then deny creation of the second client's settings during apply.
  const out = run(1, [opt, '--yes'], ['--permission', '--allow-fs-read=*',
    '--allow-fs-write=' + file(script), '--allow-fs-write=' + file(configs.codex)]);
  assert.match(out, /Create \.claude\/settings\.json/);
  assert.match(out, /restricted|access.*denied|--allow-fs-write/i);
  assert.doesNotMatch(out, /Rollback incomplete/);
});
