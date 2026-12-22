import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { menu } from '../scripts/drive-menu.mjs';

const { bin, files } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const cli = fileURLToPath(new URL('../' + bin.ape, import.meta.url));
const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8');
const receipt = '.agent-prompt-engineer.json';

function project(t) {
  const temp = realpathSync(tmpdir());
  const cwd = mkdtempSync(join(temp, 'ape-menu-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(cwd)), temp);
    assert.match(basename(cwd), /^ape-menu-[a-zA-Z0-9]+$/);
    rmSync(cwd, { recursive: true, maxRetries: 3 });
  });
  return cwd;
}

test('both npm aliases reuse root guidance in the menu for Codex, Claude Code and both', async t => {
  assert.equal(bin.ape, bin['agent-prompt-engineer']);
  assert.ok(files.includes(bin.ape));
  const root = project(t);
  const child = join(root, 'child project');
  mkdirSync(join(root, '.git/objects'), { recursive: true });
  writeFileSync(join(root, '.git/HEAD'), 'ref: refs/heads/main\n');
  mkdirSync(child);
  writeFileSync(join(root, 'AGENTS.md'), rule);
  writeFileSync(join(root, 'CLAUDE.md'), rule);
  assert.match(await menu(cli, child, [' Codex ']), /Reusing .* for codex\./);
  assert.match(await menu(cli, root, ['claude'], ['--target', child]), /Reusing .* for claude\./);
  assert.match(await menu(cli, root, ['both'], ['--target=' + child]), /Reusing .* for codex and claude\./);
  assert.deepEqual(readdirSync(child), []);

  writeFileSync(join(root, 'CLAUDE.md'), '@AGENTS.md\n');
  assert.match(await menu(cli, child, ['both', 'yes']), /Reusing .* for codex\./);
  assert.deepEqual(readdirSync(child).sort(), [receipt, 'CLAUDE.md']);
  assert.equal(readFileSync(join(child, 'CLAUDE.md'), 'utf8'), rule);
  await menu(cli, child, [], ['--agent', 'both', '--check']);
  await menu(cli, child, [], ['--undo', '--yes']);
  assert.deepEqual(readdirSync(child), []);
});

test('the default all selection still requires approval and respects refusal', async t => {
  const cwd = project(t);
  await menu(cli, cwd, ['no'], ['--agent', 'claude']);
  await menu(cli, cwd, ['', 'no']);
  assert.deepEqual(readdirSync(cwd), []);
  await menu(cli, cwd, ['', 'yes']);
  for (const path of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md']) {
    assert.equal(readFileSync(join(cwd, path), 'utf8'), rule);
  }
  await menu(cli, cwd, [], ['--check']);
});

test('EOF and a flag typed as a menu choice cannot approve changes', async t => {
  const cwd = project(t);
  await menu(cli, cwd, [null], [], 1);
  await menu(cli, cwd, ['--yes'], [], 1);
  await menu(cli, cwd, ['codex --yes'], [], 1);
  assert.deepEqual(readdirSync(cwd), []);
});

test('piped answers without a terminal still only preview setup', t => {
  const cwd = project(t);
  const result = spawnSync(process.execPath, [cli, 'setup'], { cwd, encoding: 'utf8', input: 'both\nyes\n' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Preview only/);
  assert.deepEqual(readdirSync(cwd), []);
});
