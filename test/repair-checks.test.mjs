import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repairChecks } from '../profiles/repair-checks.mjs';

const target = 'src/menu-item.js';
const pass = Object.freeze({ total: 3, passed: 3, failed: 0, skipped: 0, cancelled: 0, todo: 0 });
const fail = Object.freeze({ ...pass, passed: 2, failed: 1 });
const initial = 'Project tests (current files) FAIL. 3 total, 2 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const final = 'Project tests (after save) PASS. 3 total, 3 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.';
const turn = check => repairChecks({ approved: true, target, check });

test('checks require explicit approval, a callback and one project-relative target', async () => {
  let calls = 0;
  const check = () => { calls++; return pass; };
  const invalid = [
    ...[false, 1, 'true', {}, null, undefined].map(approved => ({ approved, target, check })),
    ...[null, undefined, 'run', { check }].map(check => ({ approved: true, target, check })),
    ...[undefined, null, 42, [target], '', '/file', '//host/file', 'C:/file', 'dir\\file', 'a//b',
      'a/./b', 'a/../b', 'dir/', 'src/**', 'a.', 'CON', 'src/lpt1.js', 'a\n', 'a\0', 'x'.repeat(241)]
      .map(target => ({ approved: true, target, check })),
  ];
  for (const options of invalid) {
    const host = repairChecks(options);
    assert.equal(await host.afterRead(options.target), null);
    assert.equal(await host.afterSave(options.target), null);
  }
  assert.equal(calls, 0);
});

test('one exact read and each save get counts without forwarding input or changing it', async () => {
  const input = { path: target, content: 'private text', command: 'ignored' };
  const original = structuredClone(input);
  const calls = [];
  const options = { approved: true, target, check(...args) {
    calls.push(args);
    return calls.length === 1 ? fail : pass;
  } };
  const host = repairChecks(options);
  options.target = 'src/other.js';
  options.check = () => null;
  for (const path of [input, options.target, target.toUpperCase(), './' + target, undefined]) {
    assert.equal(await host.afterRead(path), null);
    assert.equal(await host.afterSave(path), null);
  }
  assert.equal(await host.afterRead(input.path, input), initial);
  assert.equal(await host.afterRead(target), null);
  assert.equal(await host.afterSave(input.path, input), final);
  assert.equal(await host.afterRead(target), null);
  assert.equal(await host.afterSave(target), final);
  assert.deepEqual(calls, [[], [], []]);
  assert.deepEqual(input, original);
});

test('a manual test or a save before the first read suppresses only the initial run', async () => {
  for (const manual of [true, false]) {
    let calls = 0;
    const host = turn(() => { calls++; return pass; });
    if (manual) {
      host.tested();
      assert.equal(await host.afterRead(target), null);
    }
    assert.equal(await host.afterSave(target), final);
    assert.equal(await host.afterRead(target), null);
    host.tested();
    assert.equal(await host.afterSave(target), final);
    assert.equal(calls, 2);
  }
});

test('failed, cancelled or incomplete tests can never report success and allow another repair', async () => {
  for (const [field, status] of [['failed', 'FAIL'], ['cancelled', 'FAIL'], ['skipped', 'INCOMPLETE'], ['todo', 'INCOMPLETE']]) {
    const reports = [{ ...pass, passed: 2, [field]: 1 }, pass];
    const host = turn(() => reports.shift());
    const result = await host.afterSave(target);
    assert.ok(result.startsWith('Project tests (after save) ' + status + '. '));
    assert.ok(result.includes('1 ' + field));
    assert.equal(await host.afterSave(target), final);
  }
});

test('malformed counts and runner errors disable further checks without revealing diagnostics', async () => {
  let reads = 0;
  const malformed = [
    undefined, null, 'private log', [pass], { ...pass, log: 'private log' },
    { ...pass, total: 0, passed: 0 }, { ...pass, total: 4 }, { ...pass, failed: -1, passed: 4 },
    { ...pass, passed: '3' }, { ...pass, failed: 0.5, passed: 2.5 }, { ...pass, passed: NaN },
    { ...pass, get total() { reads++; return 3; } }, new Proxy(pass, {}),
  ];
  for (const run of [...malformed.map(report => () => report),
    () => { throw new Error('private details'); }, async () => { throw new Error('private log'); }]) {
    for (const event of ['afterRead', 'afterSave']) {
      let calls = 0;
      const host = turn(() => ++calls === 1 ? run() : pass);
      assert.equal(await host[event](target), null);
      assert.equal(await host.afterRead(target), null);
      assert.equal(await host.afterSave(target), null);
      assert.equal(calls, 1);
    }
  }
  assert.equal(reads, 0);
});

test('closing a turn stops new checks without affecting another turn', async () => {
  let calls = 0;
  const run = () => { calls++; return fail; };
  const first = turn(run);
  const second = turn(run);
  first.close();
  first.close();
  assert.equal(await first.afterRead(target), null);
  assert.equal(await first.afterSave(target), null);
  assert.equal(await second.afterRead(target), initial);
  assert.equal(calls, 1);
});

test('cancellation, a manual check or overlap discards pending feedback and ends the turn', async () => {
  for (const start of ['afterRead', 'afterSave']) {
    for (const interrupt of ['close', 'tested', 'afterRead', 'afterSave']) {
      const pending = Promise.withResolvers();
      let calls = 0;
      const host = turn(() => ++calls === 1 ? pending.promise : pass);
      const first = host[start](target);
      assert.equal(calls, 1);
      if (interrupt.startsWith('after')) assert.equal(await host[interrupt](target), null);
      else host[interrupt]();
      pending.resolve(pass);
      assert.equal(await first, null);
      assert.equal(await host.afterSave(target), null);
      assert.equal(calls, 1);
    }
  }
});
