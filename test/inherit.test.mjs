import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { planSetup } from '../inherit.mjs';

const cli = fileURLToPath(new URL('../ape.mjs', import.meta.url));
const profile = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8');
const rule = profile.trim();
const receipt = '.agent-prompt-engineer.json';

function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isDirectory() ? tree(path) : entry.isFile() ? readFileSync(path) : 'link'];
  }));
}

function fixture(t) {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'ape-coding-'));
  const cwd = join(root, 'test project');
  mkdirSync(cwd);
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp);
    assert.match(basename(root), /^ape-coding-[a-zA-Z0-9]+$/);
    rmSync(root, { recursive: true });
  });
  const file = name => join(cwd, name);
  const put = (name, value) => writeFileSync(file(name), value);
  const read = name => readFileSync(file(name), 'utf8');
  const snapshot = () => tree(cwd);
  function run(status, ...args) {
    const result = spawnSync(process.execPath, [cli, 'setup', ...args], { cwd, encoding: 'utf8', input: 'yes\n' });
    if (result.error) throw result.error;
    assert.equal(result.status, status, result.stdout + result.stderr);
    return result.stdout + result.stderr;
  }
  function refuses(...args) {
    const before = snapshot();
    const output = run(1, ...args);
    assert.deepEqual(snapshot(), before);
    return output;
  }
  mkdirSync(file('.git/objects'), { recursive: true });
  put('.git/HEAD', 'ref: refs/heads/main\n');
  const child = file('both');
  mkdirSync(child);
  const plan = (...args) => planSetup(['--target', child, ...args]);
  return { cwd, child, file, put, read, snapshot, run, refuses, plan };
}

test('a nested project reuses direct root rules with no writes, undo stays local', t => {
  const { run, refuses, snapshot, put, child, read } = fixture(t);
  put('AGENTS.md', '\uFEFFKeep café names.\r\n');
  put('CLAUDE.md', 'Keep the project compatible.');
  put('both/CLAUDE.md', 'Retain this instruction.\n');
  run(0, '--agent', 'both', '--yes');
  const before = snapshot();
  const sub = ['--agent', 'both', '--target', 'both'];
  for (const flag of ['--dry-run', '--yes', '--check']) {
    assert.match(run(0, ...sub, flag), /Reusing the Git root coding rule for codex and claude/);
    assert.deepEqual(snapshot(), before);
  }
  assert.match(refuses(...sub, '--undo', '--yes'), /No recorded setup/);
  assert.match(refuses(...sub, '--local', '--check'), /Missing active/);
  run(0, ...sub, '--local', '--yes');
  assert.equal(read('both/AGENTS.md').trim(), rule);
  assert.ok(readdirSync(child).includes(receipt));
  assert.doesNotMatch(run(0, ...sub, '--check'), /Reusing/);
  run(0, ...sub, '--undo', '--yes');
  assert.deepEqual(snapshot(), before);
  run(0, '--undo', '--yes');
  assert.equal(read('AGENTS.md'), '\uFEFFKeep café names.\r\n');
  refuses(...sub, '--check');
});

test('a root import cannot prove Claude activation from a child, so only that client gets a local rule', t => {
  const { put, read, run, snapshot, plan, child } = fixture(t);
  put('CLAUDE.md', '@./AGENTS.md\n');
  run(0, '--agent=both', '--yes');
  const rootOnly = snapshot();
  assert.deepEqual(plan('--agent=both', '--yes'), {
    args: ['--target', child, '--agent=claude', '--yes'], reused: ['codex'],
  });
  assert.equal(plan('--agent=claude', '--check').reused, undefined);
  const args = ['--target', 'both', '--agent', 'both'];
  assert.match(run(0, ...args, '--dry-run'), /Create CLAUDE.md/);
  assert.deepEqual(snapshot(), rootOnly);
  run(0, ...args, '--yes');
  assert.deepEqual(readdirSync(child).sort(), [receipt, 'CLAUDE.md']);
  assert.equal(read('both/CLAUDE.md').trim(), rule);
  assert.match(run(0, '--target=both', '--agent=both', '--check'), /Reusing .*codex/);
  const partial = snapshot();
  assert.match(run(0, '--target=both', '--agent=codex', '--yes'), /Reusing .*codex/);
  assert.deepEqual(snapshot(), partial);
  run(0, ...args, '--undo', '--yes');
  assert.deepEqual(snapshot(), rootOnly);
  put('AGENTS.md', 'Other instructions');
  put('CLAUDE.md', rule);
  assert.deepEqual(plan('--agent', 'both').args, ['--target', child, '--agent', 'codex']);
});

test('honor the nearest checkout, client overrides and document limits', t => {
  const { put, plan, file } = fixture(t);
  put('AGENTS.md', rule);
  put('CLAUDE.md', rule);
  const reused = agent => plan('--agent', agent, '--check').reused;
  assert.deepEqual(reused('both'), ['codex', 'claude']);
  for (const client of ['agents', 'gemini', 'copilot', 'cursor', 'opencode', 'windsurf', 'cline', 'all']) {
    assert.equal(reused(client), undefined);
  }
  assert.equal(plan('--yes').reused, undefined);
  for (const [path, agent] of [
    ['AGENTS.override.md', 'codex'], ['both/AGENTS.override.md', 'codex'], ['.codex', 'codex'],
    ['.claude', 'claude'], ['both/CLAUDE.local.md', 'claude'], ['both/.claude', 'claude'],
    ['both/' + receipt, 'claude'], ['both/.git', 'codex'],
  ]) {
    put(path, 'fixture');
    assert.equal(reused(agent), undefined, path);
    unlinkSync(file(path));
  }
  put('both/AGENTS.md', 'a'.repeat(32768 - Buffer.byteLength(rule)));
  assert.deepEqual(reused('codex'), ['codex']);
  put('both/AGENTS.md', 'a'.repeat(32769 - Buffer.byteLength(rule)));
  assert.equal(reused('codex'), undefined);
  mkdirSync(file('both/.git/objects'), { recursive: true });
  put('both/.git/HEAD', 'ref: refs/heads/main\n');
  assert.equal(reused('claude'), undefined);
});

test('malformed or ambiguous child files cannot skip the ordinary installer', t => {
  const { put, plan, refuses } = fixture(t);
  put('CLAUDE.md', rule);
  for (const text of [rule, '\n~~~js', '<!--', 'a\uFEFFb', '@more.md', '\0', Buffer.from([255])]) {
    put('both/CLAUDE.md', text);
    assert.equal(plan('--agent=claude', '--check').reused, undefined);
  }
  refuses('--target=both', '--agent=claude', '--check');
  put('CLAUDE.md', '@more.md');
  put('both/CLAUDE.md', 'Local instructions.');
  const { args } = plan('--agent=claude');
  assert.ok(args);
});

test('trust a prefixed rule only with an exact managed suffix and checksum', t => {
  const { read, put, plan, run } = fixture(t);
  put('CLAUDE.md', '@further.md');
  put('AGENTS.md', 'Use UTF-8');
  run(0, '--agent', 'both', '--yes');
  const active = () => plan('--agent=codex').reused;
  assert.equal(plan('--agent=claude').reused, undefined);
  assert.deepEqual(active(), ['codex']);
  const record = JSON.parse(read(receipt));
  put(receipt, '{');
  assert.equal(active(), undefined);
  const changed = structuredClone(record);
  changed.files['AGENTS.md'].bytes += 2;
  put(receipt, JSON.stringify(changed, null, 2) + '\n');
  assert.equal(active(), undefined);
  put(receipt, JSON.stringify(record, null, 2) + '\n');
  put('AGENTS.md', read('AGENTS.md').replace('UTF-8', 'other'));
  assert.equal(active(), undefined);
});

test('linked guides, alias directories and non-ordinary Git metadata never prove inheritance', t => {
  const { file, put, plan, cwd } = fixture(t);
  put('AGENTS.md', rule);
  linkSync(file('AGENTS.md'), file('extra'));
  assert.equal(plan('--agent=codex').reused, undefined);
  unlinkSync(file('extra'));
  symlinkSync(file('both'), file('alias'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(planSetup(['--target', join(cwd, 'alias'), '--agent=codex']).reused, undefined);
  unlinkSync(file('.git/HEAD'));
  assert.equal(plan('--agent=codex').reused, undefined);
});

test('a reusable rule never masks invalid usage and --local has explicit help', t => {
  const { put, plan, run, refuses } = fixture(t);
  put('AGENTS.md', rule);
  assert.match(run(0, '--agent=codex', '--local', '--help'), /--local/);
  for (const args of [['--agent', 'other'], ['--yes', '--check'], ['--check', '--undo'],
    ['--check', '--check'], ['--local', '--local'], ['--oops'], ['--print'], ['extra']]) {
    assert.equal(plan('--agent=codex', ...args).reused, undefined);
    refuses('--target=both', '--agent=codex', ...args);
  }
  assert.equal(plan('--agent=codex', '--').reused, undefined);
});
