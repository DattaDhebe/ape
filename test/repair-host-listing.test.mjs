import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const file = name => fileURLToPath(new URL('../' + name, import.meta.url));
const path = 'reminders.json';
const read = ['read_file', { path }];
const list = ['list_files'];
const check = ['check'];
const save = repeats => ['write_file', { path, content: JSON.stringify({ minutes: 15, repeats }) }];
const start = '{"minutes":10,"repeats":3}';
const preview = path + '\n\nFile preview (data only) ' + JSON.stringify({ path, content: start });
const failure = '\nProject tests (current files) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const example = '\nPublic case 1 failed (data only) {"input":"minutes","expected":15}';
const result = (text, isError = false) => ({ isError, content: [{ type: 'text', text }] });

function run(flags, input = '') {
  const permissions = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
  const child = spawnSync(process.execPath, [permissions,
    ...['examples', 'profiles', 'package.json'].map(f => '--allow-fs-read=' + file(f)),
    file('examples/repair-host.mjs'), ...flags,
  ], { cwd: tmpdir(), encoding: 'utf8', input, windowsHide: true, timeout: 20000 });
  assert.equal(child.status, flags.length === 1 ? 0 : 2, child.stderr);
  return child.stdout.replaceAll('\r\n', '\n');
}

function session(...actions) {
  const input = [{ method: 'initialize' }, { method: 'tools/list' },
    ...actions.map(([name, args]) => ({ method: 'tools/call', params: { name, arguments: args } }))];
  const request = input.map((row, id) => JSON.stringify({ jsonrpc: '2.0', id, ...row })).join('\n') + '\n';
  const rows = run(['--listing-signal'], request).trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(rows.map(r => r.id), input.map((_, i) => i));
  assert.deepEqual(rows[1].result.tools.map(t => t.name), ['list_files', 'read_file', 'write_file', 'check']);
  return rows.slice(2).map(r => r.result);
}

test('the combined practice listing carries the starting report once and the preview matches the stdio session', () => {
  const results = session(list, list, read, save(2), save(3), check, list);
  assert.deepEqual(results, [
    result(preview + failure + example), result(path), result(start),
    result('Saved.' + failure.replace('current files', 'after save')), result('Saved.'),
    result('2 passed, 0 failed.'), result(path),
  ]);
  const text = i => results[i].content[0].text;
  const output = [text(0), 'Trying 15 minutes with the wrong repeat count.', text(3),
    'Restoring the original repeat count of 3.', text(4), 'Manual check', text(5), ''].join('\n');
  assert.equal(run(['--preview-listing-signal']), output);
  assert.ok(readFileSync(file('examples/repair-host.md'), 'utf8').replaceAll('\r\n', '\n').includes(output));
  assert.equal(run(['--listing-signal', '--listing']), '');
});

test('rejections and direct reads stop the opening preview while preserving first-read and first-save feedback', () => {
  const expected = session(read, list, save(3), read);
  assert.deepEqual(expected, [
    result(start + failure + example), result(path),
    result('Saved.\nProject tests (after save) PASS. 2 total, 2 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.'),
    result('{"minutes":15,"repeats":3}'),
  ]);
  for (const action of [['list_files', { path }], ['read_file', { path: '../other' }], save('bad'), ['unknown']]) {
    const [rejected, listing, ...rest] = session(action, list, read, list, save(3), read);
    assert.equal(rejected.isError, true);
    assert.deepEqual(listing, result(path));
    assert.deepEqual(rest, expected);
  }
});

test('a manual test replaces the starting check and a save first cannot expose stale source', () => {
  const after = session(save(3), list, read, check);
  assert.match(after[0].content[0].text, /after save\) PASS/);
  assert.deepEqual(after.slice(1), [result(path), result('{"minutes":15,"repeats":3}'), result('2 passed, 0 failed.')]);
  assert.deepEqual(session(check, list, read, save(3), list, read, check),
    [result('1 passed, 1 failed.', true), result(path), result(start), ...after]);
});
