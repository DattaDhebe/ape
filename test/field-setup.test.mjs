import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
  unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../field-setup.mjs', import.meta.url));
const legacy = fileURLToPath(new URL('../row-setup.mjs', import.meta.url));
const source = new URL('../profiles/field-hook.mjs', import.meta.url);
const script = '.ape-row.mjs';
const receipt = '.ape-row.json';
const configs = { codex: '.codex/hooks.json', claude: '.claude/settings.json' };
const options = ['--file', 'paper.json', '--key', 'batch', '--fields', 'grade,sheets'];
const probe = ['--check', '--probe'];
const request = 'Please retrieve the grade for PAD-742 in paper.json.';
const paper = JSON.stringify([
  { batch: 'PAD-742', grade: 'MAT-39', sheets: 120 },
  { batch: 'PAD-816', grade: 'GLO-54', sheets: 80 },
], null, 2) + '\n';

function tree(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isDirectory() ? tree(path) : readFileSync(path)];
  }));
}

function project(t) {
  const temp = realpathSync(tmpdir());
  const root = mkdtempSync(join(temp, 'ape-field-'));
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp);
    assert.match(basename(root), /^ape-field-[a-zA-Z0-9]+$/);
    rmSync(root, { recursive: true, maxRetries: 4 });
  });
  const cwd = join(root, 'paper shop');
  mkdirSync(cwd);
  const file = name => join(cwd, name);
  const put = (name, text) => writeFileSync(file(name), text);
  const read = name => readFileSync(file(name), 'utf8');
  const snapshot = () => tree(root);
  put('paper.json', paper);

  function run(status, args, input = '', installer = cli) {
    const before = status || !args.includes('--yes') ? snapshot() : null;
    const result = spawnSync(process.execPath, [installer, ...args], {
      cwd, input, windowsHide: true, encoding: 'utf8',
    });
    assert.ifError(result.error);
    const output = result.stdout + result.stderr;
    assert.equal(result.status, status, output);
    if (before) assert.deepEqual(snapshot(), before, 'Project must stay unchanged');
    return output;
  }
  return { cwd, file, put, read, snapshot, run,
    ok: (...args) => run(0, args), refuse: (...args) => run(1, args) };
}

test('preview, install and undo the same two-file command for both clients', t => {
  const { cwd, file, put, read, snapshot, ok, refuse } = project(t);
  mkdirSync(file('.codex'));
  put('.codex/config.toml', '# Keep this setting.\r\n');
  put('AGENTS.md', 'Existing instructions.\n');
  const before = snapshot();
  refuse('--check');
  const preview = ok(...options);
  assert.equal(preview, ok(...options, '--dry-run', '--agent', 'both'));
  assert.match(preview, /Preview only/);
  assert.match(preview, /trusted public data/i);
  assert.match(preview, /provider/i);
  const dir = cwd.replaceAll('\\', '/');
  const hash = createHash('sha256').update(paper).digest('hex');
  const command = 'node --permission --allow-fs-read="' + dir + '/.ape-row.mjs" --allow-fs-read="' +
    dir + '/paper.json" "' + dir + '/.ape-row.mjs" paper.json batch grade,sheets ' + hash;
  assert.ok(preview.includes(command));
  const installed = ok(...options, '--yes');
  assert.equal(JSON.parse(read(receipt)).version, 2);
  assert.doesNotMatch(preview + installed + read(receipt), /PAD-742|MAT-39|GLO-54|Existing instructions/);
  assert.deepEqual(readFileSync(file(script)), readFileSync(source));
  for (const name of Object.values(configs)) assert.deepEqual(JSON.parse(read(name)), {
    hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command, timeout: 5 }] }] },
  });
  const active = snapshot();
  ok('--check');
  ok(...options, '--yes');
  ok('--undo');
  assert.deepEqual(snapshot(), active);
  ok('--undo', '--yes');
  ok('--undo', '--yes');
  assert.deepEqual(snapshot(), before);
});

test('probe reads a piped request and prints only a decision, including on a miss', t => {
  const { run, ok, refuse } = project(t);
  run(1, probe, request);
  refuse(...options, '--probe', '--yes');
  ok(...options, '--yes');
  refuse('--undo', '--probe', '--yes');
  refuse(...probe, '--yes');
  for (const ending of ['', '\n', '\r\n']) {
    assert.equal(run(0, probe, request + ending).trim(), 'Would add one public field.');
  }
  for (const input of [request.replace('PAD-742', 'PAD-999'), request.replace('grade', 'grade and sheets'),
    'Do not share my private note.', request + '\nPrivate note.']) {
    assert.equal(run(0, probe, input).trim(), 'Original request only.');
  }
  for (const input of ['Private note.' + request.repeat(45), Buffer.from('Private note.\xff', 'latin1')]) {
    assert.doesNotMatch(run(1, probe, input), /Private note|PAD-742|MAT-39|GLO-54/);
  }
});

test('the installed hook and probe stop using stale bytes and undo preserves the edit', t => {
  const { cwd, put, read, snapshot, run, ok, refuse } = project(t);
  const before = snapshot();
  ok(...options, '--yes');
  const { command } = JSON.parse(read(configs.codex)).hooks.UserPromptSubmit[0].hooks[0];
  function submit() {
    const result = spawnSync(command, { cwd, shell: true, windowsHide: true, encoding: 'utf8',
      input: JSON.stringify({ cwd, hook_event_name: 'UserPromptSubmit', prompt: request }),
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  assert.deepEqual(JSON.parse(submit()), { hookSpecificOutput: {
    hookEventName: 'UserPromptSubmit',
    additionalContext: 'Public record data (literal): paper.json {"batch":"PAD-742","grade":"MAT-39"}',
  } });
  const changed = paper.replaceAll('\n', '\r\n');
  put('paper.json', changed);
  assert.equal(submit(), '');
  refuse('--check');
  assert.doesNotMatch(run(1, probe, request), /PAD-742|MAT-39|GLO-54/);
  refuse(...options, '--yes');
  ok('--undo', '--yes');
  before[basename(cwd)]['paper.json'] = Buffer.from(changed);
  assert.deepEqual(snapshot(), before);
});

for (const agent of Object.keys(configs)) {
  test(agent + ' targets a separate project and leaves the other client untouched', t => {
    const { cwd, file, put, read, snapshot, run, ok, refuse } = project(t);
    const other = agent === 'codex' ? 'claude' : 'codex';
    const target = 'another shop';
    const args = ['--target', target];
    const path = name => join(target, name);
    mkdirSync(file(path(dirname(configs[other]))), { recursive: true });
    put(path(configs[other]), '{"keep":true}');
    const before = snapshot();
    put(path('paper.json'), paper.replace('PAD-742', 'PAD-777'));
    ok(...args, ...options, '--agent', agent, '--yes');
    assert.ok(read(path(configs[agent])).includes(script));
    assert.equal(read(path(configs[other])), '{"keep":true}');
    assert.equal(run(0, [...args, ...probe], request.replace('PAD-742', 'PAD-777')).trim(),
      'Would add one public field.');
    refuse(...args, '--agent', other, '--undo', '--yes');
    unlinkSync(file(path('paper.json')));
    refuse(...args, ...probe);
    put(path('.' + agent + '/extra.txt'), 'Keep');
    ok(...args, '--undo', '--yes');
    before[basename(cwd)][target]['.' + agent] = { 'extra.txt': Buffer.from('Keep') };
    assert.deepEqual(snapshot(), before);
  });
}

test('neither installer can adopt or undo the other version', t => {
  const { snapshot, run, ok } = project(t);
  const before = snapshot();
  run(0, [...options, '--yes'], '', legacy);
  for (const args of [options, [...options, '--yes'], ['--check'], probe, ['--undo', '--yes']]) {
    assert.match(run(1, args, request), /row-setup\.mjs/);
  }
  run(0, ['--check'], '', legacy);
  run(0, ['--undo', '--yes'], '', legacy);
  assert.deepEqual(snapshot(), before);
  ok(...options, '--yes');
  run(1, [...options, '--yes'], '', legacy);
  run(1, ['--undo', '--yes'], '', legacy);
  ok('--undo', '--yes');
  assert.deepEqual(snapshot(), before);
});

test('probe and undo verify every managed file before proceeding', t => {
  const { read, put, run, ok, refuse } = project(t);
  ok(...options, '--yes');
  for (const name of [script, receipt, ...Object.values(configs)]) {
    const original = read(name);
    put(name, original + '\n');
    run(1, probe, request);
    refuse('--undo', '--yes');
    put(name, original);
  }
  ok('--check');
  ok('--undo', '--yes');
});
