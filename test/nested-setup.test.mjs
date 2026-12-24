import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync,
  unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { setupFindings, setupPlan } from '../nested-setup.mjs';
import { menu } from '../scripts/drive-menu.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8').trim();
const large = 'x'.repeat(32768);
const budget = /default 32 KiB Codex project limit/;
const duplicate = /ancestor already has an APE rule/;
const receipt = '.agent-prompt-engineer.json';
const reuse = /Reusing a verified parent folder rule for /;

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

test('the menu, preview, install and check reuse managed guides below the root without touching any folder', async t => {
  const { root, sub, child, put, run } = project(t);
  const files = ['AGENTS.md', 'CLAUDE.md'];
  for (const file of files) {
    put(root, file, 'Keep the public API.\n');
    put(sub, file, '\uFEFFPréserver les données.\r\n');
    put(child, file, 'Retain this policy.\n');
  }
  run(0, '--target', sub, '--agent=both', '--yes');
  const snapshot = () => [root, sub, child].map(dir => readdirSync(dir).sort().map(name =>
    [name, files.includes(name) || name === receipt ? readFileSync(join(dir, name)) : null]));
  const before = snapshot();
  assert.match(await menu(cli, child, ['both']), reuse);
  for (const action of ['--dry-run', '--yes', '--check']) {
    const out = run(0, '--agent', 'both', action);
    assert.match(out, /parent folder rule for codex and claude/);
    assert.doesNotMatch(out, /ancestor already|Préserver|Retain this policy/);
  }
  assert.match(run(1, '--undo', '--yes'), /No recorded setup/);
  assert.deepEqual(snapshot(), before);
  assert.match(run(0, '--agent=all', '--dry-run'), duplicate);
  assert.match(run(0, '--local', '--agent=both', '--yes'), duplicate);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(child, receipt))).files), files);
  run(0, '--undo', '--yes');
  assert.deepEqual(snapshot(), before);
  run(0, '--target', sub, '--undo', '--yes');
  assert.match(run(1, '--agent=both', '--check'), /Missing active/);
});

test('an intermediate import leaves Claude local and verifies every local receipt before reuse', t => {
  const { sub, child, put, run } = project(t);
  put(sub, 'AGENTS.md', rule);
  put(sub, 'CLAUDE.md', '@AGENTS.md\n');
  const output = run(0, '--agent', 'both', '--dry-run');
  assert.match(output, /parent folder rule for codex\./);
  assert.match(output, /Create CLAUDE.md/);
  assert.deepEqual(readdirSync(child), []);
  run(0, '--agent=both', '--yes');
  assert.deepEqual(readdirSync(child).sort(), [receipt, 'CLAUDE.md']);
  assert.match(run(0, '--agent=both', '--check'), reuse);
  assert.match(run(0, '--agent=codex', '--check'), reuse);
  put(child, 'CLAUDE.md', 'Edited locally\n');
  for (const agent of ['codex', 'both']) assert.match(run(1, '--agent', agent, '--check'), /Setup changed/);
  put(child, 'CLAUDE.md', rule + '\n');
  run(0, '--undo', '--yes');
  assert.deepEqual(readdirSync(child), []);
});

test('combine root and intermediate rules and only replace the agent argument in a partial plan', t => {
  const { root, sub, child, put, run } = project(t);
  put(root, 'AGENTS.md', rule);
  put(sub, 'CLAUDE.md', rule);
  assert.match(run(0, '--agent=both', '--yes'), /parent folder rule for codex and claude/);
  assert.deepEqual(readdirSync(child), []);
  unlinkSync(join(root, 'AGENTS.md'));
  const target = join(child, 'both');
  mkdirSync(target);
  assert.match(run(0, '--target', 'both', '--agent', 'both', '--yes'), /parent folder rule for claude/);
  assert.deepEqual(readdirSync(child), ['both']);
  assert.deepEqual(readdirSync(target).sort(), [receipt, 'AGENTS.md']);
  run(0, '--target=both', '--agent=both', '--check');
  run(0, '--target=both', '--undo', '--yes');
  assert.deepEqual(readdirSync(target), []);
});

test('require a single unambiguous intermediate rule, safe guides and complete path coverage', t => {
  const { root, sub, child, put, git, run } = project(t);
  const plan = (agent, ...args) => setupPlan(['--target', child, '--agent', agent, ...args]).parent;
  for (const [agent, guide, blockers] of [
    ['codex', 'AGENTS.md', ['.codex', 'AGENTS.override.md']],
    ['claude', 'CLAUDE.md', ['.claude', 'CLAUDE.local.md']],
  ]) {
    put(sub, guide, rule);
    assert.deepEqual(plan(agent), { reused: [agent], args: null });
    for (const args of [['--local'], ['--undo'], ['--help'], ['--yes', '--check'], ['--check', '--check'], ['--']]) {
      assert.equal(plan(agent, ...args), undefined);
    }
    for (const dir of [root, sub, child]) {
      for (const blocker of blockers) {
        put(dir, blocker, '');
        assert.equal(plan(agent), undefined);
        unlinkSync(join(dir, blocker));
      }
    }
    for (const dir of [root, child]) {
      for (const text of [rule, '~~~js', '<!--', '@elsewhere.md', '\0', Buffer.from([255])]) {
        put(dir, guide, text);
        assert.equal(plan(agent), undefined);
      }
      unlinkSync(join(dir, guide));
    }
    for (const text of ['Existing guide\n\n' + rule, '    ' + rule, rule + '\n\n' + rule]) {
      put(sub, guide, text);
      assert.equal(plan(agent), undefined);
    }
    put(sub, guide, 'Keep local policy.');
    run(0, '--target', sub, '--agent', agent, '--yes');
    assert.deepEqual(plan(agent)?.reused, [agent]);
    const saved = readFileSync(join(sub, receipt));
    put(sub, receipt, '{}');
    assert.equal(plan(agent), undefined);
    const wrongPrefix = JSON.parse(saved);
    wrongPrefix.files[guide].bytes--; // Split inside the project text, before the separator.
    put(sub, receipt, JSON.stringify(wrongPrefix, null, 2) + '\n');
    assert.equal(plan(agent), undefined);
    put(sub, receipt, saved);
    const installed = readFileSync(join(sub, guide), 'utf8');
    put(sub, guide, installed.replace('local', 'other'));
    assert.equal(plan(agent), undefined);
    put(sub, guide, installed);
    linkSync(join(sub, guide), join(sub, 'extra'));
    assert.equal(plan(agent), undefined);
    unlinkSync(join(sub, 'extra'));
    run(0, '--target', sub, '--undo', '--yes');
    put(sub, guide, rule);
  }
  put(root, 'AGENTS.md', large.slice(rule.length + 2));
  put(child, 'AGENTS.md', 'é');
  assert.match(run(0, '--agent=codex', '--check'), reuse);
  put(child, 'AGENTS.md', 'é!');
  assert.match(run(1, '--agent=codex', '--yes'), budget);
  git(child);
  assert.equal(plan('claude'), undefined);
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

test('a skills directory alone leaves a root or intermediate rule active, including a direct child', async t => {
  const { root, sub, child, put, run } = project(t);
  const skills = [];
  for (const dir of [root, sub, child]) for (const name of ['.claude', '.codex', '.agents']) {
    const folder = join(dir, name, 'skills', 'sample');
    mkdirSync(folder, { recursive: true });
    put(folder, 'SKILL.md', 'Private example.\n');
    skills.push(join(folder, 'SKILL.md'));
  }
  for (const source of [root, sub]) {
    for (const file of ['AGENTS.md', 'CLAUDE.md']) put(source, file, '\uFEFFKeep café prices.\r\n');
    run(0, '--target', source, '--agent=both', '--yes');
    const both = /parent folder rule for codex and claude/;
    if (source === root) assert.match(run(0, '--target', sub, '--agent=both', '--check'), both);
    for (const flag of ['--dry-run', '--yes', '--check']) {
      const out = run(0, '--agent', 'both', flag);
      assert.match(out, both);
      assert.doesNotMatch(out, /Private example|café|duplicate|--undo/);
    }
    assert.match(await menu(cli, child, ['both']), both);
    assert.match(run(0, '--agent=all', '--dry-run'), duplicate);
    assert.deepEqual(readdirSync(child).sort(), ['.agents', '.claude', '.codex']);
    assert.deepEqual(skills.map(p => readFileSync(p, 'utf8')), skills.map(() => 'Private example.\n'));
    run(0, '--target', source, '--undo', '--yes');
  }
});

test('only reuse a client across an ordinary skills folder with no sibling at any level', t => {
  const { root, sub, child, put, run } = project(t);
  const plan = agent => setupPlan(['--agent', agent, '--target', child, '--check']).parent;
  for (const [agent, file, extras] of [
    ['codex', 'AGENTS.md', ['config.toml', 'hooks.json', 'unknown']],
    ['claude', 'CLAUDE.md', ['CLAUDE.md', 'settings.json', 'settings.local.json', 'unknown']],
  ]) {
    put(root, file, rule);
    for (const dir of [root, sub, child]) {
      const container = join(dir, '.' + agent);
      mkdirSync(container);
      assert.equal(plan(agent), undefined);
      const skills = join(container, 'skills');
      put(container, 'skills', 'not a directory');
      assert.equal(plan(agent), undefined);
      unlinkSync(skills);
      mkdirSync(skills);
      assert.deepEqual(plan(agent), { reused: [agent], args: null });
      for (const extra of extras) {
        put(container, extra, 'private');
        assert.equal(plan(agent), undefined);
        unlinkSync(join(container, extra));
      }
      mkdirSync(join(container, 'rules'));
      assert.equal(plan(agent), undefined);
      rmSync(join(container, 'rules'), { recursive: true });
    }
  }
  put(sub, '.claude/settings.local.json', '{}');
  assert.deepEqual(plan('both'), { reused: ['codex'], args: ['--agent', 'claude', '--target', child, '--check'] });
  assert.match(run(1, '--agent=both', '--check'), /Missing active/);
  run(0, '--agent=both', '--yes');
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(child, receipt))).files), ['CLAUDE.md']);
  assert.match(run(0, '--agent=both', '--check'), /parent folder rule for codex\./);
  put(child, 'CLAUDE.md', 'Edited');
  assert.match(run(1, '--agent=codex', '--check'), /Setup changed/);
  put(child, 'CLAUDE.md', rule + '\n');
  run(0, '--undo', '--yes');
  unlinkSync(join(sub, '.claude/settings.local.json'));
  assert.match(run(0, '--agent=both', '--check'), /parent folder rule for codex and claude/);
});

test('links, project limits, overrides and imports still prevent skill-folder reuse', t => {
  const { root, sub, child, put } = project(t);
  const plan = agent => setupPlan(['--agent', agent, '--target', child, '--check']).parent;
  const fixture = join(root, 'fixture');
  mkdirSync(join(fixture, 'skills'), { recursive: true });
  for (const [agent, file, blocker] of [
    ['codex', 'AGENTS.md', 'AGENTS.override.md'], ['claude', 'CLAUDE.md', 'CLAUDE.local.md'],
  ]) {
    put(root, file, rule);
    const config = join(root, '.' + agent);
    const linkType = process.platform === 'win32' ? 'junction' : 'dir';
    symlinkSync(fixture, config, linkType);
    assert.equal(plan(agent), undefined);
    unlinkSync(config);
    mkdirSync(config);
    symlinkSync(fixture, join(config, 'skills'), linkType);
    assert.equal(plan(agent), undefined);
    unlinkSync(join(config, 'skills'));
    mkdirSync(join(config, 'skills'));
    put(child, file, large.slice(Buffer.byteLength(rule)));
    assert.deepEqual(plan(agent)?.reused, [agent]);
    put(child, file, large.slice(Buffer.byteLength(rule) - 1));
    assert.equal(plan(agent), undefined);
    put(child, file, 'Local policy.\n');
    for (const text of ['@AGENTS.md', rule, '\x00', '<!-- example -->']) {
      put(sub, file, text);
      assert.equal(plan(agent), undefined);
    }
    unlinkSync(join(sub, file));
    put(sub, blocker, '');
    assert.equal(plan(agent), undefined);
    unlinkSync(join(sub, blocker));
    assert.deepEqual(plan(agent)?.reused, [agent]);
  }
});

test('only recommend an undo preview if all recorded guides will still inherit after restoration', t => {
  const { root, sub, child, put, run } = project(t);
  const hint = /replace --check with --undo --dry-run/;
  const check = (agent = 'both', status = 0) => run(status, '--agent', agent, '--check');
  put(root, 'AGENTS.md', rule);
  put(sub, 'CLAUDE.md', rule);
  put(child, 'AGENTS.md', '\uFEFFKeep café prices.\r\n');
  run(0, '--agent=both', '--local', '--yes');
  const installed = readFileSync(join(child, 'AGENTS.md'));
  assert.match(check(), hint);
  for (const agent of ['codex', 'claude']) assert.doesNotMatch(check(agent), hint);
  assert.doesNotMatch(run(0, '--agent=both', '--local', '--check'), hint);
  assert.doesNotMatch(run(0, '--agent=both', '--dry-run'), hint);
  assert.match(run(0, '--agent=both', '--undo', '--dry-run'), /Restore AGENTS\.md/);
  assert.deepEqual(readFileSync(join(child, 'AGENTS.md')), installed);
  put(child, 'GEMINI.md', '@AGENTS.md');
  assert.doesNotMatch(check(), hint);
  unlinkSync(join(child, 'GEMINI.md'));
  put(child, 'CLAUDE.md', 'Changed\n');
  assert.doesNotMatch(check('both', 1), hint);
  put(child, 'CLAUDE.md', rule + '\n');
  put(sub, 'CLAUDE.md', '@AGENTS.md');
  assert.doesNotMatch(check(), hint);
  put(sub, 'CLAUDE.md', rule);
  run(0, '--agent=both', '--undo', '--yes');
  assert.deepEqual(readFileSync(join(child, 'AGENTS.md'), 'utf8'), '\uFEFFKeep café prices.\r\n');
  assert.match(check(), reuse);
  run(0, '--agent=codex', '--local', '--yes');
  assert.match(check('codex'), hint);
  mkdirSync(join(child, '.claude/skills'), { recursive: true });
  assert.match(check('codex'), hint);
  for (const [file, ref] of [['CLAUDE.md', '@AGENTS.md'], ['CLAUDE.local.md', '@AGENTS.md'],
    ['.claude/CLAUDE.md', '@../AGENTS.md']]) {
    put(child, file, ref);
    assert.doesNotMatch(check('codex'), hint);
    unlinkSync(join(child, file));
  }
  run(0, '--agent=all', '--yes');
  assert.doesNotMatch(check(), hint);
  assert.doesNotMatch(check('all'), hint);
  run(0, '--undo', '--yes');
  put(child, 'AGENTS.md', rule);
  assert.doesNotMatch(check('codex'), hint);
});

test('a receipt that would split CRLF cannot establish a valid guide after undo', t => {
  const { root, child, put } = project(t);
  put(root, 'AGENTS.md', rule);
  const text = 'odd\r\n\n' + rule + '\n';
  put(child, 'AGENTS.md', text);
  const sha256 = createHash('sha256').update(text).digest('hex');
  const files = { 'AGENTS.md': { bytes: 4, sha256 } };
  put(child, receipt, JSON.stringify({ version: 1, madeGithub: false, files }, null, 2) + '\n');
  const findings = setupFindings(['--target', child, '--agent=codex', '--check']);
  assert.equal(findings.length, 1);
  assert.doesNotMatch(findings[0].message, /--undo/);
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
