import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import test from 'node:test';
import { repairAdvisor } from '../integrations/patch-search/host.mjs';
import { findPatch as frozenSearch } from '../integrations/patch-search/index.mjs';

// All checks operate on synthetic strings. No JavaScript from a read is run.
const source = 'function drift(é) {\r\n  return é - 2;\r\n}\r\n';
const target = 'src/étalons.v2/drift.js';
const read = { path: target, text: source, complete: true };
const unchanged = text => ({ text, attached: false });
const failing = () => [[true, false], [false, true, true]];
const passing = () => [[true, true], [true, true, true]];
const check = copy => copy === source.replace('-', '+') ? passing() : failing();
const options = { source, target, approved: true, check };

test('the first complete exact read adds only the frozen hint and repeats do no work', async () => {
  const lab = [], live = [];
  const trial = await frozenSearch({ ...options, check(text) { lab.push(text); return check(text); } });
  assert.equal(trial.reason, 'review');
  const advisor = repairAdvisor({ ...options, check(text, signal) {
    assert.ok(signal instanceof AbortSignal && !signal.aborted);
    live.push(text);
    return check(text);
  } });
  for (const event of [
    { ...read, path: target.toUpperCase() }, { ...read, path: 'drift.js' },
    { ...read, path: './' + target }, { ...read, path: target.normalize('NFD') },
    { ...read, complete: false, text: 'partial' }, { ...read, complete: 1 }, { path: target, text: source },
  ]) assert.deepEqual(await advisor.afterRead(event), unchanged(event.text));
  assert.equal(live.length, 0);
  const result = advisor.afterRead(Object.freeze({ ...read }));
  assert.ok(result instanceof Promise);
  assert.deepEqual(await result, { text: source + '\n\n' + trial.hint, attached: true });
  assert.deepEqual(await advisor.afterRead(read), unchanged(source));
  assert.deepEqual(live, lab);
});

test('approval is explicit and bound to a relative JavaScript target', async () => {
  let calls = 0;
  const count = () => { calls++; return passing(); };
  for (const path of ['', null, 17, 'a.mjs', 'a.jsx', '.js', 'lib/.js', '../a.js', 'lib/../a.js',
    '/a.js', './a.js', 'lib//a.js', 'lib/./a.js', 'lib\\a.js', 'C:/lib/a.js', 'file:///a.js',
    'lib/.. /a.js', 'lib/drift.js\n', 'lib/drift\u0000.js', 'lib/ab\u202ecd.js']) {
    const advisor = repairAdvisor({ ...options, target: path, check: count });
    assert.deepEqual(await advisor.afterRead({ ...read, path }), unchanged(source));
  }
  for (const override of [{ approved: false }, { approved: undefined }, { approved: 1 }, { approved: 'true' },
    { source: Buffer.from(source) }, { check: null }, { signal: null }, { signal: { aborted: false } },
    { signal: AbortSignal.abort() }]) {
    const advisor = repairAdvisor({ ...options, check: count, ...override });
    assert.deepEqual(await advisor.afterRead(read), unchanged(source));
  }
  assert.deepEqual(await repairAdvisor().afterRead(read), unchanged(source));
  assert.deepEqual(await repairAdvisor(null).afterRead(read), unchanged(source));
  assert.equal(calls, 0);
});

test('accessors and inherited flags cannot approve a task or mark a partial read complete', async () => {
  let accesses = 0;
  const get = () => { accesses++; return true; };
  const config = { ...options, check() { accesses++; return passing(); } };
  const inherited = Object.assign(Object.create({ approved: true }), { target, source, check: config.check });
  const getter = Object.defineProperty({ ...config }, 'approved', { get });
  for (const input of [getter, inherited, new Proxy(config, {})]) {
    assert.deepEqual(await repairAdvisor(input).afterRead(read), unchanged(source));
  }
  const advisor = repairAdvisor(config);
  const event = Object.defineProperty({ ...read }, 'complete', { get });
  assert.deepEqual(await advisor.afterRead(event), unchanged(source));
  const incomplete = Object.assign(Object.create({ complete: true }), { path: target, text: source });
  assert.deepEqual(await advisor.afterRead(incomplete), unchanged(source));
  assert.equal(accesses, 0);
});

test('different bytes on a complete target read retire the snapshot even if it later reappears', async () => {
  for (const text of [source.trimEnd(), source.replaceAll('\r\n', '\n'), source.normalize('NFD'),
    source.replace('2', '5'), Buffer.from(source), undefined]) {
    let calls = 0;
    const advisor = repairAdvisor({ ...options, check() { calls++; return passing(); } });
    assert.deepEqual(await advisor.afterRead({ ...read, text }), unchanged(text));
    assert.deepEqual(await advisor.afterRead(read), unchanged(source));
    assert.equal(calls, 0);
  }
});

test('failed evidence, ambiguity and runner errors pass through once without revealing test details', async () => {
  const many = source.replace('-', '>');
  for (const [text, runner, reason] of [
    [source, failing, 'no match'], [source, passing, 'weak evidence'],
    [many, copy => copy === many ? failing() : passing(), 'ambiguous'],
    [source, () => [[true, false], [false, true]], 'incomplete'],
    [source, async () => { throw Error('private runner output'); }, 'incomplete'],
    ['function f(x) {return x;}', check, 'unsupported'],
  ]) {
    const config = { ...options, source: text };
    const trial = await frozenSearch({ ...config, check: runner });
    assert.equal(trial.reason, reason);
    let calls = 0;
    const advisor = repairAdvisor({ ...config, check(copy) { calls++; return runner(copy); } });
    for (let i = 0; i < 2; i++) assert.deepEqual(await advisor.afterRead({ ...read, text }), unchanged(text));
    assert.equal(calls, trial.probes);
  }
});

test('the host uses the guarded runner even when a candidate appears to pass', async () => {
  let visits = 0;
  const advisor = repairAdvisor({ ...options, check(copy) {
    const result = check(copy);
    if (copy !== source) {
      result[1][2] = false;
      result[1][Symbol.iterator] = function* () { visits++; yield true; };
    }
    return result;
  } });
  assert.deepEqual(await advisor.afterRead(read), unchanged(source));
  assert.equal(visits, 0);
});

test('closing is idempotent and another request keeps its own approval', async () => {
  const first = repairAdvisor(options);
  const second = repairAdvisor(options);
  first.close();
  first.close();
  assert.deepEqual(await first.afterRead(read), unchanged(source));
  assert.equal((await second.afterRead(read)).attached, true);
});

test('invalidation or an overlapping read cancels a pending check without waiting for its result', async () => {
  for (const action of ['close', 'abort', 'same target', 'another file']) {
    const controller = new AbortController();
    const pending = Promise.withResolvers();
    let calls = 0, guard;
    const advisor = repairAdvisor({ ...options, signal: controller.signal, check(copy, signal) {
      calls++;
      guard = signal;
      return pending.promise;
    } });
    const original = advisor.afterRead(read);
    assert.equal(calls, 1);
    if (action === 'close') advisor.close();
    else if (action === 'abort') controller.abort();
    else {
      const overlap = action === 'same target' ? read : { path: 'another.js', text: 'other', complete: true };
      assert.deepEqual(await advisor.afterRead(overlap), unchanged(overlap.text));
    }
    assert.equal(guard.aborted, true);
    assert.equal(controller.signal.aborted, action === 'abort');
    assert.deepEqual(await Promise.race([original, nextTurn('still waiting')]), unchanged(source));
    pending.resolve(failing());
    await nextTurn();
    assert.deepEqual(await advisor.afterRead(read), unchanged(source));
    assert.equal(calls, 1);
  }
});

test('a close during the final recheck invalidates the pending hint', async () => {
  let calls = 0;
  const advisor = repairAdvisor({ ...options, check(copy) {
    if (++calls === 4) advisor.close();
    return check(copy);
  } });
  assert.deepEqual(await advisor.afterRead(read), unchanged(source));
  assert.equal(calls, 4);
});
