import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withProject } from '../scripts/check-setup.mjs';
import { compareSetup } from '../scripts/check-verified-setup.mjs';

const { bin } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const entry = fileURLToPath(new URL('../' + bin.ape, import.meta.url));
const rule = (await readFile(new URL('../profiles/coding.md', import.meta.url), 'utf8')).trim();
const receipt = '.agent-prompt-engineer.json';

function trial(fn) {
  return withProject(async ({ cwd, options }) => {
    const run = (status, ...args) => {
      const r = spawnSync(process.execPath, [entry, 'setup', ...args], {
        ...options, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      });
      assert.equal(r.status, status, r.stdout + r.stderr);
      if (status) assert.equal(r.stdout, '');
      return r.stdout + r.stderr;
    };
    return fn(cwd, run);
  });
}

test('combined setup saves one invocation while matching both guides, receipt and undo exactly', async () => {
  const { separate, combined } = await compareSetup();
  assert.equal(separate.includingPreview.commands, 3);
  assert.equal(combined.includingPreview.commands, 2);
  assert.equal(combined.afterApproval.commands, 1);
  assert.equal(separate.includingPreview.bytes - separate.afterApproval.bytes,
    combined.includingPreview.bytes - combined.afterApproval.bytes);
  assert.ok(combined.afterApproval.bytes < Buffer.byteLength(rule));
});

test('the additional check cannot approve a write or combine with another mode', () => trial(async (cwd, run) => {
  for (const flags of [[], ['--yes', '--yes'], ['--yes', '--undo'], ['--yes', '--verify'],
    ['--yes', '--agent=both', '--agent', 'codex'], ['--yes', '--target='], ['--yes', '--dry-run'],
    ['--yes', '--check'], ['--yes', '--local'], ['--yes', '--help'], ['--yes', '--print'],
    ['--yes', '--agent'], ['--yes', 'extra'], ['--yes', '--', '--agent', 'both']]) {
    assert.match(run(1, '--verify', ...flags), /--yes --verify/);
  }
  run(1, '--agent=unknown', '--verify', '--yes');
  assert.deepEqual(await readdir(cwd), ['.git']);
  assert.match(run(0, '--agent', 'both', '--dry-run'), /Preview only/);
  assert.deepEqual(await readdir(cwd), ['.git']);
}));

for (const file of ['AGENTS.md', 'CLAUDE.md']) {
  test('duplicate rules in ' + file + ' stop approved setup before writing another guide', () => trial(async (cwd, run) => {
    const bad = 'Local policy.\n' + rule + '\n\n' + rule + '\n';
    await writeFile(join(cwd, file), bad);
    assert.match(run(0, '--agent=both', '--dry-run'), /Preview only/);
    for (const flags of [['--agent=both', '--verify', '--yes'], ['--yes', '--agent', 'both'], ['--yes', '--verify']]) {
      const error = run(1, ...flags);
      assert.ok(error.includes(file + ' has 2 active APE rules on lines 2, 4.'));
      assert.match(error, /stopped before writing/);
      assert.doesNotMatch(error, /Local policy|Silently identify|Project files verified|may have changed/);
      assert.equal(await readFile(join(cwd, file), 'utf8'), bad);
      assert.deepEqual((await readdir(cwd)).sort(), ['.git', file]);
    }
    assert.match(run(1, '--verify', '--yes', '--yes'), /--yes --verify/);
    assert.deepEqual((await readdir(cwd)).sort(), ['.git', file]);
  }));
}

test('preflight follows active shared imports and respects the selected agent and undo', () => trial(async (cwd, run) => {
  const target = join(cwd, 'nested package');
  await mkdir(target);
  const bad = '\uFEFFLocal policy.\r\n' + rule + '\r\n' + rule + '\r\n';
  await writeFile(join(target, 'AGENTS.md'), bad);
  await writeFile(join(target, 'CLAUDE.md'), '@./AGENTS.md\n');
  const args = ['--target', target, '--agent=claude', '--yes', '--verify'];
  assert.match(run(1, ...args), /AGENTS\.md has 2 active APE rules on lines 2, 3\.[\s\S]*stopped before writing/);
  const original = '~~~\n@AGENTS.md\n' + rule + '\n' + rule + '\n~~~\n';
  await writeFile(join(target, 'CLAUDE.md'), original);
  run(0, ...args);
  const saved = await readFile(join(target, receipt));
  assert.match(run(1, '--agent=both', '--target=' + target, '--yes', '--verify'), /stopped before writing/);
  assert.deepEqual(await readFile(join(target, receipt)), saved);
  run(0, '--target', target, '--undo', '--yes');
  assert.equal(await readFile(join(target, 'CLAUDE.md'), 'utf8'), original);
  assert.equal(await readFile(join(target, 'AGENTS.md'), 'utf8'), bad);
  assert.deepEqual((await readdir(target)).sort(), ['AGENTS.md', 'CLAUDE.md']);
}));

test('installer errors stop before checking and retain the original guidance', () => trial(async (cwd, run) => {
  await writeFile(join(cwd, 'AGENTS.override.md'), 'Keep this override.\n');
  const error = run(1, '--agent=codex', '--yes', '--verify');
  assert.match(error, /AGENTS\.override\.md/);
  assert.doesNotMatch(error, /verification failed|Project files verified/);
  assert.deepEqual((await readdir(cwd)).sort(), ['.git', 'AGENTS.override.md']);
}));

test('explicit target with spaces preserves partial and full inheritance, local warnings and later checks', () => trial(async (cwd, run) => {
  const target = join(cwd, 'both & more');
  await mkdir(target);
  run(0, '--agent=codex', '--yes', '--verify');
  const combined = ['--target', target, '--agent', 'both', '--verify', '--yes'];
  const output = run(0, ...combined);
  assert.match(output, /Reusing .* for codex\./);
  assert.ok(output.includes(target));
  assert.deepEqual((await readdir(target)).sort(), [receipt, 'CLAUDE.md']);
  run(0, ...combined);
  run(0, '--target=' + target, '--undo', '--yes');
  run(0, '--agent=claude', '--yes', '--verify');
  assert.match(run(0, ...combined), /Reusing .* for codex and claude/);
  assert.deepEqual(await readdir(target), []);
  const warning = run(0, ...combined, '--local');
  assert.equal(warning.match(/ancestor already has an APE rule/g)?.length, 1);
  assert.deepEqual((await readdir(target)).sort(), [receipt, 'AGENTS.md', 'CLAUDE.md']);
  await writeFile(join(target, 'CLAUDE.md'), 'A local edit.\n');
  assert.match(run(1, '--target=' + target, '--agent=both', '--local', '--check'), /Setup changed/);
  assert.equal(await readFile(join(target, 'CLAUDE.md'), 'utf8'), 'A local edit.\n');
}));

test('the approved fast path preserves existing setup for each supported agent name', () => trial(async (cwd, run) => {
  const shared = ['AGENTS.md'];
  const clients = { all: [...shared, 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md'],
    codex: shared, claude: ['CLAUDE.md'], both: [...shared, 'CLAUDE.md'], agents: shared, gemini: ['GEMINI.md'],
    copilot: ['.github/copilot-instructions.md'], cursor: shared, windsurf: shared, opencode: shared, cline: shared };
  for (const [agent, expected] of Object.entries(clients)) {
    const args = agent === 'all' ? [] : ['--agent=' + agent];
    const output = run(0, '--yes', ...args, '--verify');
    assert.ok(output.startsWith('Project files verified for ' + agent + ' in '));
    const installed = JSON.parse(await readFile(join(cwd, receipt), 'utf8'));
    assert.deepEqual(Object.keys(installed.files), expected);
    for (const file of expected) assert.equal(await readFile(join(cwd, file), 'utf8'), rule + '\n');
    run(0, '--undo', '--yes');
    assert.deepEqual(await readdir(cwd), ['.git']);
  }
}));

test('non-interactive undo previews the plan until explicitly approved', () => trial(async (cwd, run) => {
  const guide = join(cwd, 'AGENTS.md');
  const record = join(cwd, receipt);
  run(0, '--agent', 'codex', '--yes', '--verify');
  const installed = await readFile(guide);
  const saved = await readFile(record);

  assert.match(run(0, '--undo'), /Preview only/);
  assert.deepEqual(await readFile(guide), installed);
  assert.deepEqual(await readFile(record), saved);

  run(0, '--undo', '--yes');
  assert.deepEqual(await readdir(cwd), ['.git']);
}));
