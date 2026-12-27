import assert from 'node:assert/strict';
import { PassThrough, Readable, Writable } from 'node:stream';
import test from 'node:test';
import { readNative } from '../savings/native.mjs';

const codex = (extra = {}) => ({ type: 'turn.completed', usage: {
  input_tokens: 140, cached_input_tokens: 40, output_tokens: 30, reasoning_output_tokens: 23, ...extra,
} });
const claude = (extra = {}) => ({ type: 'result', subtype: 'success', is_error: false,
  result: 'unrelated answer', total_cost_usd: 0.72, num_turns: 3,
  usage: { input_tokens: 100, cache_read_input_tokens: 40, cache_creation_input_tokens: 7,
    output_tokens: 30, ...extra } });
const first = { input: 100, cacheRead: 40, cacheWrite: 0, output: 30, extraCost: 0 };
const second = { ...first, cacheWrite: 7 };
const start = { type: 'turn.started' };
const init = { type: 'system', subtype: 'init' };
const assistant = { type: 'assistant', message: { usage: claude().usage, content: '東京 🐈' } };
const ndjson = (...events) => Buffer.from(events.map(e => JSON.stringify(e)).join('\r\n'));

async function run(agent, chunks) {
  const records = [], forwarded = [];
  let recording = false;
  const output = new Writable({
    highWaterMark: 1,
    write(chunk, _encoding, done) {
      forwarded.push(Buffer.from(chunk));
      setImmediate(done);
    },
  });
  await readNative(agent, Readable.from(chunks), output, async usage => {
    assert.equal(recording, false);
    recording = true;
    await new Promise(resolve => setImmediate(resolve));
    records.push(usage);
    recording = false;
  });
  assert.equal(recording, false);
  assert.deepEqual(Buffer.concat(forwarded), Buffer.concat(chunks));
  return records;
}

test('Codex copies split JSONL under backpressure and counts cached and reasoning tokens once', async () => {
  const data = ndjson({ type: 'thread.started', thread_id: 'private' }, start, { type: 'item.completed',
    item: { type: 'agent_message', text: 'private text 📅', usage: codex().usage } },
    { type: 'unknown.event', usage: codex().usage }, codex({ total_tokens: 170 }));
  const chunks = Array.from(data, b => Buffer.from([b]));
  assert.deepEqual(await run('codex', chunks), [first]);
});

test('a complete turn updates the meter while the stream is open and a broken input reports a gap', async () => {
  const input = new PassThrough(), output = new PassThrough(), records = [];
  const observed = Promise.withResolvers();
  const work = readNative('codex', input, output, usage => {
    records.push(usage);
    observed.resolve();
  });
  const data = Buffer.concat([ndjson(start, codex()), Buffer.from('\n')]);
  input.write(data);
  await observed.promise;
  assert.deepEqual(records, [first]);
  assert.deepEqual(output.read(), data);
  input.destroy(new Error('interrupted'));
  await assert.rejects(work, /interrupted/);
  assert.deepEqual(records, [first, null]);
});

test('a failed record never swallows subsequent bytes and is not retried', async () => {
  const chunks = [ndjson(start, codex()), Buffer.from('\n'), ndjson(start, codex())];
  const output = new PassThrough();
  let calls = 0;
  await assert.rejects(readNative('codex', Readable.from(chunks), output, async () => {
    calls++;
    throw new Error('history unavailable');
  }), /history unavailable/);
  assert.equal(calls, 1);
  assert.deepEqual(output.read(), Buffer.concat(chunks));
});

test('Claude counts one result across tool and assistant messages without adding provider charges', async () => {
  const input = ndjson(init, assistant, { type: 'user', message: 'tool result' }, assistant,
    { type: 'stream_event', event: { type: 'result', usage: claude().usage } }, claude({ total_tokens: 177 }));
  assert.deepEqual(await run('claude', [input, Buffer.from('\n \r\n')]), [second]);
  const failed = { ...claude({ cache_creation_input_tokens: undefined, cache_write_input_tokens: 7 }),
    subtype: 'error_max_turns', is_error: true };
  assert.deepEqual(await run('claude', [ndjson(failed)]), [second]);
});

test('new turns can have identical token counts, but repeated terminals never double-charge', async () => {
  assert.deepEqual(await run('codex', [ndjson(start, codex(), start, codex(), codex())]), [first, first, null]);
  assert.deepEqual(await run('claude', [ndjson(init, claude(), init, claude(), claude())]), [second, second, null]);
  assert.deepEqual(await run('claude', [ndjson(init, assistant, claude(), { type: 'user' }, assistant, claude())]),
    [second, second]);
  assert.deepEqual(await run('codex', [ndjson(start, { type: 'turn.failed' }, start, codex())]), [null, first]);
  assert.deepEqual(await run('codex', [ndjson(start, start, codex())]), [null, first]);
});

test('unknown or truncated usage stays unknown without discarding valid earlier counts', async () => {
  for (const input of [Buffer.alloc(0), ndjson(null), ndjson({ type: 'turn.failed' }),
    ndjson(assistant), ndjson(start), ndjson({ type: 'turn.completed' }), Buffer.from('{"type":"turn.c'),
    Buffer.from('malformed\nanother malformed line\n'), Buffer.from([0xff, 10])]) {
    assert.deepEqual(await run('codex', [input]), [null]);
  }
  for (const input of [ndjson(init, assistant), ndjson({ type: 'result', is_error: true }), ndjson(codex())]) {
    assert.deepEqual(await run('claude', [input]), [null]);
  }
  assert.deepEqual(await run('codex', [ndjson(codex(), start)]), [first, null]);
  assert.deepEqual(await run('claude', [ndjson(claude()), Buffer.from('\n{"type":')]), [second, null]);
  assert.deepEqual(await run('claude', [ndjson(claude(), init, assistant)]), [second, null]);
});

test('oversized or invalid UTF-8 lines pass through and do not hide later valid results', async () => {
  const huge = Buffer.alloc(65536, 97);
  const suffix = Buffer.concat([Buffer.from('\n'), ndjson(start, codex())]);
  assert.deepEqual(await run('codex', [...Array(17).fill(huge), suffix]), [null, first]);
  const invalid = [Buffer.from('{"type":"item.completed","content":"'), Buffer.from([0xff]), Buffer.from('"}'), suffix];
  assert.deepEqual(await run('codex', invalid), [null, first]);
});

test('unsafe arithmetic, missing counters and ambiguous cache aliases are not estimates', async () => {
  for (const fields of [{ cached_input_tokens: 141 }, { cached_input_tokens: undefined }, { cached_input_tokens: null },
    { cached_input_tokens: -1 }, { input_tokens: '140' }, { output_tokens: 1.4 }, { output_tokens: -1 },
    { input_tokens: Number.MAX_SAFE_INTEGER }, { total_tokens: 171 }]) {
    assert.deepEqual(await run('codex', [ndjson(codex(fields))]), [null]);
  }
  for (const fields of [{ cache_read_input_tokens: undefined }, { cache_creation_input_tokens: null },
    { cache_write_input_tokens: 6 }, { cache_creation_input_tokens: -1 }, { total_tokens: 176 },
    { input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }]) {
    assert.deepEqual(await run('claude', [ndjson(claude(fields))]), [null]);
  }
  assert.deepEqual(await run('codex', [ndjson(codex({ cached_input_tokens: 140 }))]),
    [{ ...first, input: 0, cacheRead: 140 }]);
  assert.deepEqual(await run('claude', [ndjson(claude({ cache_creation_input_tokens: undefined }))]), [first]);
  await assert.rejects(run('unrecognized', []), /codex, claude or usage/);
});

test('other clients send one independent charge per line and only usage reaches the recorder', async () => {
  const row = { input: 3, output: 2, cacheRead: 60, cacheWrite: 1, extraCost: 0.003 };
  const raw = { ...row, session: 'never persist', type: 'result', prompt: '東京', answer: 'private' };
  const none = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const data = ndjson(raw, raw, none, { ...first, extraCost: undefined });
  assert.deepEqual(await run('usage', [data.subarray(0, 9), data.subarray(9)]),
    [row, row, { ...none, extraCost: 0 }, first]);
});

test('malformed or partial generic records are gaps, never zero-cost calls', async () => {
  const invalid = [null, {}, codex(), { ...first, input: -1 }, { ...first, cacheRead: '1' },
    { ...first, cacheWrite: undefined }, { ...first, output: 0.1 },
    { ...first, input: Number.MAX_SAFE_INTEGER }, { ...first, extraCost: -1 },
    { ...first, extraCost: null }, { ...first, extraCost: '0.2' }];
  assert.deepEqual(await run('usage', [ndjson(first, ...invalid, second), Buffer.from('\n{"input":')]),
    [first, ...invalid.map(() => null), second, null]);
  assert.deepEqual(await run('usage', [Buffer.from('\n \r\n')]), [null]);
  assert.deepEqual(await run('usage', [Buffer.alloc(1024 * 1024 + 1), Buffer.from('\n'), ndjson(first)]),
    [null, first]);
});
