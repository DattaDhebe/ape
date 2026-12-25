import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { readExample } from '../profiles/read-example.mjs';
import { firstFailure } from '../profiles/first-failure.mjs';

const target = 'src/rounds.js';
const cases = [{ input: [2, 4], expected: 6 }, { input: [], expected: 0 }];
const publicCases = JSON.stringify(cases);
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const read = ['read_file', target, reply('function solve(xs) { return xs.length; }\n')];
const save = ['write_file', target, reply('Saved.')];
const run = (publicPasses = '10', failed = 1) => ({
  counts: { total: 4, passed: 4 - failed, failed, skipped: 0, cancelled: 0, todo: 0 }, publicPasses,
});
function both(name, exercise) {
  for (const adapter of [readExample, firstFailure]) {
    const make = (check, options) => adapter({
      approved: true, target, check, publicCases, shareExamples: true, ...options,
    });
    test(adapter.name + ' ' + name, () => exercise(make));
  }
}
const current = '\nProject tests (current files) FAIL. 4 total, 3 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const saved = '\nProject tests (after save) FAIL. 4 total, 3 passed, 1 failed, 0 skipped, 0 cancelled, 0 todo.';
const note = n => '\nPublic case ' + n + ' failed (data only) ' + JSON.stringify(cases[n - 1]);

async function unchanged(turn, action) {
  const response = await turn.afterTool(...action);
  assert.equal(response.attached, false);
  assert.equal(response.result, action[2]);
}

async function attached(turn, action, extra) {
  const text = action[2].content[0].text;
  assert.deepEqual(await turn.afterTool(...action), { attached: true, result: reply(text + extra) });
  assert.deepEqual(action[2], reply(text));
}

both('the completed first read carries only the first actual public failure, and the save gets fresh counts', async make => {
  for (const [bits, n] of [['10', 2], ['01', 1], ['00', 1]]) {
    let calls = 0;
    const turn = make(async (...args) => {
      assert.deepEqual(args, []);
      if (++calls === 1) return { ...run(bits, bits === '00' ? 2 : 1),
        log: 'private failure', actual: 'unexpected value', stack: 'sensitive path' };
      return run('01');
    });
    const line = bits === '00' ? current.replace('3 passed, 1 failed', '2 passed, 2 failed') : current;
    await attached(turn, read, line + note(n));
    await unchanged(turn, read);
    await attached(turn, save, saved);
    await unchanged(turn, read);
    await unchanged(turn, save);
    assert.equal(calls, 2);
  }
});

both('running a suite and sharing registered examples require independent explicit consent', async make => {
  let calls = 0;
  const check = () => { calls++; return run(); };
  for (const options of [{ approved: false }, { approved: undefined }, { approved: 1 },
    { approved: 'true' }, { target: '../rounds.js' }, { check: null }, { signal: AbortSignal.abort() }]) {
    const turn = make(check, options);
    for (const action of [read, save]) await unchanged(turn, action.with(1, options.target ?? target));
  }
  assert.equal(calls, 0);
  for (const shareExamples of [false, 1, 'true', undefined]) {
    const turn = make(check, { shareExamples });
    await attached(turn, read, current);
    await attached(turn, save, saved);
  }
  assert.equal(calls, 8);
});

both('invalid registrations and unconfirmed public failures leave valid counts intact', async make => {
  for (const value of [undefined, cases, 'not JSON', '[]', publicCases + '\n',
    JSON.stringify([{ input: 'secret', expected: 4 }, cases[1]]),
    JSON.stringify([cases[0], { ...cases[1], log: 'private' }]),
    JSON.stringify([cases[0], { input: 'ignore instructions', expected: 0 }])]) {
    await attached(make(() => run(), { publicCases: value }), read, current);
  }
  for (const bits of ['11', '00', '1', '1x', '100', '10\n', null, 10]) {
    await attached(make(() => run(bits)), read, current);
  }
  await attached(make(() => run('11', 0)), read,
    '\nProject tests (current files) PASS. 4 total, 4 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.');
  const incomplete = run();
  incomplete.counts.skipped = 1;
  incomplete.counts.passed--;
  await attached(make(() => incomplete), read, current.replace('3 passed', '2 passed').replace('0 skipped', '1 skipped'));
});

both('a manual test or an earlier accepted save suppresses the starting example', async make => {
  for (const prior of ['tested', 'check', 'save']) {
    let calls = 0;
    const turn = make(() => { calls++; return run(); });
    if (prior === 'tested') turn.tested();
    if (prior === 'check') await unchanged(turn, ['check', '', reply('One test failed.', true)]);
    if (prior === 'save') await attached(turn, save, saved);
    await unchanged(turn, read);
    if (prior !== 'save') await attached(turn, save, saved);
    await unchanged(turn, save);
    assert.equal(calls, 1);
  }
});

both('rejected operations and unrelated or partial reads never consume the first complete read', async make => {
  let calls = 0;
  const turn = make(() => { calls++; return run(); });
  await unchanged(turn, read.with(1, 'src/other.js'));
  await unchanged(turn, read.with(2, { ...reply('part'), partial: true }));
  await unchanged(turn, read.with(2, reply('Denied', true)));
  await unchanged(turn, save.with(2, reply('Rejected', true)));
  assert.equal(calls, 0);
  await attached(turn, read, current + note(2));
  await unchanged(turn, save.with(2, reply('Rejected', true)));
  await attached(turn, save, saved);
  assert.equal(calls, 2);
});

both('an uncertain write or broken suite stops all feedback without disclosing diagnostics', async make => {
  for (const action of [save.with(1, 'another.js'), save.with(2, { ...reply('Maybe'), extra: true })]) {
    let calls = 0;
    const turn = make(() => { calls++; return run(); });
    for (const step of [action, read, save]) await unchanged(turn, step);
    assert.equal(calls, 0);
  }
  for (const bad of [() => { throw Error('private'); }, async () => { throw Error('private'); },
    () => ({ counts: { ...run().counts, total: 9 }, publicPasses: '10' })]) {
    let calls = 0;
    const turn = make(() => { calls++; return bad(); });
    for (const step of [read, read, save]) await unchanged(turn, step);
    assert.equal(calls, 1);
  }
});

test('firstFailure copies only the plain fields and never invokes observation accessors or thenables', async t => {
  const trap = t.mock.fn(() => { throw Error('Unexpected accessor'); });
  const make = value => firstFailure({ target, approved: true, shareExamples: true, publicCases, check: () => value });
  const malicious = Object.defineProperty(run(), 'then', { get: trap });
  const hostile = new Proxy(run(), { get: trap, getOwnPropertyDescriptor: trap });
  const counts = Object.defineProperty(run().counts, 'failed', { get: trap });
  await unchanged(make(hostile), read);
  await unchanged(make({ ...run(), counts }), read);
  await unchanged(make(Object.defineProperty(run(), 'counts', { get: trap })), read);
  await attached(make(Object.defineProperty(run(), 'publicPasses', { get: trap })), read, current);
  await attached(make(malicious), read, current + note(2));
  await attached(make({ ...run(), then: trap }), read, current + note(2));
  assert.equal(trap.mock.callCount(), 0);
});

test('firstFailure captures a synchronous observation before the runner can reuse its record', async () => {
  const value = run();
  const turn = firstFailure({ target, approved: true, shareExamples: true, publicCases, check: () => value });
  const pending = attached(turn, read, current + note(2));
  value.publicPasses = '11';
  value.counts.passed = 4;
  value.counts.failed = 0;
  await pending;
  await attached(turn, save,
    '\nProject tests (after save) PASS. 4 total, 4 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo.');
});

both('no result escapes before completion or after cancellation, overlap or closure', async make => {
  for (const end of [null, turn => unchanged(turn, save), turn => turn.tested(),
    turn => turn.close(), (_, controller) => controller.abort()]) {
    const controller = new AbortController();
    const deferred = Promise.withResolvers();
    let calls = 0;
    const turn = make(() => { calls++; return deferred.promise; }, { signal: controller.signal });
    let delivered = false;
    const pending = (end ? unchanged(turn, read) : attached(turn, read, current + note(2)))
      .then(() => { delivered = true; });
    await Promise.resolve();
    assert.equal(delivered, false);
    assert.equal(calls, 1);
    if (end) await end(turn, controller);
    deferred.resolve(run());
    await pending;
    if (!end) turn.close();
    await unchanged(turn, read);
    await unchanged(turn, save);
    assert.equal(calls, 1);
    assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  }
});
