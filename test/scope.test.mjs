import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8').trim();
const receipt = '.ape-scope.json';
const shop = 'packages/shop';
const inbox = 'packages/inbox';
const guides = ['AGENTS.md', 'CLAUDE.md'];
const reference = (path, text) => ['## Optional reference (./' + path + ')', text, '## End optional reference'].join('\n');
const source = ['Keep all public APIs.  ', reference(shop, 'Catalogue privé.'), 'Run tests.',
  reference(inbox, 'Inbox notes.')].join('\n');

function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isDirectory() ? tree(path) : entry.isFile() ? readFileSync(path) : 'link'];
  }));
}

function project(t) {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'ape-scope-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp);
    assert.match(basename(root), /^ape-scope-[a-zA-Z0-9]{6}$/);
    rmSync(root, { recursive: true, maxRetries: 3 });
  });
  const file = name => join(root, name);
  const put = (name, data) => writeFileSync(file(name), data);
  const read = name => readFileSync(file(name), 'utf8');
  const snapshot = () => tree(root);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  Object.assign(env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: file('empty.gitconfig'), XDG_CONFIG_HOME: root });
  const options = { cwd: root, windowsHide: true, input: '', encoding: 'utf8', env };
  execFileSync('git', ['init', '--quiet', '--template=', '--initial-branch=main'], options);
  for (const path of [shop, inbox]) mkdirSync(file(path), { recursive: true });
  put('AGENTS.md', '\uFEFF' + source.replaceAll('\n', '\r\n'));
  put('CLAUDE.md', source + '\n\n');
  put('GEMINI.md', 'Keep my guide.\n');
  put(shop + '/notes', Buffer.from([0, 0xff, 1]));

  function run(status, ...args) {
    const p = spawnSync(process.execPath, [cli, ...args], options);
    if (p.error) throw p.error;
    const output = p.stdout + p.stderr;
    assert.equal(p.status, status, args.join(' ') + '\n' + output);
    assert.doesNotMatch(output, /Catalogue privé|Inbox notes|Keep all public APIs|node:internal/);
    return output;
  }
  function refuses(...args) {
    const before = snapshot();
    const output = run(1, ...args);
    assert.deepEqual(snapshot(), before, args.join(' '));
    return output;
  }
  return { file, put, read, snapshot, run, refuses };
}

test('scope previews both guides, installs once, checks and restores the exact original bytes', t => {
  const { run, read, snapshot } = project(t);
  const original = snapshot();
  const preview = run(0, 'scope');
  assert.match(preview, /Preview only/);
  assert.match(preview, /packages\/shop\/AGENTS\.md/);
  assert.ok(preview.includes('AGENTS.md ' + original['AGENTS.md'].length + ' to '));
  assert.equal(run(0, 'scope', '--agent=both', '--dry-run'), preview);
  assert.deepEqual(snapshot(), original);
  run(0, 'scope', '--yes');
  const installed = snapshot();
  for (const guide of guides) {
    const root = read(guide);
    assert.ok(root.includes('Keep all public APIs.  '));
    assert.ok(root.includes('Run tests.'));
    assert.ok(root.includes(shop + '/' + guide));
    assert.ok(root.includes(inbox + '/' + guide));
    assert.ok(root.includes(rule));
    assert.doesNotMatch(root, /Catalogue privé|Inbox notes/);
    assert.match(read(shop + '/' + guide), /Catalogue privé/);
    assert.match(read(inbox + '/' + guide), /Inbox notes/);
  }
  assert.doesNotMatch(read(receipt), /Catalogue privé|Inbox notes|Keep all public APIs/);
  assert.deepEqual(installed['GEMINI.md'], original['GEMINI.md']);
  assert.deepEqual(installed.packages.shop.notes, original.packages.shop.notes);
  assert.match(run(0, 'scope', '--check'), /Verified/);
  run(0, 'scope', '--yes');
  assert.match(run(0, 'scope', '--undo'), /Preview only/);
  assert.deepEqual(snapshot(), installed);
  run(0, 'scope', '--undo', '--yes');
  assert.deepEqual(snapshot(), original);
});

test('scope targets one native agent and infers it for checks and undo', t => {
  const { run, put, snapshot, refuses } = project(t);
  for (const [agent, guide, other] of [['codex', ...guides], ['claude', 'CLAUDE.md', 'AGENTS.md']]) {
    put(guide, source);
    put(other, 'Unmarked guide.\n');
    const before = snapshot();
    run(0, 'scope', '--target', '.', '--agent', agent, '--yes');
    const installed = snapshot();
    assert.deepEqual(installed[other], before[other]);
    assert.deepEqual(Object.keys(installed.packages.inbox), [guide]);
    assert.ok(run(0, 'scope', '--check').includes(agent));
    refuses('scope', '--agent=both', '--undo', '--yes');
    refuses('scope', '--agent=', '--undo', '--yes');
    run(0, 'scope', '--undo', '--yes');
    assert.deepEqual(snapshot(), before);
  }
});

test('edited roots, edited references and missing files block checks and undo for both agents', t => {
  const { file, run, read, put, refuses } = project(t);
  run(0, 'scope', '--yes');
  for (const path of ['CLAUDE.md', inbox + '/CLAUDE.md']) {
    const before = read(path);
    put(path, before.replace(/Run tests|Inbox notes/, 'New user edit'));
    refuses('scope', '--check');
    refuses('scope', '--undo', '--yes');
    put(path, before);
  }
  unlinkSync(file(shop + '/AGENTS.md'));
  refuses('scope', '--undo', '--yes');
});

test('receipt corruption or a substituted destination never authorizes deletion', t => {
  const { run, read, put, refuses } = project(t);
  run(0, 'scope', '--yes');
  const raw = read(receipt);
  const forged = JSON.parse(raw);
  forged.files[0].local[0].name = shop + '/notes';
  for (const data of ['{', 'null', JSON.stringify(forged, null, 2) + '\n', raw.replace(/"[a-f0-9]{64}"/, '"bad"')]) {
    put(receipt, data);
    refuses('scope', '--check');
    refuses('scope', '--undo', '--yes');
  }
  put(receipt, raw);
  run(0, 'scope', '--undo', '--yes');
});

test('scope preflights both agents and every folder before the first write', t => {
  const { file, put, refuses } = project(t);
  for (const path of [inbox + '/CLAUDE.md', 'packages/AGENTS.md', 'AGENTS.override.md',
    'packages/.codex', inbox + '/.claude', 'CLAUDE.local.md', '.agent-prompt-engineer.json',
    inbox + '/.git', 'packages/' + receipt]) {
    put(path, 'Existing file.\n');
    refuses('scope', '--yes');
    unlinkSync(file(path));
  }
  for (const data of [source.replace(inbox, 'packages/Inbox'), source.replace(inbox, 'missing'),
    source.replace(inbox, '../other'), 'No movable text.', Buffer.from([0xff])]) {
    put('CLAUDE.md', data);
    refuses('scope', '--yes');
  }
  unlinkSync(file('CLAUDE.md'));
  refuses('scope', '--yes');
});

test('hard-linked guides and linked folders cannot redirect scope writes', t => {
  const { file, put, refuses } = project(t);
  linkSync(file('CLAUDE.md'), file('copy'));
  refuses('scope', '--yes');
  unlinkSync(file('copy'));
  symlinkSync(file(inbox), file('alias'), process.platform === 'win32' ? 'junction' : 'dir');
  put('CLAUDE.md', source.replace(inbox, 'alias'));
  refuses('scope', '--yes');
  refuses('scope', '--target', 'alias', '--yes');
});

test('scope refuses cross-guide imports and Git-ignored destinations including the receipt', t => {
  const { put, refuses } = project(t);
  put('CLAUDE.md', '@AGENTS.md\n');
  assert.match(refuses('scope', '--agent=codex', '--yes'), /imports/);
  put('CLAUDE.md', source);
  for (const ignored of [inbox + '/CLAUDE.md', receipt]) {
    put('.gitignore', ignored + '\n');
    assert.match(refuses('scope', '--yes'), /ignore rules/);
  }
});

test('regular setup respects scope and undo preserves newly added overrides and settings', t => {
  const { file, put, run, snapshot, refuses } = project(t);
  const original = snapshot();
  run(0, 'scope', '--yes');
  assert.match(refuses('setup', '--yes'), /scope --check/);
  assert.match(refuses('setup', '--agent', 'cursor', '--target', shop, '--yes'), /scope --check/);
  mkdirSync(file('.claude'));
  put('.claude/settings.json', '{}\n');
  refuses('scope', '--check');
  put(shop + '/AGENTS.override.md', 'Keep this override.');
  refuses('scope', '--check');
  run(0, 'scope', '--undo', '--yes');
  original['.claude'] = { 'settings.json': Buffer.from('{}\n') };
  original.packages.shop['AGENTS.override.md'] = Buffer.from('Keep this override.');
  assert.deepEqual(snapshot(), original);
});

test('scope rejects conflicting options, unknown agents, missing receipts and non-root targets', t => {
  const { run, refuses } = project(t);
  assert.match(run(0, 'scope', '--help'), /Usage: ape scope/);
  for (const args of [['--yes', '--check'], ['--yes', '--dry-run'], ['--check', '--undo'],
    ['--yes', '--yes'], ['--agent', 'all'], ['--agent=constructor'], ['--target', ' '],
    ['--force'], ['extra']]) assert.match(refuses('scope', ...args), /Usage: ape scope/);
  refuses('scope', '--check');
  refuses('scope', '--undo', '--yes');
  assert.match(refuses('scope', '--target', shop, '--yes'), /Git root/);
});
