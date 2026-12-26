import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { test } from 'node:test';
import { formatProof, repairProof } from '../profiles/repair-proof.mjs';

const passing = { total: 2, passed: 2, failed: 0, skipped: 0, todo: 0, cancelled: 0 };
const failing = { ...passing, passed: 1, failed: 1 };
const host = counts => ({ origin: 'host', counts });
const manual = counts => ({ origin: 'manual', counts });
const initial = 'a'.repeat(64), final = 'b'.repeat(64);
const options = { approved: true, before: true, revision: () => initial, check: () => passing };
const write = () => 'Saved.';

test('two boundary checks preserve save values and emit attributed counts only once at completion', async () => {
  let rev = initial;
  const log = [];
  const proof = repairProof({ ...options, revision: async () => rev, check(...args) {
    assert.deepEqual(args, []);
    log.push(rev);
    return rev === initial ? failing : passing;
  } });
  const response = { saved: true, detail: 'private write log' };
  assert.equal(proof.snapshot(), null);
  assert.equal(await proof.save(() => { rev = 'c'.repeat(64); return response; }), response);
  assert.equal(await proof.save(async () => { rev = final; return write(); }), 'Saved.');
  assert.deepEqual(log, [initial]);
  const result = await proof.finish(true);
  assert.deepEqual(result, { before: host(failing), after: host(passing),
    text: 'Host · Project tests (before save) FAIL. 2 total, 1 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.\n' +
      'Host · Project tests (after save) PASS. 2 total, 2 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.' });
  assert.equal(proof.snapshot(), null);
  assert.equal(await proof.finish(true), null);
  assert.deepEqual(log, [initial, final]);
});

test('manual successes and failures suppress duplicate runs and keep tool replies untouched', async () => {
  for (const counts of [passing, failing]) {
    let calls = 0;
    const proof = repairProof({ ...options, check() { calls++; return passing; } });
    const value = { counts: { ...counts }, detail: 'sensitive diagnostic' };
    assert.equal(await proof.manual(() => value), value);
    await proof.save(write);
    assert.equal(await proof.manual(async () => value), value);
    value.counts.total = 999;
    const result = await proof.finish(true);
    assert.deepEqual(result.before, manual(counts));
    assert.deepEqual(result.after, manual(counts));
    assert.equal(calls, 0);
    assert.doesNotMatch(result.text, /sensitive|999|Host/);
    assert.match(result.text, /^Manual · /);
  }
});

test('any later authorized save invalidates an earlier manual check, even with equal bytes', async () => {
  let calls = 0;
  const proof = repairProof({ ...options, check() { calls++; return failing; } });
  await proof.manual(() => ({ counts: failing }));
  await proof.save(write);
  await proof.manual(() => ({ counts: passing }));
  await proof.save(write);
  const result = await proof.finish(true);
  assert.deepEqual(result.before, manual(failing));
  assert.deepEqual(result.after, host(failing));
  assert.equal(calls, 1);
});

test('a repeated manual result on the same revision must agree with its predecessor', async () => {
  for (const changed of [true, false]) {
    const turn = repairProof(options);
    await turn.save(write);
    await turn.manual(() => ({ counts: failing }));
    await turn.manual(() => ({ counts: changed ? passing : failing }));
    const proof = await turn.finish(true);
    if (changed) assert.equal(proof, null);
    else assert.deepEqual(proof.after, manual(failing));
  }
});

test('manual-only mode reports only the actual evidence and never schedules a suite', async () => {
  for (const early of [true, false]) for (const late of [true, false]) {
    let calls = 0;
    const proof = repairProof({ ...options, automatic: false, check() { calls++; return passing; } });
    if (early) await proof.manual(() => ({ counts: failing }));
    await proof.save(write);
    if (late) await proof.manual(() => ({ counts: passing }));
    const result = await proof.finish(true);
    assert.equal(calls, 0);
    if (!early && !late) assert.equal(result, null);
    else {
      assert.deepEqual(result.before, early ? manual(failing) : null);
      assert.deepEqual(result.after, late ? manual(passing) : null);
      assert.equal(result.text, formatProof(result.before, result.after));
    }
  }
  const proof = repairProof({ ...options, before: false });
  await proof.save(write);
  assert.deepEqual(await proof.finish(true), { before: null, after: host(passing), text: formatProof(null, host(passing)) });
});

test('missing approval, invalid flags and bad revision values do not authorize automatic tests', async () => {
  for (const override of [{ approved: false }, { approved: 'true' }, { approved: undefined }, { automatic: 1 },
    { before: 1 }, { revision: null }, { revision: () => '' }, { revision: () => 'F'.repeat(64) },
    { revision: () => 'not a revision' }, { revision: () => initial + '\n' }, { signal: {} }, { state: null },
    { revision: () => { throw Error('private path'); } }]) {
    let calls = 0;
    const proof = repairProof({ ...options, check() { calls++; return passing; }, ...override });
    if (!Object.hasOwn(override, 'state')) {
      assert.equal(await proof.save(write), 'Saved.');
      const value = { counts: passing };
      assert.equal(await proof.manual(() => value), value);
    }
    assert.equal(await proof.finish(true), null);
    assert.equal(calls, 0);
  }
});

test('malformed counts and private errors cannot become receipts or lead to repeated checks', async () => {
  let getter = false;
  for (const bad of [null, {}, { ...passing, failed: -1 }, { ...passing, total: 1 },
    { ...passing, path: '/private/' }, { ...passing, get passed() { getter = true; return 2; } },
    Object.create(passing), Object.defineProperty({ ...passing }, 'hidden', { value: true })]) {
    assert.equal(formatProof(host(bad), manual(passing)), null);
    let calls = 0;
    const proof = repairProof({ ...options, check() { calls++; return bad; } });
    assert.equal(await proof.save(write), 'Saved.');
    assert.equal(await proof.finish(true), null);
    assert.equal(calls, 1);
    const other = repairProof(options);
    await other.save(write);
    await other.manual(() => ({ counts: bad }));
    assert.equal(await other.finish(true), null);
  }
  assert.equal(getter, false);
  const proof = repairProof({ ...options, check: async () => { throw Error('private log'); } });
  assert.equal(await proof.save(write), 'Saved.');
  assert.equal(await proof.finish(true), null);
  assert.equal(formatProof(null, null), null);
  assert.equal(formatProof({ origin: 'untrusted', counts: passing }, null), null);
  assert.match(formatProof(null, manual({ ...passing, passed: 1, skipped: 1 })), /INCOMPLETE/);
});

test('host errors propagate unchanged while invalidating any previous evidence', async () => {
  for (const operation of ['save', 'manual']) {
    const proof = repairProof(options);
    const error = Error('user-facing failure');
    await proof.save(write);
    await proof.manual(() => ({ counts: passing }));
    await assert.rejects(proof[operation](async () => { throw error; }), e => e === error);
    assert.equal(proof.snapshot(), null);
    assert.equal(await proof.finish(true), null);
  }
});

test('a changed target or suite around a manual or automatic run or at final delivery suppresses evidence', async () => {
  for (const stage of ['before', 'manual', 'between', 'after', 'finish']) {
    let rev = initial;
    let calls = 0;
    const proof = repairProof({ ...options, revision: () => rev, check() {
      if (++calls === 1 && stage === 'before' || calls === 2 && stage === 'after') rev = final;
      return passing;
    } });
    if (stage === 'between') {
      await proof.manual(() => ({ counts: passing }));
      rev = final;
    }
    await proof.save(write);
    if (stage === 'manual') await proof.manual(() => { rev = final; return { counts: passing }; });
    if (stage === 'finish') rev = final;
    assert.equal(await proof.finish(true), null);
  }
});

test('a private handoff can finish once using validated counts and an exact revision match', async () => {
  for (const auto of [true, false]) {
    let calls = 0;
    const opts = { ...options, automatic: auto, check() { calls++; return passing; } };
    const turn = repairProof(opts);
    await turn.manual(() => ({ counts: failing, private: 'log' }));
    await turn.save(write);
    if (!auto) await turn.manual(() => ({ counts: passing }));
    const state = JSON.parse(JSON.stringify(turn.snapshot()));
    assert.doesNotMatch(JSON.stringify(state), /log|private/);
    turn.close();
    const resumed = repairProof({ ...opts, state });
    state.first.counts.total = 99;
    const result = await resumed.finish(true);
    assert.deepEqual(result.before, manual(failing));
    assert.deepEqual(result.after, auto ? host(passing) : manual(passing));
    assert.equal(await resumed.finish(true), null);
    assert.equal(calls, Number(auto));
  }
});

test('transferred state cannot opt into checks or permit more edits', async () => {
  const original = repairProof(options);
  await original.save(write);
  const snapshot = original.snapshot();
  for (const state of [null, [], { ...snapshot, version: 0 }, { ...snapshot, first: null },
    { ...snapshot, automatic: false }, { ...snapshot, last: host(passing) }, { ...snapshot, revision: final },
    { ...snapshot, get first() { throw Error('private path'); } }, { ...snapshot, extra: 1 },
    new Proxy(snapshot, { ownKeys() { throw Error('untrusted'); } })]) {
    let calls = 0;
    const proof = repairProof({ ...options, state, check() { calls++; return passing; } });
    assert.equal(await proof.finish(true), null);
    assert.equal(calls, 0);
  }
  const proof = repairProof({ ...options, state: snapshot, approved: false });
  assert.equal(await proof.finish(true), null);
  await assert.rejects(repairProof({ ...options, state: snapshot }).save(write), /transferred/);
  await assert.rejects(repairProof({ ...options, state: snapshot }).manual(() => ({})), /transferred/);
});

test('cancellation suppresses pending verification and releases the signal listener', async () => {
  for (const cancel of [(turn, c) => c.abort(), turn => turn.close()]) {
    const controller = new AbortController();
    const entered = Promise.withResolvers(), pending = Promise.withResolvers();
    const proof = repairProof({ ...options, before: false, signal: controller.signal,
      check() { entered.resolve(); return pending.promise; } });
    await proof.save(write);
    const result = proof.finish(true);
    await entered.promise;
    assert.throws(() => proof.snapshot(), /pending/);
    cancel(proof, controller);
    pending.resolve(passing);
    assert.equal(await result, null);
    assert.deepEqual(getEventListeners(controller.signal, 'abort'), []);
    assert.equal(await proof.finish(true), null);
  }
});

test('overlap, abort, no edits and incomplete delivery never receive proof', async () => {
  for (const finish of [undefined, null, false, 'true']) {
    const proof = repairProof(options);
    await proof.save(write);
    assert.equal(await proof.finish(finish), null);
    assert.equal(await proof.finish(true), null);
  }
  const turn = repairProof(options);
  await turn.manual(() => ({ counts: passing }));
  assert.equal(await turn.finish(true), null);
  const busy = repairProof(options);
  const save = busy.save(write);
  await assert.rejects(busy.manual(() => ({ counts: passing })), /serialized/);
  assert.equal(await save, 'Saved.');
  assert.equal(await busy.finish(true), null);
  const stopped = repairProof({ ...options, signal: AbortSignal.abort() });
  await stopped.save(write);
  assert.equal(await stopped.finish(true), null);
});
