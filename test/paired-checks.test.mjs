import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { pairedChecks } from '../profiles/paired-checks.mjs';

const target = 'reminders.json';
const original = '{"minutes":10,"repeats":3}';
const wrong = '{"minutes":15,"repeats":2}';
const fixed = '{"minutes":15,"repeats":3}';
const counts = { total: 2, passed: 1, failed: 1, skipped: 0, cancelled: 0, todo: 0 };
const allPass = { ...counts, passed: 2, failed: 0 };
const suffix = ' FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const initial = original + '\nProject tests (current files)' + suffix;
const failed = 'Saved.\nProject tests (after save)' + suffix;
const passed = 'Saved.\nProject tests (after save) PASS. 2 total, 2 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.';
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const read = ['read_file', target, reply(original)];
const save = ['write_file', target, reply('Saved.')];
const make = (check, options) => pairedChecks({ approved: true, target, check, ...options });

async function unchanged(turn, [name, path, result]) {
  const response = await turn.afterTool(name, path, result);
  assert.equal(response.result, result);
  assert.equal(response.attached, false);
}

test('a full read and the first successful save each get one fresh check, even when the save fails tests', async () => {
  let calls = 0;
  const turn = make((...args) => { assert.deepEqual(args, []); calls++; return counts; });
  await unchanged(turn, ['read_file', 'other.json', reply(original)]);
  await unchanged(turn, ['read_file', target, reply('Denied', true)]);
  await unchanged(turn, ['read_file', target, { ...reply(original), partial: true }]);
  assert.equal(calls, 0);
  assert.deepEqual(await turn.afterTool(...read), { result: reply(initial), attached: true });
  await unchanged(turn, read);
  await unchanged(turn, ['write_file', target, reply('Rejected', true)]);
  turn.tested(allPass);
  assert.equal(calls, 1);
  assert.deepEqual(await turn.afterTool(...save), { result: reply(failed), attached: true });
  turn.tested(counts);
  await unchanged(turn, save);
  await unchanged(turn, read);
  assert.equal(calls, 2);
});

test('manual checks replace the initial run and a save before reading never triggers a later initial check', async () => {
  for (const start of [null, t => t.tested(counts), t => unchanged(t, ['check', '', reply('Failed', true)])]) {
    let calls = 0;
    const turn = make(() => { calls++; return allPass; });
    if (start) {
      await start(turn);
      await unchanged(turn, read);
    }
    assert.deepEqual(await turn.afterTool(...save), { result: reply(passed), attached: true });
    await unchanged(turn, read);
    await unchanged(turn, save);
    assert.equal(calls, 1);
  }
});

test('uncertain operations and absent authorization never start tests or inspect private result getters', async () => {
  let calls = 0;
  const check = () => { calls++; return counts; };
  for (const options of [{ approved: 'yes' }, { approved: false }, { target: '../escape' },
    { signal: {} }, { signal: AbortSignal.abort() }, { check: null }]) {
    const turn = make(check, options);
    await unchanged(turn, read.with(1, options.target ?? target));
    await unchanged(turn, save.with(1, options.target ?? target));
  }
  for (const action of [['write_file', 'other.json', reply('Saved.')], ['edit_file', target, reply('Edited')],
    ['write_file', target, { isError: false, get content() { assert.fail('getter'); } }],
    ['write_file', target, { ...reply('Saved.'), structuredContent: {} }]]) {
    const turn = make(check);
    await unchanged(turn, action);
    await unchanged(turn, read);
    await unchanged(turn, save);
  }
  assert.equal(calls, 0);
});

test('a broken runner or invalid summary leaves the operation intact and ends automatic checks', async () => {
  for (const first of [read, save]) {
    for (const run of [() => { throw new Error('private log'); }, () => ({ ...counts, log: 'private' })]) {
      let calls = 0;
      const turn = make(() => { calls++; return run(); });
      await unchanged(turn, first);
      await unchanged(turn, save);
      assert.equal(calls, 1);
    }
  }
});

test('overlap, cancellation and close suppress pending feedback and release the abort listener', async () => {
  for (const stop of [t => unchanged(t, save), t => t.tested(counts), t => t.close(), (_, c) => c.abort()]) {
    for (const first of [read, save]) {
      const controller = new AbortController();
      let finish;
      const turn = make(() => new Promise(resolve => { finish = resolve; }), { signal: controller.signal });
      const pending = unchanged(turn, first);
      await stop(turn, controller);
      finish(counts);
      await pending;
      await unchanged(turn, save);
      assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
    }
  }
});

test('cancellation while the completed counts are being attached still preserves the original save', async () => {
  const controller = new AbortController();
  const turn = make(() => counts, { signal: controller.signal });
  const pending = unchanged(turn, save);
  await Promise.resolve();
  await Promise.resolve();
  controller.abort();
  await pending;
  const next = new AbortController();
  const fresh = make(() => allPass, { signal: next.signal });
  assert.equal((await fresh.afterTool(...save)).attached, true);
  assert.equal(getEventListeners(next.signal, 'abort').length, 0);
});

const script = fileURLToPath(new URL('../examples/repair-host.mjs', import.meta.url));
const options = { windowsHide: true, encoding: 'utf8', timeout: 20000 };
const get = { name: 'read_file', arguments: { path: target } };
const put = content => ({ name: 'write_file', arguments: { path: target, content } });
const check = { name: 'check', arguments: {} };
function session(flag, actions) {
  const requests = [{ method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    ...actions.map(params => ({ method: 'tools/call', params }))];
  const input = requests.map((request, id) => JSON.stringify({ jsonrpc: '2.0', id, ...request })).join('\n') + '\n';
  const output = execFileSync(process.execPath, [script, flag], { ...options, input });
  const lines = output.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(lines.map(r => r.id), requests.map((_, id) => id));
  assert.ok(lines.every(r => r.jsonrpc === '2.0' && !r.error));
  return lines.slice(1).map(r => r.result);
}

test('--pair keeps every manual result and later save unchanged across stdio sessions', () => {
  const actions = [get, get, put('invalid'), put(wrong), check, put(fixed), check, get];
  const manual = session('--manual', actions);
  assert.ok(manual[2].isError);
  assert.deepEqual(manual.slice(3), [reply('Saved.'), reply('1 passed, 1 failed.', true),
    reply('Saved.'), reply('2 passed, 0 failed.'), reply(fixed)]);
  assert.deepEqual(session('--pair', actions), manual.with(0, reply(initial)).with(3, reply(failed)));
  assert.deepEqual(session('--pair', [check, get, put(fixed), get]),
    [reply('1 passed, 1 failed.', true), reply(original), reply(passed), reply(fixed)]);
});

test('the two-check preview matches the guide and accepts only one mode at a time', () => {
  const output = execFileSync(process.execPath, [script, '--preview-pair'], options).replaceAll('\r\n', '\n');
  const guide = readFileSync(new URL('../examples/repair-host.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(guide.includes(output));
  assert.ok(output.startsWith(initial + '\n') && output.includes(failed + '\n'));
  assert.ok(output.endsWith('Saved.\nManual check\n2 passed, 0 failed.\n'));
  const mixed = spawnSync(process.execPath, [script, '--pair', '--manual'], { ...options, input: '' });
  assert.equal(mixed.status, 2);
  assert.equal(mixed.stdout, '');
  assert.match(mixed.stderr, /--preview-pair.*--pair/);
});
