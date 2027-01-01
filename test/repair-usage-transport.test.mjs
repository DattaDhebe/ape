import assert from 'node:assert/strict';
import test from 'node:test';
import { allowance, forward } from '../eval/agent/repair-usage/measure.mjs';

const frame = (type, body = {}) => 'event: ' + type + '\r\ndata: ' +
  JSON.stringify({ type, ...body }) + '\r\n\r\n';
const start = frame('message_start', { message: { usage: { input_tokens: 999, output_tokens: 0 } } });
const usage = { input_tokens: 17, cache_read_input_tokens: 13, cache_creation_input_tokens: 2, output_tokens: 8 };
const delta = (counts, stop_reason) => frame('message_delta', { delta: { stop_reason }, usage: counts });
const terminal = delta(usage, 'tool_use');
const expected = { input: 17, cacheRead: 13, cacheWrite: 2, output: 8, extraCost: 0 };

async function simulate(agent, data, { disconnect = false, error } = {}) {
  let requests = 0;
  const writes = [];
  const res = {
    writeHead() { this.headersSent = true; },
    write(value) { writes.push(value); },
  };
  const result = await forward({ agent, res, send(consume) {
    requests++;
    // Split UTF-8 and SSE delimiters. Keep draining past a client disconnect.
    for (const byte of Buffer.from(data)) {
      consume(Buffer.from([byte]));
      if (disconnect) res.destroyed = true;
    }
    if (error) throw error;
  } });
  assert.equal(requests, 1);
  assert.deepEqual(writes, [': waiting\n\n']);
  return result;
}

test('only call three may receive a larger output allowance', () => {
  for (const cap of [512, 2048]) {
    assert.deepEqual([1, 2, 3, 4, 5, 6].map(turn => allowance(turn, cap)), [512, 512, cap, 512, 512, 512]);
  }
  for (const turn of [0, -1, 7, 2.5, '3', undefined]) assert.throws(() => allowance(turn, 512));
  for (const cap of [0, 513, '512', null, Infinity]) assert.throws(() => allowance(1, cap));
});

test('Claude uses final cumulative counts once and preserves the original byte stream', async () => {
  const data = start + frame('content_block_delta', { delta: { text: 'envíos 📦' } }) +
    delta({ ...usage, output_tokens: 4 }) + terminal + frame('message_stop');
  assert.deepEqual(await simulate('claude', data), { bytes: Buffer.from(data), connected: true, charge: expected });
});

test('a disconnect does not discard a fully framed charge or trigger another request', async () => {
  const data = start + terminal;
  assert.deepEqual(await simulate('claude', data, { disconnect: true }),
    { bytes: Buffer.from(data), connected: false, charge: expected });
});

test('Codex counts cached input once even on a metered length limit and rejects duplicate bills', async () => {
  const data = frame('response.incomplete', { response: { status: 'incomplete', usage: {
    input_tokens: 30, input_tokens_details: { cached_tokens: 13 }, cached_input_tokens: 13,
    output_tokens: 8, total_tokens: 38,
  } } });
  assert.deepEqual(await simulate('codex', data), {
    bytes: Buffer.from(data), connected: true, charge: { ...expected, cacheWrite: 0 },
  });
  assert.deepEqual(await simulate('codex', data + data), { failure: 'invalid-usage' });
});

test('provisional, nonterminal, inconsistent and malformed streams expose only a failure category', async () => {
  for (const [data, failure] of [
    [start, 'no-final'],
    [start + delta(usage), 'no-final'],
    [start + delta({ output_tokens: 8 }, 'tool_use'), 'invalid-usage'],
    [start + delta({ ...usage, total_tokens: 45 }, 'end_turn'), 'invalid-usage'],
    [start + terminal + terminal, 'invalid-usage'],
    [start + 'data: {"type":"private fragment', 'invalid-stream'],
    [Buffer.concat([Buffer.from(start), Buffer.from([0xff])]), 'invalid-stream'],
    [start + frame('error', { error: { message: 'Tool arguments are invalid JSON: private data' } }), 'tool-json'],
    [start + frame('error', { error: { message: 'private message' } }), 'provider-error'],
  ]) assert.deepEqual(await simulate('claude', data), { failure });
});

test('transport errors never expose a partial count, response or error text', async () => {
  for (const [error, failure] of [
    [Object.assign(new Error('private message'), { name: 'AbortError' }), 'timeout'],
    [new Error('Local model returned HTTP 503. private detail'), 'http'],
    [new Error('private transport detail'), 'transport'],
  ]) assert.deepEqual(await simulate('claude', start, { error }), { failure });
});
