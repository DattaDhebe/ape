import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testLine, verifiedSave } from '../profiles/verified-save.mjs';

const pass = { total: 5, passed: 5, failed: 0, skipped: 0, cancelled: 0, todo: 0 };
const fail = { ...pass, passed: 4, failed: 1 };

test('only independently approved checks run, without any model arguments', async () => {
  const calls = [];
  let current = fail;
  const host = approved => verifiedSave({ approved, check(...args) {
    assert.deepEqual(args, []);
    calls.push('check');
    return current;
  } });
  const value = { saved: true };
  for (const approved of [undefined, null, 'true', 1, false]) {
    const out = await host(approved).save(() => value);
    assert.equal(out.value, value);
    assert.equal(out.before, null);
    assert.equal(out.after, null);
  }
  assert.deepEqual(calls, []);
  const active = host(true);
  assert.deepEqual(await active.save(() => { calls.push('write'); current = pass; return value; }),
    { value, before: testLine(fail, 'before'), after: testLine(pass, 'after') });
  assert.deepEqual(await active.save(() => { calls.push('write'); current = fail; }),
    { value: undefined, before: null, after: testLine(fail, 'after') });
  assert.deepEqual(calls, ['check', 'write', 'check', 'write', 'check']);
});

test('a manual run replaces only the unnecessary initial check', async () => {
  const calls = [];
  const host = verifiedSave({ approved: true, check: () => { calls.push('check'); return pass; } });
  host.checked();
  assert.deepEqual(await host.save(() => calls.push('save')), { value: 1, before: null, after: testLine(pass, 'after') });
  assert.deepEqual(calls, ['save', 'check']);
});

test('invalid or private diagnostics leave the underlying operation alone', async () => {
  const hidden = { ...pass, get total() { throw new Error('Private project path'); } };
  for (const check of [() => null, () => hidden, () => ({ ...pass, path: 'example' }),
    () => ({ ...pass, total: 3 }), async () => { throw new Error('Private error'); }]) {
    const host = verifiedSave({ approved: true, check });
    assert.deepEqual(await host.save(() => 123), { value: 123, before: null, after: null });
  }
  assert.equal(testLine(pass, 'unknown'), null);
  assert.match(testLine({ ...pass, passed: 4, todo: 1 }, 'after'), /INCOMPLETE/);
  assert.match(testLine({ ...pass, passed: 4, cancelled: 1 }, 'after'), /FAIL/);
});

test('failed or overlapping writes do not get a passing receipt', async () => {
  let count = 0;
  const host = verifiedSave({ approved: true, check() { count++; return pass; } });
  await assert.rejects(host.save(async () => { throw new Error('Rejected'); }), /Rejected/);
  assert.equal(count, 1);
  const pending = host.save(async () => 1);
  assert.throws(() => host.checked(), /serialized/);
  await assert.rejects(host.save(() => 2), /single authorized/);
  assert.equal((await pending).value, 1);
  assert.equal(count, 3);
});
