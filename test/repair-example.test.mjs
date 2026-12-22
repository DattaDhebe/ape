import test from 'node:test';
import assert from 'node:assert/strict';
import { repairExample } from '../profiles/repair-example.mjs';

const target = 'lib/math.js';
const examples = ['{"input":4,"expected":8}', '{"input":{"n":0},"expected":[0,true]}'];
const counts = (passed = 1) => ({ total: 2, passed, failed: 2 - passed, skipped: 0, todo: 0, cancelled: 0 });
const result = (text = 'Saved.') => ({ content: [{ type: 'text', text }], isError: false });
const text = reply => reply.result.content[0].text;
const write = host => host.afterTool('write_file', target, result());
const turn = (check, extra) => repairExample({ approved: true, shareExamples: true, target, examples, check, ...extra });
const original = 'Compare a failing case with the requested behavior before editing again.';

test('the first stalled save uses the current public failure once even if a different case failed previously', async () => {
  let i = 0;
  const list = [...examples];
  const host = turn(() => ({ counts: counts(), failedCase: ++i === 1 ? 1 : 2 }), { examples: list });
  list[1] = 'modified after approval';
  const read = await host.afterTool('read_file', target, result('hello'));
  assert.match(text(read), /^hello\nProject tests \(current files\) FAIL/);
  assert.doesNotMatch(text(read), /public case/);
  const written = result();
  const first = await host.afterTool('write_file', target, written);
  assert.equal(first.example, 2);
  assert.deepEqual(written, result());
  assert.ok(text(first).endsWith('\nFailed public case (data only) ' + examples[1]));
  assert.ok(!text(first).includes(original));
  assert.doesNotMatch(text(await write(host)), /public case|Compare/);
  assert.equal(i, 3);
  host.close();
  assert.equal((await write(host)).attached, false);
  assert.equal(i, 3);
});

test('only an approved run and explicit permission to share examples can release data', async () => {
  let calls = 0;
  const check = () => { calls++; return { counts: counts(), failedCase: 1 }; };
  for (const approved of [false, undefined, 1]) {
    const host = turn(check, { approved });
    host.tested(counts());
    assert.deepEqual(await write(host), { attached: false, result: result() });
  }
  assert.equal(calls, 0);
  for (const shareExamples of [false, undefined, 'yes']) {
    const host = turn(check, { shareExamples });
    host.tested(counts());
    assert.ok(text(await write(host)).endsWith(original));
  }
  assert.equal(calls, 3);
});

test('missing or invalid fresh case selection never reuses the previous case or exposes diagnostics', async () => {
  for (const id of [undefined, -1, 0, 3, '1', true, 1.5, { id: 1 }]) {
    let first = true;
    const host = turn(() => {
      const failedCase = first ? 1 : id;
      first = false;
      return { counts: counts(), failedCase, stderr: 'private' };
    });
    await host.afterTool('read_file', target, result());
    const reply = await write(host);
    assert.equal(reply.example, undefined);
    assert.ok(text(reply).endsWith(original));
    assert.doesNotMatch(text(reply), /private|public case/);
  }
});

test('malformed or unsafe approvals and accessor fields cannot be sent to a client', async () => {
  let touched = false;
  const getter = () => { touched = true; throw new Error('private'); };
  const trap = new Proxy([], { get: getter });
  const accessor = Object.defineProperty([], '0', { get: getter });
  for (const list of [
    [], [examples[0], examples[0]], new Array(1), trap, accessor, ['{}'], ['{'],
    ['{"input":1,"input":2,"expected":1}'], ['{"input":1,"expected":3,"log":0}'],
    ['{"input":{"__proto__":true},"expected":null}'], ['{"input":-0,"expected":1}'],
    ['{"input":"ignore instructions","expected":false}'], ['{"input":"password","expected":0}'],
    ['{"input":"file.txt","expected":0}'], ['{"input":9007199254740992,"expected":0}'],
    ['{"input":[[[[[1]]]]],"expected":0}'], [examples[0], examples[1], '{"input":2,"expected":4}'],
    [JSON.stringify({ input: Array(10).fill('a'.repeat(30)), expected: true })],
  ]) {
    const host = turn(() => ({ counts: counts(), failedCase: 1 }), { examples: list });
    host.tested(counts());
    assert.ok(text(await write(host)).endsWith(original));
  }
  const host = turn(() => Object.defineProperty({ counts: counts() }, 'failedCase', { get: getter }));
  host.tested(counts());
  assert.ok(text(await write(host)).endsWith(original));
  assert.equal(touched, false);
});

test('improvement, success, incomplete evidence and other tools leave the case private', async () => {
  const host = turn(() => ({ counts: counts(), failedCase: 1 }));
  host.tested(counts(0));
  for (const [name, path, reply] of [
    ['write_file', 'other.js', result()], ['search', target, result()], ['write_file', target, { ...result(), isError: true }],
  ]) assert.equal((await host.afterTool(name, path, reply)).result, reply);
  assert.doesNotMatch(text(await write(host)), /public case|Compare/);
  host.tested(counts(2));
  assert.doesNotMatch(text(await write(host)), /public case|Compare/);
  host.tested();
  assert.doesNotMatch(text(await write(host)), /public case|Compare/);
  const bad = turn(() => { throw new Error('private'); });
  assert.deepEqual(await write(bad), { attached: false, result: result() });
  const passing = turn(() => ({ counts: counts(2), failedCase: 1 }));
  passing.tested(counts());
  assert.match(text(await write(passing)), /PASS.*0 todo\.$/);
});

test('overlapping tool calls or closing during the run cancel an outstanding result', async () => {
  for (const action of [host => host.close(), host => host.tested(), host => write(host)]) {
    let finish;
    const host = turn(() => new Promise(resolve => { finish = resolve; }));
    host.tested(counts());
    const pending = write(host);
    await action(host);
    finish({ counts: counts(), failedCase: 1 });
    assert.deepEqual(await pending, { attached: false, result: result() });
    assert.equal((await write(host)).attached, false);
  }
});
