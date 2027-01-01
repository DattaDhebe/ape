import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8').trim();
const receipt = '.ape-scope.json';
const shop = 'packages/shop', rent = 'packages/rent';
const both = ['--agent', 'both', '--folders', rent + ',' + shop];
const source = [
  '# Header', 'Global rules.', '',
  '## packages/shop', '', 'First paragraph overview.', 'Continued here.', '', 'Shop details.', '',
  '## packages/rent', '', 'Rent summary.', '', 'Rent details.',
].join('\n');

function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isDirectory() ? tree(path) : readFileSync(path)];
  }));
}

function project(t) {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'ape-overview-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp);
    assert.match(basename(root), /^ape-overview-[a-zA-Z0-9]{6}$/);
    rmSync(root, { recursive: true, maxRetries: 3 });
  });
  const put = (name, data) => writeFileSync(join(root, name), data);
  const read = name => readFileSync(join(root, name), 'utf8');
  const snapshot = () => tree(root);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  Object.assign(env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(root, 'empty.gitconfig'), XDG_CONFIG_HOME: root });
  const options = { env, windowsHide: true, input: '', encoding: 'utf8' };
  execFileSync('git', ['init', '--quiet', '--template=', '--initial-branch=main', root], options);
  for (const path of [shop, rent]) mkdirSync(join(root, path), { recursive: true });
  put('AGENTS.md', '\uFEFF' + source.replaceAll('\n', '\r\n') + '\r\n');
  put('CLAUDE.md', source);

  function invoke(name, status, ...args) {
    const script = fileURLToPath(new URL('../' + name + '.mjs', import.meta.url));
    const before = status ? snapshot() : null;
    const p = spawnSync(process.execPath, [script, '--target', root, ...args], options);
    if (p.error) throw p.error;
    const output = p.stdout + p.stderr;
    assert.equal(p.status, status, [name, ...args].join(' ') + '\n' + output);
    assert.doesNotMatch(output, /Shop details|Rent details|Global rules|node:internal/);
    if (before) assert.deepEqual(snapshot(), before);
    return output;
  }
  const run = (...args) => invoke('overview', 0, ...args);
  const refuses = (...args) => invoke('overview', 1, ...args);
  return { run, refuses, invoke, snapshot, read, put };
}

test('overview previews, retains each summary in place and restores exact bytes for both agents', t => {
  const { run, snapshot, read } = project(t);
  const original = snapshot();
  const preview = run(...both);
  assert.ok(preview.includes(shop + '/AGENTS.md') && preview.includes(rent + '/CLAUDE.md'));
  assert.deepEqual(snapshot(), original);
  run(...both, '--yes');
  const installed = snapshot();
  assert.equal(JSON.parse(read(receipt)).version, 2);
  assert.doesNotMatch(read(receipt), /Shop details|Rent details|Global rules/);
  for (const file of ['AGENTS.md', 'CLAUDE.md']) {
    const marker = path => 'Optional reference in ' + path + '/' + file + ' from the Git root.';
    const expected = original[file].toString().trimEnd()
      .replace('Shop details.', marker(shop)).replace('Rent details.', marker(rent));
    assert.deepEqual(read(file).split(rule).map(s => s.trimEnd()), [expected, '']);
    assert.match(read(shop + '/' + file), /Shop details\./);
    assert.match(read(rent + '/' + file), /Rent details\./);
  }
  run('--check');
  run('--undo');
  assert.deepEqual(snapshot(), installed);
  run('--undo', '--yes');
  assert.deepEqual(snapshot(), original);
});

test('overview scopes only the requested folder and agent, inferred on check and undo', t => {
  const { run, snapshot, read } = project(t);
  const original = snapshot();
  for (const [agent, file, other] of [['codex', 'AGENTS.md', 'CLAUDE.md'], ['claude', 'CLAUDE.md', 'AGENTS.md']]) {
    run('--folders', shop, '--agent', agent, '--yes');
    const installed = snapshot();
    assert.deepEqual(installed[other], original[other]);
    assert.deepEqual(Object.keys(installed.packages.shop), [file]);
    assert.deepEqual(installed.packages.rent, {});
    assert.ok(read(file).replaceAll('\r\n', '\n').includes('## packages/rent\n\nRent summary.\n\nRent details.'));
    run('--check');
    run('--undo', '--yes');
    assert.deepEqual(snapshot(), original);
  }
});

test('overview requires an explicit allowlist and complete, unambiguous level-two sections', t => {
  const { put, refuses } = project(t);
  refuses('--yes');
  refuses('--folders', shop + ',' + shop, '--yes');
  refuses('--folders', '../shop', '--yes');
  for (const invalid of [
    source.replace(rent, 'packages/rental'),
    source.replace('## ' + rent, '### ' + rent),
    source + '\n\n## ' + rent + '\n\nAnother summary.\n\nMore details.',
    source.replace('\n\nRent details.', ''),
    source.replace('Rent details.', '```\nRent details.\n```'),
  ]) {
    put('CLAUDE.md', invalid);
    refuses(...both, '--yes');
  }
  put('CLAUDE.md', source);
  put(rent + '/CLAUDE.md', 'Local instructions.');
  refuses(...both, '--yes');
});

test('edited guides block verification and undo for the whole overview', t => {
  const { run, put, read, refuses } = project(t);
  run(...both, '--yes');
  for (const path of ['AGENTS.md', rent + '/CLAUDE.md']) {
    const prior = read(path);
    put(path, prior + 'User edit.');
    refuses('--check');
    refuses('--undo', '--yes');
    put(path, prior);
  }
  run('--undo', '--yes');
});

test('neither installer takes over or undoes the other receipt', t => {
  const { run, put, refuses, invoke } = project(t);
  run(...both, '--yes');
  invoke('scope', 1, '--yes');
  invoke('scope', 1, '--undo', '--yes');
  run('--undo', '--yes');
  put('AGENTS.md', '## Optional reference (./packages/shop)\nShop details.\n## End optional reference\n');
  invoke('scope', 0, '--agent', 'codex', '--yes');
  refuses('--agent', 'claude', '--folders', rent, '--yes');
  refuses('--undo', '--yes');
  invoke('scope', 0, '--undo', '--yes');
});
