import test from 'node:test';
import assert from 'node:assert/strict';
import { passingSave } from '../profiles/passing-save.mjs';

const id = 'b'.repeat(64);
const complete = { total: 9, passed: 9, failed: 0, skipped: 0, cancelled: 0, todo: 0 };
const config = { approved: true, total: 9, revision: () => id, check: () => complete };

test('report only an independently authorized, unchanged passing suite', async () => {
  let calls = 0;
  const helper = passingSave({ ...config, check(...args) {
    assert.equal(args.length, 0);
    calls++;
    return calls === 1 ? { ...complete, passed: 7, failed: 2 } : complete;
  }});
  assert.equal(await helper.afterSave(id), null);
  assert.equal(await helper.afterSave(id), 'Project tests on this save passed (9/9).');
  helper.close();
  assert.equal(await helper.afterSave(id), null);
  assert.equal(calls, 2);
});

test('no automatic check on mismatched revisions or invalid approval', async () => {
  let calls = 0;
  for (const options of [{ approved: 1 }, { approved: false }, { revision: () => 'a'.repeat(64) },
    { revision: null }, { total: 0 }, { total: 1000001 }, { total: 1.5 }]) {
    const { afterSave } = passingSave({ ...config, ...options, check() { calls++; return complete; } });
    assert.equal(await afterSave(id), null);
  }
  assert.equal(calls, 0);
});

test('withhold stale, malformed, partial or cancelled results and private errors', async () => {
  for (const check of [
    () => ({ ...complete, total: 8, passed: 8 }),
    () => ({ ...complete, total: 8 }),
    () => ({ ...complete, message: 'private' }),
    () => ({ ...complete, passed: 8, skipped: 1 }),
    () => ({ ...complete, passed: 8, todo: 1 }),
    () => ({ ...complete, passed: 8, cancelled: 1 }),
    () => ({ ...complete, get total() { throw Error('secret'); } }),
    async () => { throw Error('secret'); },
  ]) assert.equal(await passingSave({ ...config, check }).afterSave(id), null);
  let state = id;
  const changed = passingSave({ ...config, revision: () => state, check() {
    state = 'c'.repeat(64);
    return complete;
  }});
  assert.equal(await changed.afterSave(id), null);
  state = id;
  assert.equal(await changed.afterSave(id), null);
});

test('overlap or cancellation invalidates pending results', async () => {
  for (const cancel of [true, false]) {
    const { promise, resolve } = Promise.withResolvers();
    const helper = passingSave({ ...config, check: () => promise });
    const first = helper.afterSave(id);
    await Promise.resolve();
    if (cancel) helper.close();
    else assert.equal(await helper.afterSave(id), null);
    resolve(complete);
    assert.equal(await first, null);
  }
});
