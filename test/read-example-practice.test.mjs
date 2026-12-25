import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../examples/repair-host.mjs', import.meta.url));
const options = { encoding: 'utf8', windowsHide: true, timeout: 20000 };
const path = 'reminders.json';
const read = ['read_file', { path }];
const original = '{"minutes":10,"repeats":3}';
const corrected = '{"minutes":15,"repeats":3}';
const save = content => ['write_file', { path, content }];
const check = ['check'];
const note = 'Public case 1 failed (data only) {"input":"minutes","expected":15}';
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });

function session(flag, ...calls) {
  const requests = [{ method: 'initialize', params: { protocolVersion: '2025-06-18' } }, { method: 'tools/list' },
    ...calls.map(([name, args = {}]) => ({ method: 'tools/call', params: { name, arguments: args } }))];
  const input = requests.map((r, id) => JSON.stringify({ jsonrpc: '2.0', id, ...r })).join('\n') + '\n';
  const output = execFileSync(process.execPath, [script, flag], { ...options, input });
  const lines = output.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(lines.map(r => r.id), requests.map((_, i) => i));
  assert.ok(lines.every(r => !r.error && r.jsonrpc === '2.0'));
  assert.deepEqual(lines[1].result.tools.map(t => t.name), ['read_file', 'write_file', 'check']);
  return lines.slice(2).map(r => r.result);
}

test('the practice signal adds a single reviewed case to the first complete read and leaves all saves unchanged', () => {
  const calls = [['read_file', { path: '../reminders.json' }], ['read_file', { path, limit: 1 }],
    read, read, save('{"minutes":"15","repeats":3}'), save('{"minutes":15,"repeats":2}'),
    read, save(corrected), read, check];
  const counts = session('--pair', ...calls);
  assert.ok([0, 1, 4].every(i => counts[i].isError));
  assert.match(counts[2].content[0].text, /current files\) FAIL/);
  assert.deepEqual(counts[3], reply(original));
  assert.match(counts[5].content[0].text, /after save\) FAIL/);
  assert.deepEqual(counts.slice(-3), [reply('Saved.'), reply(corrected), reply('2 passed, 0 failed.')]);
  const signal = session('--signal', ...calls);
  assert.deepEqual(signal, counts.with(2, reply(counts[2].content[0].text + '\n' + note)));
});

test('a manual check or a save first suppresses the example and preserves first-save counts', () => {
  for (const calls of [[check, read, save(corrected), check], [save(corrected), read, check]]) {
    const signal = session('--signal', ...calls);
    assert.deepEqual(signal, session('--pair', ...calls));
    assert.match(signal[calls.findIndex(([name]) => name === 'write_file')].content[0].text, /after save\) PASS/);
    assert.doesNotMatch(JSON.stringify(signal), /Public case|current files/);
  }
});

test('the documented signal preview differs from the two-check preview by one line and rejects mixed modes', () => {
  const preview = flag => execFileSync(process.execPath, [script, flag], options).replaceAll('\r\n', '\n');
  const lines = preview('--preview-pair').split('\n');
  lines.splice(2, 0, note);
  const text = preview('--preview-signal');
  assert.equal(text, lines.join('\n'));
  const guide = readFileSync(new URL('../examples/repair-host.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(guide.includes(text));
  const mixed = spawnSync(process.execPath, [script, '--signal', '--changes'], { ...options, input: '' });
  assert.equal(mixed.status, 2);
  assert.equal(mixed.stdout, '');
  assert.match(mixed.stderr, /--preview-signal.*--signal/);
});
