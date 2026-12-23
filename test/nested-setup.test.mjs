import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync,
  unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { setupFindings } from '../nested-setup.mjs';
import { menu } from '../scripts/drive-menu.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8').trim();
const large = 'x'.repeat(32768);
const budget = /default 32 KiB Codex project limit/;
const duplicate = /ancestor already has an APE rule/;

function project(t) {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'ape-docs-'));
  const sub = join(root, 'module');
  const child = join(sub, 'child');
  mkdirSync(child, { recursive: true });
  const put = (dir, name, text) => writeFileSync(join(dir, name), text);
  const git = dir => {
    mkdirSync(join(dir, '.git/objects'), { recursive: true });
    put(dir, '.git/HEAD', 'ref: refs/heads/main\n');
  };
  git(root);
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp);
    assert.match(basename(root), /^ape-docs-[a-zA-Z0-9]{6}$/);
    rmSync(root, { recursive: true, maxRetries: 3 });
  });
  const run = (status, ...args) => {
    const p = spawnSync(process.execPath, [cli, 'setup', ...args], { cwd: child, encoding: 'utf8',
      input: '', windowsHide: true });
    const output = p.stdout + p.stderr;
    assert.equal(p.status, status, output);
    return output;
  };
  return { root, sub, child, put, git, run };
}

test('warn in the default menu and checks while keeping all four guides and reversible setup', async t => {
  const { root, child, put, run } = project(t);
  for (const name of ['AGENTS.md', 'CLAUDE.md']) put(root, name, rule);
  assert.match(run(0), /Codex and Claude Code.*duplicate.*--agent both/);
  assert.match(await menu(cli, child, ['', 'no']), duplicate);
  assert.deepEqual(readdirSync(child), []);
  assert.doesNotMatch(run(0, '--agent', 'both', '--yes'), duplicate);
  assert.deepEqual(readdirSync(child), []);
  assert.match(run(0, '--agent=all', '--yes'), duplicate);
  assert.match(run(0, '--check'), duplicate);
  for (const file of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md']) {
    assert.equal(readFileSync(join(child, file), 'utf8').trim(), rule);
  }
  assert.doesNotMatch(run(0, '--undo', '--yes'), duplicate);
  assert.deepEqual(readdirSync(child), []);
});

test('count UTF-8, CRLF, BOM, gaps and middle guides up to the last rule byte', t => {
  const { root, sub, child, put, run } = project(t);
  const prefix = '\uFEFFPréserver les données.\r\n';
  const middle = 'Keep names.\n';
  const parent = large.slice(Buffer.byteLength(prefix + '\r\n' + rule + middle));
  put(root, 'AGENTS.md', parent + 'x');
  put(sub, 'AGENTS.md', middle);
  put(child, 'AGENTS.md', prefix);
  for (const args of [['--dry-run'], ['--agent=all', '--yes'], ['--agent', 'both', '--yes'], ['--agent=codex', '--yes']]) {
    const out = run(1, ...args);
    assert.match(out, budget);
    assert.doesNotMatch(out, /Préserver|Keep names|Setup complete/);
    assert.equal(readFileSync(join(child, 'AGENTS.md'), 'utf8'), prefix);
    assert.deepEqual(readdirSync(child), ['AGENTS.md']);
  }
  put(root, 'AGENTS.md', parent);
  const codex = '--agent=codex';
  run(0, codex, '--yes');
  run(0, codex, '--check');
  put(root, 'AGENTS.md', parent + 'x');
  assert.match(run(1, codex, '--check'), budget);
  assert.match(run(0, codex, '--local', '--check'), budget);
  run(0, '--undo', '--yes');
  assert.equal(readFileSync(join(child, 'AGENTS.md'), 'utf8'), prefix);
  assert.match(run(0, codex, '--local', '--yes'), budget);
  run(0, '--undo', '--yes');
});

test('respect existing rule position, overrides, inherited setup and independent checkouts', t => {
  const { root, sub, child, put, run, git } = project(t);
  const codex = '--agent=codex';
  put(root, 'AGENTS.md', large);
  assert.match(run(1, codex, '--yes'), budget);
  run(0, '--agent=claude', '--dry-run');
  run(0, '--agent=agents', '--dry-run');
  put(root, 'AGENTS.override.md', 'Local policy');
  run(0, codex, '--dry-run');
  put(root, 'AGENTS.override.md', large.slice(rule.length));
  put(child, 'AGENTS.md', rule + '\n\nOther rules after the active instruction.\n');
  run(0, codex, '--check');
  put(child, 'AGENTS.md', ' ' + rule + '\n');
  assert.match(run(1, codex, '--check'), budget);
  unlinkSync(join(root, 'AGENTS.override.md'));
  put(root, 'AGENTS.md', rule);
  put(child, 'AGENTS.md', large.slice(rule.length));
  assert.match(run(0, codex, '--check'), /Reusing the Git root/);
  put(root, 'AGENTS.md', large);
  put(child, 'AGENTS.md', rule);
  git(sub);
  run(0, codex, '--check');
});

test('an empty local override can hide even a complete Codex guide', t => {
  const { child, put, run } = project(t);
  run(0, '--yes');
  for (const text of ['', ' \r\n\t', '\uFEFF']) {
    put(child, 'AGENTS.override.md', text);
    assert.match(run(1, '--check'), /AGENTS\.override\.md/);
    assert.match(run(1, '--agent=codex', '--yes'), /AGENTS\.override\.md/);
    run(0, '--agent=claude', '--check');
    run(0, '--agent=cursor', '--check');
  }
  run(0, '--undo', '--yes');
  assert.deepEqual(readdirSync(child), ['AGENTS.override.md']);
});

test('preview does not follow linked paths, imports, unsupported options or inactive examples', t => {
  const { root, sub, child, put, run } = project(t);
  const inspect = (...args) => setupFindings(['--target', child, ...args]);
  put(root, 'AGENTS.md', '<!--\n' + rule + '\n-->');
  put(sub, 'CLAUDE.md', '@../AGENTS.md');
  assert.deepEqual(inspect(), []);
  put(root, 'AGENTS.md', large);
  linkSync(join(root, 'AGENTS.md'), join(root, 'alias'));
  assert.deepEqual(inspect(), []);
  unlinkSync(join(root, 'alias'));
  const alias = join(root, 'folder');
  symlinkSync(child, alias, process.platform === 'win32' ? 'junction' : 'dir');
  assert.deepEqual(setupFindings(['--target', alias]), []);
  for (const args of [['--undo'], ['--agent=unknown'], ['--help'], ['--print'], ['--check', '--yes'],
    ['--check', '--check'], ['--local'], ['--'], ['--bogus']]) assert.deepEqual(inspect(...args), []);
  assert.match(run(1, '--agent=both', '--yes'), budget);
});
