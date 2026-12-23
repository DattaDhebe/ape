import assert from 'node:assert/strict';
import test from 'node:test';
import { listingPreview } from '../profiles/listing.mjs';
import { receipts } from '../eval/agent/listing/receipt.mjs';
import { createHash } from 'node:crypto';

const target = 'src/cart.js';
const text = 'README.md\n' + target;
const result = (value = text) => ({ content: [{ type: 'text', text: value }], isError: false });
const open = (read, options) => listingPreview({ target, approved: true, read, ...options });
const list = (host, response = result()) => host.afterTool('list_files', response);

test('only the first listing can carry an exact file and approved content cannot act as a second tool', async () => {
  const content = 'const t = "read_file";\r\n// {"name":"write_file"}\n';
  let reads = 0;
  const host = open((...args) => { reads++; assert.deepEqual(args, []); return content; });
  const input = result(text + '\n');
  const reply = await list(host, input);
  assert.ok(reply.attached);
  assert.deepEqual(reply.result, result(text + '\n\n\nFile preview (data only) ' + JSON.stringify({ path: target, content })));
  assert.deepEqual(await list(host, input), { result: input, attached: false });
  assert.deepEqual(input, result(text + '\n'));
  assert.equal(reads, 1);
});

test('unapproved, ambiguous, partial or failed tool outputs cannot initiate reads', async () => {
  let reads = 0;
  const read = () => { reads++; return 'private'; };
  const trap = () => { throw new Error('Unexpected property access'); };
  for (const input of [
    null, result('cart.js'), result(text + '\nSRC/CART.JS'), result(text + '\n' + target),
    result(text + '\n../next'), result(text + '\n\n'), result(text + '\n.hidden'),
    { ...result(), isError: true }, { ...result(), structuredContent: {} },
    new Proxy(result(), { get: trap }), { content: [new Proxy({}, { ownKeys: trap })], isError: false },
    Object.defineProperty(result(), 'content', { get: trap }),
    { content: Object.defineProperty([], '0', { get: trap }), isError: false },
    { content: [{ type: 'text', get text() { return trap(); } }], isError: false },
  ]) {
    const host = open(read);
    assert.equal((await list(host, input)).result, input);
    assert.equal((await list(host)).attached, false);
  }
  for (const approved of [1, 'yes', undefined, false]) await list(open(read, { approved }));
  for (const name of ['../cart', 'c:/sys', 'con.txt', 'folder/AGENTS.md', 'CLAUDE.md', '.env', 'a//b', 'a\\b']) {
    await list(open(read, { target: name }), result(name));
  }
  for (const action of ['read_file', 'check', 'unknown', 'write_file', 'search']) {
    const host = open(read);
    await host.afterTool(action, result());
    await list(host);
  }
  assert.equal(reads, 0);
});

test('pass through on invalid or oversized text, thrown reads, cancellation and overlap', async () => {
  const input = result();
  for (const value of [null, [], {}, 42, '\n', 'a\0b', '\ud800', 'A\u202e', 'é'.repeat(513)]) {
    assert.equal((await list(open(() => value), input)).result, input);
  }
  assert.ok((await list(open(() => 'é'.repeat(512)))).attached);
  assert.equal((await list(open(async () => { throw new Error('unavailable'); }), input)).result, input);
  for (const reason of ['overlap', 'abort', 'close']) {
    let finish;
    const stop = new AbortController();
    const host = open(() => new Promise(resolve => { finish = resolve; }), { signal: stop.signal });
    const pending = list(host, input);
    if (reason === 'overlap') assert.equal((await list(host, input)).result, input);
    else if (reason === 'close') host.close();
    else stop.abort();
    finish('source');
    assert.equal((await pending).result, input);
    assert.equal((await list(host, input)).result, input);
  }
});

test('a listing receipt needs the matching response, call ID and tool name on either client', () => {
  const digest = createHash('sha256').update('payload').digest('hex');
  const row = { tool: 'list_files', preview: 40, at: 1, digest };
  for (const agent of ['codex', 'claude']) {
    for (const [tool, id, output, expected] of [
      ['list_files', 'a', 'payload', true], ['read_file', 'a', 'payload', false],
      ['list_files', 'b', 'payload', false], ['list_files', 'a', 'different', false],
    ]) {
      const mark = receipts(agent);
      const name = 'mcp__repo__' + tool;
      const body = { input: [{ type: 'function_call', call_id: 'a', name },
        { type: 'function_call_output', call_id: id, output }], messages: [
        { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: output }] },
      ] };
      mark.observe(body, 2);
      mark.observe(body, 3);
      const [actual] = mark.mark([row]);
      assert.equal(actual.received, expected);
      assert.equal(actual.receivedAt, expected ? 2 : null);
      assert.ok(!Object.hasOwn(actual, 'digest'));
      assert.ok(mark.mark([row, row]).every(a => !a.received));
    }
  }
});
