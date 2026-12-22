import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { practice } from '../examples/repair-host.mjs';

const script = fileURLToPath(new URL('../examples/repair-host.mjs', import.meta.url));
const path = 'reminders.json';
const next = { path, content: '{"minutes":15,"repeats":3}' };
const start = '{"minutes":10,"repeats":3}';
const text = result => result.content[0].text;

test('practice accepts only the one in-memory file and two integer settings', async () => {
  const host = practice(true);
  for (const args of [
    null, [], {}, { ...next, path: '../reminders.json' }, { ...next, cmd: 'unavailable' },
    ...['{', 'null', '[]', '{"minutes":true,"repeats":3}', '{"minutes":25.1,"repeats":2}',
      '{"minutes":15,"repeats":3,"extra":"value"}', ' '.repeat(1025) + next.content].map(content => ({ path, content })),
  ]) assert.equal((await host.call('write_file', args)).isError, true);
  assert.equal((await host.call('other', next)).isError, true);
  assert.equal((await host.call('read_file', { path: 'other' })).isError, true);
  assert.equal((await host.call('check', { path })).isError, true);
  assert.equal(text(await host.call('read_file', { path })).split('\n')[0], start);
  assert.equal(text(await host.call('read_file', { path })), start);
  host.close();
});

test('a manual failure replaces the initial check, and a second instance starts clean', async () => {
  const host = practice(true);
  const failure = await host.call('check');
  assert.equal(failure.isError, true);
  assert.equal(text(failure), '1 passed, 1 failed.');
  assert.equal(text(await host.call('read_file', { path })), start);
  const bad = await host.call('write_file', { path, content: '{"minutes":15,"repeats":4}' });
  assert.equal(bad.isError, false);
  assert.match(text(bad), /after save\) FAIL/);
  assert.match(text(await host.call('write_file', next)), /after save\) PASS/);
  assert.equal(text(await host.call('read_file', { path })), next.content);
  const other = practice(false);
  assert.equal(text(await other.call('read_file', { path })), start);
  other.close();
  host.close();
});

function exercise(flag) {
  const request = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params });
  const tool = (id, name, args = {}) => request(id, 'tools/call', { name, arguments: args });
  const input = ['{', request(1, 'tools/list'), request(2, 'initialize', { protocolVersion: '2025-06-18' }),
    request(undefined, 'notifications/initialized'), request(3, 'tools/list'), tool(4, 'read_file', { path }),
    tool(5, 'write_file', next), tool(6, 'check'), tool(7, 'read_file', { path }), request(8, 'other'),
    request(9, 'ping'), ''].join('\n');
  const lines = execFileSync(process.execPath, [script, flag], {
    input, windowsHide: true, encoding: 'utf8', timeout: 20000,
  }).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(lines.map(r => r.id), [null, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(lines.every(r => r.jsonrpc === '2.0'));
  assert.equal(lines[0].error.code, -32700);
  assert.equal(lines[1].error.code, -32600);
  assert.equal(lines[2].result.protocolVersion, '2025-06-18');
  assert.deepEqual(lines[3].result.tools.map(t => t.name), ['read_file', 'write_file', 'check']);
  assert.equal(lines[8].error.code, -32601);
  assert.deepEqual(lines[9].result, {});
  return lines.slice(4, 8).map(r => text(r.result));
}

test('the stdio example changes only test feedback and its default preview exits', () => {
  const preview = execFileSync(process.execPath, [script], { windowsHide: true, encoding: 'utf8' });
  const manual = exercise('--manual'), automatic = exercise('--stdio');
  assert.deepEqual(manual, [start, 'Saved.', '2 passed, 0 failed.', next.content]);
  assert.deepEqual(automatic.slice(2), manual.slice(2));
  assert.match(automatic[0], /current files\) FAIL/);
  assert.match(automatic[1], /after save\) PASS/);
  assert.equal(preview.trim(), automatic.slice(0, 2).join('\n'));
});
