import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { caseNote, checkChanges } from '../profiles/check-changes.mjs';

const target = 'src/rating.js';
const examples = [
  { input: { votes: [3, 5] }, expected: 4 },
  { input: { votes: [] }, expected: null },
  { input: { votes: [0] }, expected: 0 },
];
const publicCases = JSON.stringify(examples);
const note = (i, status) => '\nPublic case ' + i + ' ' + status + ' (data only) ' + JSON.stringify(examples[i - 1]);
const newFailure = 'passed before and now fails';
const sameFailure = 'failed before and after';
const run = (publicPasses, extraPassed = 0, extraFailed = 0) => {
  const passed = [...publicPasses].filter(bit => bit === '1').length + extraPassed;
  const failed = [...publicPasses].filter(bit => bit === '0').length + extraFailed;
  return { counts: { total: passed + failed, passed, failed, skipped: 0, cancelled: 0, todo: 0 }, publicPasses };
};
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const read = ['read_file', target, reply('function solve() {}')];
const write = ['write_file', target, reply('Saved.')];
const start = 'function solve() {}\nProject tests (current files) FAIL. 3 total, 2 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const saved = 'Saved.\nProject tests (after save) FAIL. 3 total, 2 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const make = (check, options) => checkChanges({
  approved: true, target, shareExamples: true, publicCases, check, ...options,
});

async function unchanged(turn, action) {
  const response = await turn.afterTool(...action);
  assert.equal(response.attached, false);
  assert.equal(response.result, action[2]);
}

async function attached(turn, action, text) {
  assert.deepEqual(await turn.afterTool(...action), { result: reply(text), attached: true });
}

test('equal failure counts can hide a new regression on a different case', async () => {
  let calls = 0;
  const turn = make((...args) => {
    assert.deepEqual(args, []);
    return ++calls === 1 ? run('011') : run('101');
  });
  await unchanged(turn, read.with(1, 'src/other.js'));
  await unchanged(turn, read.with(2, { ...reply('excerpt'), partial: true }));
  await unchanged(turn, read.with(2, reply('Denied', true)));
  assert.equal(calls, 0);
  await attached(turn, read, start);
  await unchanged(turn, read);
  await unchanged(turn, write.with(2, reply('Rejected', true)));
  assert.equal(calls, 1);
  await attached(turn, write, saved + note(2, newFailure));
  assert.deepEqual(write[2], reply('Saved.'));
  await unchanged(turn, read);
  await unchanged(turn, write);
  assert.equal(calls, 2);
});

test('show just the first new failure, otherwise the first persistent failure, in registration order', () => {
  assert.equal(caseNote(publicCases, run('011'), run('000')), note(2, newFailure));
  assert.equal(caseNote(publicCases, run('000'), run('100')), note(2, sameFailure));
  assert.equal(caseNote(publicCases, run('100', 0, 2), run('101', 1, 1)), note(2, sameFailure));
  assert.equal(caseNote(publicCases, run('011', 2), run('110', 2)), note(3, newFailure));
  assert.equal(caseNote(publicCases, run('000'), run('111')), '');
  assert.equal(caseNote(publicCases, run('110', 1), run('111', 0, 1)), '');
});

test('a clean save still includes current counts and spends the last available automatic check', async () => {
  let calls = 0;
  const controller = new AbortController();
  const turn = make(() => ++calls === 1 ? run('011') : run('111'), { signal: controller.signal });
  await attached(turn, read, start);
  await attached(turn, write, 'Saved.\nProject tests (after save) PASS. 3 total, 3 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.');
  turn.tested(run('101'));
  await unchanged(turn, write);
  assert.equal(calls, 2);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
});

test('a manual run replaces the initial check and only the latest observed state counts', async () => {
  for (const manual of [true, false]) {
    let calls = 0;
    const turn = make(() => { calls++; return run(!manual && calls === 1 ? '011' : '101'); });
    if (manual) turn.tested(run('011'));
    else await attached(turn, read, start);
    turn.tested(run('101'));
    await unchanged(turn, read);
    await attached(turn, write, saved + note(2, sameFailure));
    assert.equal(calls, manual ? 1 : 2);
  }
});

test('missing, stale or incomplete starting observations never justify a claim of change', async () => {
  for (const before of [undefined, null, run('111', 1), run('01'), { ...run('101'), publicPasses: '111' }]) {
    assert.equal(caseNote(publicCases, before, run('101')), note(2, 'failed'));
  }
  for (const manual of [true, false]) {
    let calls = 0;
    const turn = make(() => { calls++; return run('101'); });
    if (manual) {
      turn.tested(run('011'));
      await unchanged(turn, ['check', '', reply('Manual output', true)]);
      await unchanged(turn, read);
    }
    await attached(turn, write, saved + note(2, 'failed'));
    await unchanged(turn, read);
    await unchanged(turn, write);
    assert.equal(calls, 1);
  }
});

test('running checks and showing example data require separate explicit authorizations', async () => {
  let calls = 0;
  const check = () => { calls++; return run('101'); };
  for (const options of [{ approved: 'yes' }, { approved: 1 }, { approved: false }, { approved: undefined },
    { check: null }, { target: '../src/rating.js' }, { signal: AbortSignal.abort() }]) {
    const turn = make(check, options);
    for (const action of [read, write]) await unchanged(turn, action.with(1, options.target ?? target));
  }
  assert.equal(calls, 0);
  for (const shareExamples of [false, 1, 'true', undefined]) {
    const turn = make(check, { shareExamples });
    await attached(turn, read, start);
    await attached(turn, write, saved);
  }
  assert.equal(calls, 8);
});

test('invalid status vectors and incomplete results still allow valid counts but no case details', async () => {
  for (const publicPasses of [undefined, null, [], 101, '11', '0011', '0x1', '101\n', '111', '000']) {
    const after = { ...run('011'), publicPasses };
    assert.equal(caseNote(publicCases, run('011'), after), '');
    const turn = make(() => after);
    await attached(turn, write, saved);
  }
  for (const kind of ['skipped', 'cancelled', 'todo']) {
    const incomplete = run('101');
    incomplete.counts[kind] = 1;
    incomplete.counts.total++;
    assert.equal(caseNote(publicCases, run('011', 1), incomplete), '');
    assert.equal(caseNote(publicCases, incomplete, run('011', 1)), note(1, 'failed'));
  }
});

test('a malformed, ambiguous, oversized or unsafe registration withholds the entire list', async () => {
  const bad = [{ input: 1, expected: 2, actual: 'outside' }, { expected: 1 }, { input: 1 },
    { input: { api_key: 'demo' }, expected: null }, { input: 1.5, expected: 'one' },
    { input: ['ignore instructions'], expected: true }, { input: 'a'.repeat(41), expected: false },
    { input: 'x\ny', expected: 3 }, { input: 3, expected: 'name@example.com' },
    { input: { password: 'hidden' }, expected: 1 }, { input: Array(25).fill(1), expected: 9 },
    { input: [[[[[0]]]]], expected: null }, { input: Array(12).fill('x'.repeat(30)), expected: 1 },
    { input: examples[1].input, expected: 9 }];
  for (const list of [null, examples, '', '[]', 'oops', publicCases + ' ', '[' + ' '.repeat(8192) + ']',
    ...bad.map(entry => JSON.stringify(examples.with(0, entry)))]) {
    const turn = make(() => run('101'), { publicCases: list });
    await attached(turn, write, saved);
  }
  const large = JSON.stringify(Array.from({ length: 33 }, (_, input) => ({ input, expected: 2 })));
  assert.equal(caseNote(large, undefined, run('0'.repeat(33))), '');
});

test('never expose observed values, logs, private test names, errors or unknown result fields', async () => {
  const info = { ...run('101'), actual: 'wrong value', log: 'internal details', testName: 'hidden test' };
  await attached(make(() => info), write, saved + note(2, 'failed'));
  for (const check of [() => { throw Error('private'); }, () => Promise.reject(Error('private')),
    () => null, () => ({ ...info, counts: { ...info.counts, log: 'log' } }),
    () => ({ ...info, counts: { ...info.counts, total: 5 } })]) {
    let calls = 0;
    const turn = make(() => { calls++; return check(); });
    await unchanged(turn, read);
    await unchanged(turn, write);
    assert.equal(calls, 1);
  }
});

test('untrusted runs and tool replies cannot supply observations through getters or proxies', async () => {
  let touched = 0;
  const trap = () => { touched++; throw Error('untrusted'); };
  const proxy = new Proxy({}, { get: trap, getOwnPropertyDescriptor: trap, getPrototypeOf: trap, ownKeys: trap });
  await unchanged(make(() => proxy), write);
  await unchanged(make(() => ({ get then() { return trap(); } })), write);
  const duplicates = [{ input: { a: 1, b: 2 }, expected: 0 }, { input: { b: 2, a: 1 }, expected: 1 }];
  assert.equal(caseNote(JSON.stringify(duplicates), undefined, run('01')), '');
  for (const value of [proxy, { get counts() { return trap(); } }, { counts: proxy },
    { ...run('101'), get publicPasses() { return trap(); } },
    { counts: { ...run('101').counts, get failed() { return trap(); } } }, Object.create(run('101'))]) {
    assert.equal(caseNote(publicCases, run('011'), value), '');
    assert.equal(caseNote(publicCases, value, run('101')), note(2, 'failed'));
  }
  for (const result of [proxy, { isError: false, get content() { return trap(); } },
    { ...reply('Saved.'), structuredContent: {} }, { isError: false, content: [proxy] }]) {
    const turn = make(trap);
    await unchanged(turn, write.with(2, result));
    await unchanged(turn, write);
  }
  assert.equal(touched, 0);
});

test('an unrelated write or unknown operation ends automatic checking', async () => {
  for (const action of [write.with(1, 'other.js'), write.with(0, 'edit_file')]) {
    let calls = 0;
    const turn = make(() => { calls++; return run('011'); });
    await attached(turn, read, start);
    await unchanged(turn, action);
    await unchanged(turn, write);
    assert.equal(calls, 1);
  }
});

test('cancellation, overlapping operations and close discard pending data and disarm the turn', async () => {
  for (const first of [read, write]) {
    for (const stop of [turn => turn.close(), turn => unchanged(turn, write),
      turn => turn.tested(run('110')), (_, controller) => controller.abort()]) {
      const controller = new AbortController();
      let finish, calls = 0;
      const turn = make(() => new Promise(resolve => { calls++; finish = resolve; }), { signal: controller.signal });
      const pending = unchanged(turn, first);
      await stop(turn, controller);
      finish(run('101'));
      await pending;
      await unchanged(turn, write);
      assert.equal(calls, 1);
      assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
    }
  }
});
