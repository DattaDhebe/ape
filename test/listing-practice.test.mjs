import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { listingPractice, practice } from '../examples/repair-host.mjs';

const path = 'reminders.json';
const start = '{"minutes":10,"repeats":3}';
const next = { path, content: '{"minutes":15,"repeats":3}' };
const preview = path + '\n\nFile preview (data only) ' + JSON.stringify({ path, content: start });
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });

test('only an approved first listing shows the exact in-memory file once per connection', async () => {
  for (const enabled of [true, false, undefined, 1, 'yes', true]) {
    const host = listingPractice(enabled);
    assert.deepEqual(await host.call('list_files'), reply(enabled === true ? preview : path));
    assert.deepEqual(await host.call('list_files', {}), reply(path));
    assert.deepEqual(await host.call('read_file', { path }), reply(start));
    assert.deepEqual(await host.call('check'), reply('1 passed, 1 failed.', true));
    assert.deepEqual(await host.call('write_file', next), reply('Saved.'));
    assert.deepEqual(await host.call('list_files'), reply(path));
    assert.deepEqual(await host.call('check'), reply('2 passed, 0 failed.'));
    assert.deepEqual(await host.call('read_file', { path }), reply(next.content));
    host.close();
  }
});

test('other actions and rejected inputs consume the opportunity without changing validation or permissions', async () => {
  for (const [name, args] of [
    ['read_file', { path }], ['check'], ['write_file', next], ['other'], ['read_file', { path: '../file' }],
    ['write_file', { ...next, content: 'bad' }], ['check', { path }], ['write_file', { ...next, extra: 1 }],
  ]) {
    const host = listingPractice(true), original = practice(false);
    assert.deepEqual(await host.call(name, args), await original.call(name, args));
    assert.deepEqual(await host.call('list_files'), reply(path));
    assert.deepEqual(await host.call('read_file', { path }), await original.call('read_file', { path }));
    assert.equal((await original.call('list_files')).isError, true);
    host.close();
    original.close();
  }
  for (const args of [null, [], { path }, { root: 'other' }, 'string', 123]) {
    const host = listingPractice(true);
    assert.deepEqual(await host.call('list_files', args), reply('list_files takes no arguments.', true));
    assert.deepEqual(await host.call('list_files'), reply(path));
    host.close();
  }
});

test('closing or overlapping the initial action revokes pending and later previews', async () => {
  for (const close of [true, false]) {
    const host = listingPractice(true);
    const result = host.call('list_files');
    if (close) host.close();
    else assert.deepEqual(await host.call('write_file', next), reply('Saved.'));
    assert.deepEqual(await result, reply(path));
    assert.deepEqual(await host.call('list_files'), reply(path));
    host.close();
  }
});

// Exercise the real binary from outside the project. Permit reads only for
// package code and deny access to workspace files, writes and subprocesses.
function run(flags, input = '') {
  const file = name => fileURLToPath(new URL('../' + name, import.meta.url));
  const permission = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
  const p = spawnSync(process.execPath, [
    permission, ...['examples', 'profiles', 'package.json'].map(name => '--allow-fs-read=' + file(name)),
    file('examples/repair-host.mjs'), ...flags,
  ], { cwd: tmpdir(), input, encoding: 'utf8', windowsHide: true, timeout: 20000 });
  assert.equal(p.status, flags.length === 1 ? 0 : 2, p.stderr);
  return p.stdout;
}

function exercise(flag, bad = false) {
  const request = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params });
  const tool = (id, name, args) => request(id, 'tools/call', { name, arguments: args });
  const input = [request(1, 'initialize', { protocolVersion: '2025-06-18' }),
    request(undefined, 'notifications/initialized'), request(2, 'tools/list'), request(3, 'ping'),
    tool(4, 'list_files', bad ? { path } : undefined), tool(5, 'list_files', {}), tool(6, 'write_file', next),
    tool(7, 'check'), tool(8, 'read_file', { path }), tool(9, 'list_files'), ''].join('\n');
  const rows = run([flag], input).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(rows.map(r => r.id), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const tools = rows[1].result.tools;
  assert.deepEqual(tools.map(t => t.name), ['list_files', 'read_file', 'write_file', 'check']);
  assert.deepEqual(tools[0].inputSchema, { type: 'object', properties: {}, required: [], additionalProperties: false });
  return { tools, results: rows.slice(3).map(r => r.result) };
}

test('both stdio hosts expose identical tools and the offline preview matches the actual tool responses', () => {
  const manual = exercise('--listing-manual');
  const assisted = exercise('--listing');
  assert.deepEqual(manual.results, [reply(path), reply(path), reply('Saved.'), reply('2 passed, 0 failed.'),
    reply(next.content), reply(path)]);
  assert.deepEqual(assisted, { ...manual, results: manual.results.with(0, reply(preview)) });
  assert.deepEqual(exercise('--listing', true), { ...manual,
    results: manual.results.with(0, reply('list_files takes no arguments.', true)) });
  const output = [0, 2, 3, 5].map(i => assisted.results[i].content[0].text).join('\n') + '\n';
  assert.equal(run(['--preview-listing']), output);
  assert.equal(run(['--listing', '--example']), '');
});
