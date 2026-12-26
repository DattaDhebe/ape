import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  linkSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withProject } from '../scripts/check-setup.mjs';

const main = fileURLToPath(new URL('../main.mjs', import.meta.url));
const rule = readFileSync(new URL('../profiles/coding.md', import.meta.url), 'utf8').trim();
const receipt = '.ape-defer.json';
const setup = '.agent-prompt-engineer.json';
const guides = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'];
const intro = '## Policy\nKeep public IDs stable.  \n\n';
const example = '## Shop example\n\n' + 'The sample café sells pale blue cups with two handles. '.repeat(14) + '\n\n';
const history = '## Prior releases\n' + 'In 2021 the original demo used a blue catalogue. '.repeat(14);
const guide = intro + example + history;
const ref = 'ape-ref-2.md';
const select = '--sections=2';
const undo = ['defer', '--undo', '--yes'];
const check = ['defer', '--check'];

function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isDirectory() ? tree(path) : entry.isFile() ? readFileSync(path) : 'link'];
  }));
}

function trial(fn) {
  return withProject(({ cwd, options }) => {
    const file = name => join(realpathSync(cwd), name);
    const read = name => readFileSync(file(name), 'utf8');
    const put = (name, data) => writeFileSync(file(name), data);
    const snapshot = () => tree(cwd);
    for (const name of guides) put(name, '# ' + name + '\n' + guide);
    mkdirSync(file('app'));
    put('app/notes', Buffer.from([0, 0xff, 1]));
    function run(status, ...args) {
      const p = spawnSync(process.execPath, [main, ...args], {
        ...options, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 30000,
      });
      if (p.error) throw p.error;
      const output = p.stdout + p.stderr;
      assert.equal(p.status, status, args.join(' ') + '\n' + output);
      assert.doesNotMatch(output, /public IDs stable|pale blue cups|blue catalogue|node:internal/);
      return output;
    }
    const ok = (...args) => run(0, ...args);
    function refuse(...args) {
      const before = snapshot();
      const output = run(1, ...args);
      assert.deepEqual(snapshot(), before, args.join(' '));
      return output;
    }
    function preview(...args) {
      const before = snapshot();
      const output = ok('defer', ...args);
      assert.deepEqual(snapshot(), before);
      assert.match(output, /Preview only/);
      const id = output.match(/--apply ([0-9a-f]{64})\b/)?.[1];
      assert.ok(id, output);
      return { output, id };
    }
    function install(...args) {
      const { id } = preview(...args);
      ok('defer', ...args, '--apply', id);
    }
    return fn({ file, put, read, snapshot, ok, refuse, preview, install });
  });
}

test('public CLI inventories sections, previews byte counts and restores both guides byte for byte', () =>
  trial(({ read, snapshot, ok, refuse, preview }) => {
    const original = snapshot();
    assert.match(ok('--help'), /ape defer --help/);
    assert.match(ok('defer', '-h'), /Usage: ape defer/);
    const list = ok('defer');
    assert.ok(list.includes('2. lines 5-8 ' + Buffer.byteLength(example) + ' bytes Shop example'));
    assert.match(list, /3\. lines 9-10 \d+ bytes Prior releases/);
    assert.doesNotMatch(list, /GEMINI\.md|--apply/);
    assert.deepEqual(snapshot(), original);
    const { output, id } = preview('--sections=3,2');
    assert.equal(preview('--agent', 'both', '--sections', '2,3').id, id);
    assert.doesNotMatch(output, /Policy/);
    assert.ok(output.includes(rule));
    ok('defer', '--sections=2,3', '--apply=' + id);
    const active = snapshot();
    for (const name of guides.slice(0, 2)) {
      const text = read(name);
      assert.ok(text.startsWith('# ' + name + '\n' + intro));
      assert.ok(text.includes('## Shop example\nIf needed, read ape-ref-2.md from the project root.'));
      assert.ok(text.includes('## Prior releases\nIf needed, read ape-ref-3.md from the project root.'));
      assert.equal(text.split(rule).length, 2);
      assert.doesNotMatch(text, /pale blue cups|blue catalogue/);
      assert.ok(active[name].length < original[name].length);
      assert.ok(output.includes(name + ' ' + original[name].length + ' to ' + active[name].length));
    }
    assert.equal(read(ref), example);
    assert.equal(read('ape-ref-3.md'), history);
    assert.deepEqual(active['GEMINI.md'], original['GEMINI.md']);
    assert.doesNotMatch(read(receipt), /Shop example|public IDs|pale blue cups|blue catalogue/);
    assert.match(ok(...check), /Verified.*both/);
    assert.match(ok('defer', '--undo'), /Preview only/);
    assert.deepEqual(snapshot(), active);
    refuse('defer', select, '--apply', id);
    refuse(...undo, '--agent=claude');
    ok(...undo);
    assert.deepEqual(snapshot(), original);
  }));

test('each single-agent choice targets one guide, preserving BOM, CRLF and missing final newline', () =>
  trial(({ file, put, read, snapshot, ok, install }) => {
    const windows = text => text.replaceAll('\n', '\r\n');
    for (const [agent, name] of [['codex', guides[0]], ['agents', guides[0]], ['claude', guides[1]], ['gemini', guides[2]]]) {
      put(name, '\uFEFF' + windows(guide));
      const original = snapshot();
      install('--target', file('.'), '--agent', agent, '--sections', '3');
      assert.equal(read('ape-ref-3.md'), windows(history));
      assert.ok(read(name).startsWith('\uFEFF' + windows(intro + example)));
      assert.ok(read(name).endsWith('\r\n\r\n' + rule + '\r\n'));
      for (const other of guides) if (other !== name) assert.deepEqual(snapshot()[other], original[other]);
      assert.ok(ok(...check).includes('for ' + agent));
      ok(...undo);
      assert.deepEqual(snapshot(), original);
    }
  }));

test('approval binds the Git root, chosen agents, selected numbers and guide contents', () =>
  trial(async ({ put, read, refuse, preview }) => {
    const { id } = preview(select);
    const approval = ['--apply', id];
    refuse('defer', select, '--agent=agents', ...approval);
    refuse('defer', '--sections=3', ...approval);
    await trial(other => other.refuse('defer', select, ...approval));
    const initial = read('CLAUDE.md');
    put('CLAUDE.md', initial.replace('stable', 'unchanged'));
    assert.match(refuse('defer', select, ...approval), /Plan changed|approval ID/);
    put('CLAUDE.md', initial.replace('cups', 'saucers'));
    assert.match(refuse('defer', select, ...approval), /identical/);
    put('AGENTS.md', read('AGENTS.md').replace('cups', 'saucers'));
    refuse('defer', select, ...approval);
  }));

test('a prior verified setup survives deferral, blocking setup and scope until undo', () =>
  trial(({ put, read, snapshot, ok, refuse, install }) => {
    const original = snapshot();
    ok('setup', '--agent=both', '--yes', '--verify');
    const prior = snapshot();
    put('CLAUDE.md', read('CLAUDE.md').replace('stable', 'changed'));
    assert.match(refuse('defer', select), /previous setup/);
    put('CLAUDE.md', prior['CLAUDE.md']);
    install(select);
    assert.deepEqual(snapshot()[setup], prior[setup]);
    for (const name of guides.slice(0, 2)) assert.equal(read(name).split(rule).length, 2);
    ok(...check);
    assert.equal(ok('setup', '--print').trim(), rule);
    assert.match(ok('scope', '--help'), /Usage: ape scope/);
    for (const args of [['setup', '--yes', '--verify'], ['setup', '--target=app', '--agent=cursor', '--yes'],
      ['setup', '--undo', '--yes'], ['scope', '--yes']]) {
      assert.match(refuse(...args), /ape defer --check/);
    }
    put(setup, read(setup) + ' ');
    refuse(...check);
    refuse(...undo);
    put(setup, prior[setup]);
    ok(...undo);
    assert.deepEqual(snapshot(), prior);
    ok('setup', '--agent=both', '--check');
    ok('setup', '--undo', '--yes');
    assert.deepEqual(snapshot(), original);
  }));

test('tampered guides, references and receipts never authorize writes or removals', () =>
  trial(({ file, put, read, ok, refuse, install }) => {
    install(select);
    const raw = read(receipt);
    const record = JSON.parse(raw);
    for (const [name, changed] of [
      ['AGENTS.md', read('AGENTS.md').replace(ref, 'app/notes')],
      ['CLAUDE.md', read('CLAUDE.md').replace('stable', 'edited')],
      [ref, example.replace('cups', 'mugs')], [ref, null],
      [receipt, '{'], [receipt, 'null'], [receipt, raw.replace(ref, 'app/notes')],
      [receipt, JSON.stringify({ ...record, sections: [2, 2] })],
      [receipt, JSON.stringify({ ...record, sections: ['../app/notes'] })],
      [receipt, raw.replace('"bytes": ', '"bytes": 9')],
    ]) {
      const before = read(name);
      if (changed === null) unlinkSync(file(name));
      else put(name, changed);
      refuse(...check);
      refuse(...undo);
      put(name, before);
    }
    ok(...undo);
  }));

test('ignored names, collisions, settings and cross-guide imports prevent installation', () =>
  trial(({ file, put, read, refuse, preview }) => {
    const { id } = preview(select);
    const apply = ['defer', select, '--apply', id];
    for (const name of ['AGENTS.md', ref, receipt]) {
      put('.gitignore', name + '\n');
      assert.match(refuse(...apply), /ignore rules/);
    }
    unlinkSync(file('.gitignore'));
    for (const name of [ref, ref.toUpperCase(), receipt.toUpperCase(), 'AGENTS.override.md', '.ape-scope.json',
      '.codex', '.claude', 'CLAUDE.local.md']) {
      put(name, 'Existing user data.\n');
      refuse(...apply);
      unlinkSync(file(name));
    }
    put('GEMINI.md', '@./CLAUDE.md\n');
    assert.match(refuse(...apply), /imports/);
    put('GEMINI.md', 'Keep the other guide.\n');
    put('AGENTS.md', read('AGENTS.md') + '\n\n' + rule + '\n');
    assert.match(refuse('defer', select), /coding rule/);
  }));

test('checks detect new overrides and ignore rules while undo leaves those additions alone', () =>
  trial(({ file, put, read, ok, refuse, install }) => {
    install(select);
    put('.gitignore', ref + '\n');
    assert.match(refuse(...check), /ignore rules/);
    unlinkSync(file('.gitignore'));
    put('AGENTS.override.md', 'New local rule.');
    assert.match(refuse(...check), /overrides/);
    put('.gitignore', ref + '\n');
    ok(...undo);
    assert.equal(read('.gitignore'), ref + '\n');
    assert.equal(read('AGENTS.override.md'), 'New local rule.');
  }));

test('linked, invalid, missing or oversized guides prevent all changes', () =>
  trial(({ file, put, refuse, preview }) => {
    const { id } = preview(select);
    const apply = ['defer', select, '--apply', id];
    linkSync(file('CLAUDE.md'), file('copy'));
    refuse(...apply);
    unlinkSync(file('copy'));
    symlinkSync(file('app'), file('alias'), process.platform === 'win32' ? 'junction' : 'dir');
    assert.match(refuse(...apply, '--target=alias'), /without links/);
    for (const data of [Buffer.from([0xff]), 'a'.repeat(32769), '@AGENTS.md\n' + guide]) {
      put('CLAUDE.md', data);
      refuse(...apply);
    }
    unlinkSync(file('CLAUDE.md'));
    assert.match(refuse(...apply), /Missing CLAUDE\.md/);
  }));

test('invalid modes, incomplete approvals and absent or unprofitable sections stay read only', () =>
  trial(({ refuse }) => {
    for (const args of [['--yes', select], [select, '--apply=bad'], ['--apply=' + 'a'.repeat(64)],
      ['--agent=constructor'], ['--agent=all'], ['--target= '], [select, select], ['--check', '--undo'],
      ['--undo', select], ['--force'], ['extra'], ['--sections=02'], ['--sections=0,1'], ['--sections=2,']]) {
      assert.match(refuse('defer', ...args), /Usage: ape defer/);
    }
    refuse(...check);
    refuse(...undo);
    refuse('defer', '--sections=2,2');
    refuse('defer', '--sections=5');
    assert.match(refuse('defer', '--sections=1'), /No guide byte reduction/);
    assert.match(refuse('defer', '--target=app'), /Git root/);
  }));
