import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { duplicateRules } from '../audit-setup.mjs';

const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8').trim();
const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const twice = '\uFEFFLocal policy\r\n   ' + rule + ' \r\n\r\n' + rule + '\r\n';

function project(t) {
  const base = realpathSync(tmpdir());
  const root = mkdtempSync(join(base, 'ape-audit-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), base);
    assert.match(basename(root), /^ape-audit-[a-zA-Z0-9]{6}$/);
    rmSync(root, { recursive: true });
  });
  const put = (name, content) => writeFileSync(join(root, name), content);
  const audit = (...args) => duplicateRules(['--target', root, '--check', ...args]);
  const check = (status, ...args) => {
    const result = spawnSync(process.execPath, [cli, 'setup', '--check', ...args],
      { cwd: root, windowsHide: true, encoding: 'utf8' });
    assert.equal(result.status, status, result.stdout + result.stderr);
    return result.stdout + result.stderr;
  };
  return { root, put, audit, check };
}

test('the installed check reports duplicate lines without disclosing or changing local rules', t => {
  const { root, put, audit, check } = project(t);
  mkdirSync(join(root, '.github'));
  for (const file of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md']) put(file, twice);
  const message = check(1);
  assert.equal(audit().length, 4);
  assert.equal(message.match(/2 active APE rules on lines 2, 4\./g).length, 4);
  assert.doesNotMatch(message, /Local policy|Project files verified|Silently identify/);
  for (const agent of ['agents', 'codex', 'cursor', 'windsurf', 'cline', 'opencode', 'gemini', 'claude', 'copilot']) {
    const [finding, ...others] = audit('--agent=' + agent);
    assert.deepEqual(others, []);
    assert.ok(message.includes(finding));
  }
  assert.equal(audit('--agent', 'both', '--local').length, 2);
  assert.equal(readFileSync(join(root, 'AGENTS.md'), 'utf8'), twice);
});

test('resolve only standalone imports and keep examples and repeated imports separate', t => {
  const { put, check, audit } = project(t);
  put('AGENTS.md', twice);
  put('CLAUDE.md', '@./AGENTS.md\n@AGENTS.md\n');
  put('GEMINI.md', '@AGENTS.md');
  assert.match(check(1, '--agent', 'claude'), /AGENTS\.md has 2/);
  assert.equal(audit('--agent=gemini').length, 1);
  assert.equal(audit().length, 1);
  put('CLAUDE.md', '~~~text\n@AGENTS.md\n' + rule + '\n~~~\n<!-- ' + rule + ' -->\n    ' + rule + '\n' + rule);
  check(0, '--agent=claude');
  put('CLAUDE.md', '@AGENTS.md\n@./AGENTS.md');
  put('AGENTS.md', rule);
  check(0, '--agent=both');
  put('CLAUDE.md', rule + '\n@AGENTS.md');
  assert.match(check(1, '--agent=both'), /Duplicate guidance/);
});

test('file safety and ordinary errors remain the installer’s responsibility', t => {
  const { root, put, check, audit } = project(t);
  put('AGENTS.md', twice);
  for (const args of [['--check'], ['--agent', 'constructor'], ['--undo'], ['--local'], ['--help']]) {
    assert.deepEqual(audit(...args), []);
  }
  const rootFile = join(root, 'AGENTS.md');
  linkSync(rootFile, join(root, 'copy'));
  assert.deepEqual(audit('--agent=codex'), []);
  assert.match(check(1, '--agent=codex'), /without links/);
  const dir = join(root, 'other');
  mkdirSync(dir);
  put('other/copilot-instructions.md', twice);
  symlinkSync(dir, join(root, '.github'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.deepEqual(audit('--agent=copilot'), []);
  assert.match(check(1, '--agent=copilot'), /without links/);
  put('CLAUDE.md', 'x'.repeat(32768) + '\n' + twice.slice(1));
  assert.match(check(1, '--agent=claude'), /32 KiB/);
  put('CLAUDE.md', rule + '\n~~~\n');
  assert.match(check(1, '--agent=claude'), /Unclosed/);
});
