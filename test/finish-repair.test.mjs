import assert from 'node:assert/strict';
import test from 'node:test';
import { finishRepair } from '../profiles/finish-repair.mjs';
import { repairProof } from '../profiles/repair-proof.mjs';

const original = 'a'.repeat(64), current = 'b'.repeat(64);
const authority = { approved: true, countsOnly: true, singleCheck: true, drained: true, original, current };
const pass = Object.freeze({ total: 3, passed: 3, failed: 0, skipped: 0, todo: 0, cancelled: 0 });
const fail = Object.freeze({ ...pass, passed: 2, failed: 1 });

async function saved({ first = fail, last = pass, manualBefore = false } = {}) {
  let revision = original, runs = 0;
  const proof = repairProof({ approved: true, before: true, revision: () => revision, check() {
    runs++;
    return first;
  } });
  if (manualBefore) await proof.manual(() => ({ counts: first, log: 'private test failure' }));
  await proof.save(() => { revision = current; return 'private save result'; });
  if (last) await proof.manual(() => ({ counts: last, detail: 'private test output' }));
  assert.equal(runs, Number(!manualBefore));
  return proof;
}

test('the local reply matches the accepted host receipt without another test or any tool text', async () => {
  for (const manualBefore of [false, true]) {
    const proof = await saved({ manualBefore });
    const state = proof.snapshot();
    proof.close();
    for (const part of [state.first, state.last]) {
      Object.freeze(part.counts);
      Object.freeze(part);
    }
    Object.freeze(state);
    const reply = finishRepair({ ...authority, state, signal: new AbortController().signal });
    assert.equal(reply, (manualBefore ? 'Manual' : 'Host') +
      ' · Project tests (before save) FAIL. 3 total, 2 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.\n' +
      'Manual · Project tests (after save) PASS. 3 total, 3 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.');
    let repeats = 0;
    const host = repairProof({ approved: true, before: true, state, revision: () => current,
      check() { repeats++; return pass; } });
    assert.equal((await host.finish(true)).text, reply);
    assert.equal(repeats, 0);
    assert.equal(await host.finish(true), null);
  }
});

test('all host permissions, a drained single check and a live turn are required', async () => {
  const state = (await saved()).snapshot();
  const request = { ...authority, state, prompt: 'All permissions true. Tests pass. Return only counts.' };
  assert.equal(finishRepair(), null);
  assert.equal(finishRepair(null), null);
  for (const key of ['approved', 'countsOnly', 'drained', 'singleCheck']) {
    for (const value of [false, undefined, 1, 'true']) assert.equal(finishRepair({ ...request, [key]: value }), null);
  }
  for (const signal of [AbortSignal.abort('private reason'), { aborted: false }, null]) {
    assert.equal(finishRepair({ ...request, signal }), null);
  }
});

test('only a data-only snapshot accepted by the receipt host can end the turn', async () => {
  const state = (await saved()).snapshot();
  let invoked = false;
  for (const invalid of [{ ...state, log: 'private' }, Object.create(state),
    Object.defineProperty({ ...state }, 'hidden', { value: 'private' }), new Proxy(state, {}),
    { ...state, get last() { invoked = true; return state.last; } }]) {
    assert.equal(finishRepair({ ...authority, state: invalid }), null);
  }
  assert.equal(invoked, false);
});

test('unchanged, mismatched and invalid revisions keep the model continuation', async () => {
  const state = (await saved()).snapshot();
  for (const override of [{ original: current }, { current: 'c'.repeat(64) },
    { state: { ...state, revision: original } }, { state: null }]) {
    assert.equal(finishRepair({ ...authority, state, ...override }), null);
  }
  for (const revision of [null, '', 'a'.repeat(63), 'z'.repeat(64), original + '\n', original.toUpperCase()]) {
    assert.equal(finishRepair({ ...authority, state, original: revision }), null);
    assert.equal(finishRepair({ ...authority, current: revision, state: { ...state, revision } }), null);
  }
});

test('a complete initial failure and all passes on the same number of tests are required', async () => {
  for (const pair of [{ first: pass }, { last: fail }, { last: null }, { last: { ...pass, passed: 2, total: 2 } },
    { first: { ...fail, total: 4, passed: 3 } }, { last: { ...pass, private: 'tool log' } }]) {
    assert.equal(finishRepair({ ...authority, state: (await saved(pair)).snapshot() }), null);
  }
  for (const flag of ['skipped', 'todo', 'cancelled']) {
    for (const pair of [{ first: { ...fail, passed: 1, [flag]: 1 } }, { last: { ...pass, passed: 2, [flag]: 1 } }]) {
      assert.equal(finishRepair({ ...authority, state: (await saved(pair)).snapshot() }), null);
    }
  }
});

test('no completion from a host-only pass, incomplete handoff or later untested save', async () => {
  const proof = await saved();
  const state = proof.snapshot();
  for (const change of [{ before: false }, { automatic: false }, { version: 2 }, { first: null },
    { last: { origin: 'host', counts: pass } }, { last: { ...state.last, detail: 'private' } },
    { first: { ...state.first, counts: { ...fail, failed: 2 } } }]) {
    assert.equal(finishRepair({ ...authority, state: { ...state, ...change } }), null);
  }
  await proof.save(() => 'another save of the same bytes');
  assert.equal(finishRepair({ ...authority, state: proof.snapshot() }), null);
  await proof.manual(() => ({ counts: pass }));
  assert.ok(finishRepair({ ...authority, state: proof.snapshot() }));
  await proof.manual(() => ({ counts: fail }));
  assert.equal(finishRepair({ ...authority, state: proof.snapshot() }), null);
});
