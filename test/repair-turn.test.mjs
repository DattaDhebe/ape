import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventListeners } from 'node:events';
import { repairTurn } from '../profiles/repair-turn.mjs';

const target = 'tax.js';
const counts = { total: 2, passed: 1, failed: 1, skipped: 0, cancelled: 0, todo: 0 };
const examples = ['{"input":3,"expected":6}'];
const result = { isError: false, content: [{ type: 'text', text: 'Saved.' }] };
const save = turn => turn.afterTool('write_file', target, result);
const modes = ['counts', 'reminder', 'example'];

test('initial mode runs once on the first successful target read and leaves saves alone', async () => {
  const source = { isError: false, content: [{ type: 'text', text: 'Source text.' }] };
  const error = { ...source, isError: true };
  let calls = 0;
  const host = repairTurn({ target, mode: 'initial', approved: true,
    check(...args) { assert.deepEqual(args, []); calls++; return counts; } });
  assert.equal((await host.afterTool('read_file', 'other.js', source)).result, source);
  assert.equal((await host.afterTool('read_file', target, error)).result, error);
  assert.equal(calls, 0);
  const first = await host.afterTool('read_file', target, source);
  assert.ok(first.attached);
  assert.match(first.result.content[0].text, /^Source text\.\nProject tests \(current files\) FAIL/);
  assert.equal((await host.afterTool('read_file', target, source)).result, source);
  assert.equal((await save(host)).result, result);
  assert.equal((await host.afterTool('read_file', target, source)).result, source);
  assert.equal(calls, 1);
});

test('initial mode keeps manual checks, uncertain writes, cancellation and missing authorization intact', async () => {
  let calls = 0;
  const make = extra => repairTurn({ mode: 'initial', target, approved: true, check: () => { calls++; return counts; }, ...extra });
  const read = host => host.afterTool('read_file', target, result);
  for (const stop of [save, h => h.tested(counts), h => h.close(), h => h.afterTool('check', '', result),
    h => h.afterTool('write_file', target, {}), h => h.afterTool('write_file', 'other.js', result)]) {
    const host = make();
    await stop(host);
    assert.equal((await read(host)).result, result);
  }
  for (const opts of [{ approved: false }, { target: '../tax.js' }, { signal: AbortSignal.abort() }]) {
    assert.equal((await read(make(opts))).result, result);
  }
  assert.equal(calls, 0);
  const cancellation = new AbortController();
  const host = make({ signal: cancellation.signal });
  const first = read(host);
  cancellation.abort();
  assert.equal((await first).result, result);
  assert.equal(calls, 1);
  for (const check of [() => ({ ...counts, raw: 'private' }), () => { throw new Error('private'); }]) {
    assert.equal((await read(make({ check }))).result, result);
  }
});

function start(mode, extra) {
  const check = () => mode === 'example' ? { counts, failedCase: 1 } : counts;
  const turn = repairTurn({ target, mode, check, approved: true, shareExamples: true, examples, ...extra });
  turn.tested(counts);
  return turn;
}

test('each explicit mode dispatches once, and the default never attaches a reminder or example', async () => {
  for (const mode of [undefined, ...modes]) {
    const turn = start(mode, { recovery: true });
    const { result: reply, attached } = await save(turn);
    assert.ok(attached);
    const text = reply.content[0].text;
    assert.match(text, /after save\) FAIL/);
    assert.equal(text.includes('Failed public case'), mode === 'example');
    assert.equal(text.includes('Compare a failing case'), mode === 'reminder');
    assert.doesNotMatch((await save(turn)).result.content[0].text, /Failed public|Compare/);
    turn.close();
    assert.equal((await save(turn)).result, result);
  }
});

test('cancel during the test and after the inner adapter completes, before returning from the host', async () => {
  for (const mode of modes) {
    // Counts can already be returned by the third microtask. The example
    // path has a separate pending continuation after the base check.
    for (const ticks of mode === 'example' ? [0, 1, 2, 3, 4] : [0, 1, 2]) {
      for (const abort of [true, false]) {
        const controller = new AbortController();
        const turn = start(mode, { signal: controller.signal });
        const pending = save(turn);
        for (let n = 0; n < ticks; n++) await Promise.resolve();
        if (abort) controller.abort();
        else turn.close();
        const answer = await pending;
        assert.equal(answer.result, result, mode + ' after ' + ticks + ' microtasks');
        assert.equal(answer.attached, false);
        assert.equal(answer.example, undefined);
        assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
        turn.close();
      }
    }
  }
});

test('unrecognized modes, invalid signals and previously cancelled turns run no tests', async () => {
  let calls = 0;
  const check = () => { calls++; return counts; };
  for (const options of [{ signal: AbortSignal.abort() }, { signal: {} }, { mode: 'other' }, { approved: false }]) {
    const host = start('counts', { check, ...options });
    assert.equal((await save(host)).result, result);
  }
  assert.equal(calls, 0);
});

test('reject overlapping manual and automatic feedback, leaving the original result intact', async () => {
  for (const overlap of [turn => save(turn), turn => turn.tested(counts)]) {
    let finish;
    const turn = start('example', { check: () => new Promise(resolve => { finish = resolve; }) });
    const first = save(turn);
    await overlap(turn);
    finish({ counts, failedCase: 1 });
    assert.equal((await first).result, result);
    assert.equal((await save(turn)).result, result);
  }
});
