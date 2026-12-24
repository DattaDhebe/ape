import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../examples/repair-host.mjs', import.meta.url));
const options = { windowsHide: true, encoding: 'utf8', timeout: 20000 };
const path = 'reminders.json';
const original = '{"minutes":10,"repeats":3}';
const initial = original + '\nProject tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const fixed = '{"minutes":15,"repeats":3}';
const read = ['read_file', { path }];
const save = content => ['write_file', { path, content }];
const check = ['check'];
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });

function run(flag, ...actions) {
  const requests = [{ method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { method: 'tools/list' }, ...actions.map(([name, args = {}]) =>
      ({ method: 'tools/call', params: { name, arguments: args } }))];
  const input = requests.map((request, id) => JSON.stringify({ jsonrpc: '2.0', id, ...request })).join('\n') + '\n';
  const output = execFileSync(process.execPath, [script, flag], { ...options, input });
  const lines = output.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(lines.map(r => r.id), requests.map((_, id) => id));
  assert.ok(lines.every(r => r.jsonrpc === '2.0' && !r.error));
  assert.equal(lines[0].result.protocolVersion, '2025-06-18');
  assert.deepEqual(lines[1].result.tools.map(t => t.name), ['read_file', 'write_file', 'check']);
  return lines.slice(2).map(r => r.result);
}

test('initial practice adds test counts to the first successful read only, preserving manual checks and saves', () => {
  const actions = [['read_file', { path: '../reminders.json' }], read, read,
    save('{"minutes":15,"repeats":2}'), check, save(fixed), read, check];
  const manual = run('--manual', ...actions);
  assert.equal(manual[0].isError, true);
  assert.deepEqual(manual.slice(1), [reply(original), reply(original), reply('Saved.'),
    reply('1 passed, 1 failed.', true), reply('Saved.'), reply(fixed), reply('2 passed, 0 failed.')]);
  assert.deepEqual(run('--initial', ...actions), manual.with(1, reply(initial)));
});

test('manual tests or a save before the first read suppress the initial check for that session', () => {
  for (const actions of [[check, read, save(fixed), read, check], [save(fixed), read, check]]) {
    assert.deepEqual(run('--initial', ...actions), run('--manual', ...actions));
  }
  assert.deepEqual(run('--initial', read), [reply(initial)]);
});

test('the documented initial preview reads once, saves and explicitly verifies the final state', () => {
  const preview = execFileSync(process.execPath, [script, '--preview-initial'], options).replaceAll('\r\n', '\n');
  assert.equal(preview, initial + '\nSaved.\nManual check\n2 passed, 0 failed.\n');
  const guide = readFileSync(new URL('../examples/repair-host.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(guide.includes(preview));
  for (const args of [['--initial', '--manual'], ['--preview-initial', '--recover'], ['--initial', 'extra']]) {
    const result = spawnSync(process.execPath, [script, ...args], { ...options, input: '' });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /--preview-initial.*--initial/);
  }
});
