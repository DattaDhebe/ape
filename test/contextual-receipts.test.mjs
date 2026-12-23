import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceReceipts } from '../eval/agent/contextual/receipts.mjs';

const source = 'public/current.txt';
const other = 'public/archive.txt';
const text = '  Header\r\nA.*B 42\r\n\t\r\nLast\r\n';
const files = { [source]: text, [other]: 'A.*B 99\nOld' };
const item = { source, files };
const hits = other + ':1:A.*B 99\n' + source + ':2:A.*B 42';

for (const agent of ['codex', 'claude']) {
  const codex = agent === 'codex';
  const body = (...parts) => codex ? { input: parts } : { messages: parts };
  const message = (role, block) => ({ role, content: [block] });
  function call(args = { path: source }, tool = 'read_file', id = 'r', extra = {}) {
    const name = 'mcp__repo__' + tool;
    return codex ? { type: 'function_call', call_id: id, name, arguments: JSON.stringify(args), ...extra } :
      message('assistant', { type: 'tool_use', id, name, input: args, ...extra });
  }
  const result = (output = text, id = 'r', extra = {}) => codex ?
    { type: 'function_call_output', call_id: id, output, ...extra } :
    message('user', { type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: output }], ...extra });
  const search = query => call({ query }, 'search', 's');
  const observe = (packet, task = item, turn = 2) => {
    const receipts = sourceReceipts(agent, task);
    receipts.observe(packet, turn);
    return receipts.received();
  };
  const read = { tool: 'read_file', turn: 2 };

  test(agent + ' records the first delivered tool in a later metered request, once', () => {
    const receipts = sourceReceipts(agent, item);
    const packet = body(call(), search('.*'), result(hits, 's'), result());
    assert.equal(receipts.received(), null);
    receipts.observe(packet, 1);
    assert.equal(receipts.received(), null);
    receipts.observe(body(), 2);
    receipts.observe(packet, 3);
    receipts.observe(packet, 4);
    receipts.observe(body(call(), result()), 5);
    assert.deepEqual(receipts.received(), { tool: 'search', turn: 3 });
    assert.deepEqual(observe(body(search('.*'), call(), result(), result(hits, 's'))), read);
    for (const turn of [0, -1, null, 2.1, '2']) assert.equal(observe(packet, item, turn), null);
  });

  test(agent + ' verifies a complete document or an exact nonblank inclusive range', () => {
    assert.deepEqual(observe(body(call(), result())), read);
    for (const [range, output] of [
      [{ start: 2, end: 2 }, 'A.*B 42'], [{ start: 2 }, 'A.*B 42\n\t\nLast'],
      [{ end: 2 }, '  Header\nA.*B 42'], [{ start: 4, end: 20 }, 'Last'],
    ]) assert.deepEqual(observe(body(call({ path: source, ...range }), result(output))), read);
    for (const args of [null, [], {}, { path: other }, { path: source.toUpperCase() },
      { path: source, start: '1' }, { path: source, end: 0 }, { path: source, end: 1.5 },
      { path: source, end: 1, start: 2 }, { path: source, start: 7 }, { path: source, unknown: true }]) {
      assert.equal(observe(body(call(args), result())), null);
    }
    assert.equal(observe(body(call({ path: source, start: 3, end: 3 }), result('\t'))), null);
    for (const output of [text.trim(), text.trimEnd(), 'A.*B 42', text + '\n', 'Note\n' + text]) {
      assert.equal(observe(body(call(), result(output))), null);
    }
  });

  test(agent + ' verifies all sorted literal search hits and requires target text', () => {
    const found = (query, output) => observe(body(search(query), result(output, 's')));
    assert.deepEqual(found('.*', hits), { tool: 'search', turn: 2 });
    assert.deepEqual(found('42', source + ':2:A.*B 42'), { tool: 'search', turn: 2 });
    for (const query of ['', null, 'a.*b', 'A.*B.*']) assert.equal(found(query, hits), null);
    for (const output of [hits.split('\n').reverse().join('\n'), hits.replace(':2:', ':1:'),
      source + ':2:A.*B 42', hits + '\n']) assert.equal(found('.*', output), null);
    assert.equal(found('Old', other + ':2:Old'), null);
    assert.equal(found('\t', source + ':3:\t'), null);
    assert.equal(found('missing', 'No matches.'), null);
    assert.equal(observe(body(call({ query: '.*', path: source }, 'search'), result(hits))), null);
  });

  test(agent + ' limits evidence to the declared non-code source and native provider format', () => {
    const packet = body(call(), result());
    for (const task of [null, { files }, { source, files: {} }, { file: source, files },
      { ...item, file: 'src/fix.js' }, { source, files: Object.create(files) },
      { source, files: { ...files, [other]: null } }]) assert.equal(observe(packet, task), null);
    for (const ending of ['\n', '\r\n']) {
      const header = 'Wall time: 0.001 seconds' + ending + 'Output:' + ending;
      assert.deepEqual(observe(body(call(), result(header + text))), codex ? read : null);
      assert.equal(observe(body(call(), result(header + header + text))), null);
      assert.equal(observe(body(call(), result(header + text.trim()))), null);
    }
    if (codex) {
      assert.equal(observe(body({ ...call(), arguments: '{' }, result())), null);
      assert.equal(observe(body(call(), result([{ type: 'input_text', text }]))), null);
    } else {
      assert.deepEqual(observe(body(call(), result(text, 'r', { content: text }))), read);
      for (const content of [[], [null], [{ type: 'text', text }, null], [{ type: 'image', text }]]) {
        assert.equal(observe(body(call(), result(text, 'r', { content }))), null);
      }
    }
  });

  test(agent + ' rejects unrelated tools, quoted data, ambiguous IDs and failed calls', () => {
    const list = call({}, 'list_files', 'l');
    for (const packet of [null, body(), body(call()), body(result()), body(result(), call()),
      body(call(), result(text, 'x')), body(list, result(text, 'l')), body(call(), list, result(text, 'l')),
      body(call(), call(), result()), body(call(), result(), result()), body(call(), result(), call({}, 'check')),
      body(call({}, 'check'), call(), result()), body(call(undefined, 'read_file', 'r', { namespace: 'x' }), result()),
      body(call(undefined, 'read_file', 'r', { name: 'read_file' }), result()),
      body(call(undefined, 'read_file', 'r', { status: 'failed' }), result()),
      body(call(), result(text, 'r', codex ? { status: 'failed' } : { is_error: true })),
      body({ ...call(), role: 'user' }, result()), body(call(), { ...result(), role: 'assistant' }),
      body(message('user', { type: 'text', text: JSON.stringify([call(), result()]) }))]) {
      assert.equal(observe(packet), null);
    }
    for (const id of ['', ' ', null, 3]) {
      assert.equal(observe(body(call({ path: source }, 'read_file', id), result(text, id))), null);
    }
  });

  test(agent + ' requires both events in the same packet and disqualifies conflicting replays', () => {
    const receipts = sourceReceipts(agent, item);
    receipts.observe(body(call()), 2);
    receipts.observe(body(result()), 3);
    assert.equal(receipts.received(), null);
    for (const conflict of [body(call(), result('different')), body(call({}, 'list_files'), result(text)),
      body(call({ path: source, start: 1, end: 1 }), result('  Header'))]) {
      const tracker = sourceReceipts(agent, item);
      tracker.observe(body(call(), result()), 2);
      tracker.observe(conflict, 3);
      tracker.observe(body(call(), result()), 4);
      assert.equal(tracker.received(), null);
      tracker.observe(body(search('.*'), result(hits, 's')), 5);
      assert.deepEqual(tracker.received(), { tool: 'search', turn: 5 });
    }
  });
}
