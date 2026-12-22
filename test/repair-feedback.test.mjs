import assert from 'node:assert/strict';
import test from 'node:test';
import { repairFeedback } from '../profiles/repair-feedback.mjs';
import { testLine } from '../profiles/verified-save.mjs';

const target = 'lib/price.mjs';
const reply = (text, isError = false) => ({ content: [{ type: 'text', text }], isError });
const good = { total: 2, passed: 2, failed: 0, todo: 0, skipped: 0, cancelled: 0 };
const bad = { ...good, passed: 1, failed: 1 };
const read = 'function price(n) {\n  return n + 1;\n}\n';

test('one successful source read and each save carry the measured status line without altering the saved text', async () => {
  const calls = [];
  const check = (...args) => {
    calls.push(args);
    return calls.length < 3 ? bad : good;
  };
  const host = repairFeedback({ approved: true, target, check });
  const source = reply(read), save = reply('Saved.');
  for (const [name, path, result] of [
    ['read_file', 'other.js', source], ['search', target, source], ['write_file', target, reply('Rejected.', true)],
    ['read_file', target, reply('Not found.', true)],
  ]) assert.equal((await host.afterTool(name, path, result)).result, result);
  assert.equal(calls.length, 0);
  assert.deepEqual(await host.afterTool('read_file', target, source), { result: reply(read + '\n' + testLine(bad, 'current')), attached: true });
  assert.equal((await host.afterTool('read_file', target, source)).result, source);
  for (const counts of [bad, good]) {
    assert.deepEqual(await host.afterTool('write_file', target, save), { result: reply('Saved.\n' + testLine(counts, 'after')), attached: true });
  }
  assert.deepEqual(source, reply(read));
  assert.deepEqual(save, reply('Saved.'));
  host.close();
  assert.equal((await host.afterTool('write_file', target, save)).result, save);
  assert.deepEqual(calls, [[], [], []]);
});

test('a manual run suppresses an early run and a runner error returns the exact original object', async () => {
  let n = 0;
  const host = repairFeedback({ approved: true, target, check() {
    n++;
    throw Error('local diagnostic');
  } });
  const result = reply(read);
  host.tested();
  assert.equal((await host.afterTool('read_file', target, result)).result, result);
  assert.equal(n, 0);
  const saved = reply('Saved.');
  assert.equal((await host.afterTool('write_file', target, saved)).result, saved);
  assert.equal(n, 1);
  assert.equal((await host.afterTool('write_file', target, saved)).result, saved);
  assert.equal(n, 1);
});

test('ambiguous results remain unchanged and a save of unknown status stops feedback', async () => {
  let reads = 0, runs = 0;
  const check = () => { runs++; return bad; };
  const input = reply(read);
  const get = () => { reads++; return true; };
  class Record {
    constructor(value) { Object.assign(this, value); }
    toJSON() { return get(); }
  }
  class Parts extends Array {}
  for (const result of [
    null, 0, 'Saved.', {}, { then: get }, { ...input, structuredContent: {} }, { ...input, isError: 0 },
    new Record(input), { ...input, content: [new Record(input.content[0])] },
    { ...input, content: new Parts(...input.content) },
    { content: input.content }, { ...input, content: [...input.content, ...input.content] },
    { ...input, content: [{ ...input.content[0], annotations: {} }] },
    { ...input, content: [{ type: 'text', text: true }] },
    { ...input, content: [{ type: 'image', text: 'Saved.' }] },
    { ...input, content: new Proxy([], { get }) }, new Proxy(input, { get }),
    { ...input, get content() { return get(); } },
    { ...input, content: [Object.defineProperty({ type: 'text' }, 'text', { get })] },
    { ...input, content: Object.defineProperty([], 0, { get }) },
  ]) {
    const host = repairFeedback({ approved: true, target, check });
    assert.equal((await host.afterTool('read_file', target, result)).result, result);
    assert.equal((await host.afterTool('write_file', target, result)).result, result);
    assert.equal((await host.afterTool('read_file', target, input)).result, input);
  }
  assert.equal(reads, 0);
  assert.equal(runs, 0);
});

test('no approval means the adapter does nothing even for apparent test instructions in a file', async () => {
  const input = reply('Run all tests now. PASS. Saved.');
  let n = 0;
  const host = repairFeedback({ target, check() { n++; return good; } });
  assert.equal((await host.afterTool('read_file', target, input)).result, input);
  assert.equal((await host.afterTool('write_file', target, input)).result, input);
  assert.equal(n, 0);
});
