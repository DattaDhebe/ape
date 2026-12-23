import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { execute, postLocal } from '../eval/agent/grounded/transport.mjs';
import { prepare, candidate } from '../eval/agent/grounded/prepare.mjs';
import { guidance, names, rule } from '../eval/agent/workspace/client.mjs';

const item = { request: 'Find the current daily schedule in the handbook.', id: 'test' };
const model = 'local';
const packet = guide => ({
  model, stream: true, tools: names.map(n => ({ name: 'mcp__repo__' + n })),
  messages: [{ role: 'user', content: [
    { type: 'text', text: guidance + (guide ? '\n\n' + guide : '') },
    { type: 'text', text: item.request },
  ] }],
});
const prepareOpening = (arm, body) => prepare('claude', arm, item, body, 0);

test('guide comparison ignores only the declared paragraph, never changing the metered body', () => {
  const original = prepareOpening('baseline', packet());
  for (const [arm, text] of [['counts', rule], ['optimized', candidate]]) {
    const input = packet(text);
    const { paired, body, hash } = prepareOpening(arm, input);
    assert.equal(paired, original.paired);
    assert.equal(hash, original.hash);
    assert.deepEqual(body.messages, packet(text).messages);
    assert.throws(() => prepareOpening(arm, packet(text + '\n' + text)));
    assert.throws(() => prepareOpening(arm, packet()));
    const extra = packet(text);
    extra.messages[0].content[0].text += ' More project instructions.';
    assert.notEqual(prepareOpening(arm, extra).paired, original.paired);
  }
  assert.throws(() => prepareOpening('counts', packet(candidate)));
  assert.throws(() => prepareOpening('baseline', packet(candidate)));
});

async function provider(t, respond) {
  const server = createServer((request, response) => {
    request.resume();
    respond(response);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  return 'http://127.0.0.1:' + server.address().port;
}

test('one deadline cancels both a delayed header and a stalled body without following redirects', async t => {
  for (const headers of [false, true]) {
    const controller = new AbortController();
    const endpoint = await provider(t, res => {
      if (headers) res.write('partial');
      else controller.abort();
    });
    let seen = false;
    await assert.rejects(postLocal(endpoint, '/v1/responses', {}, controller.signal, () => {
      seen = true;
      controller.abort();
    }));
    assert.equal(seen, headers);
  }
  let attempts = 0;
  const endpoint = await provider(t, res => {
    attempts++;
    res.writeHead(302, { location: '/v1/messages' }).end();
  });
  await assert.rejects(postLocal(endpoint, '/v1/responses', {}), /HTTP 302/);
  await assert.rejects(postLocal(endpoint, '/other', {}), /local provider/);
  assert.equal(attempts, 1);
});

for (const overlap of [true, false]) {
  test('charge a native retry only once and fail delivery, overlap = ' + overlap, { timeout: 10000 }, async t => {
    const active = Promise.withResolvers();
    let modelCalls = 0;
    const endpoint = await provider(t, res => {
      modelCalls++;
      const complete = () => res.end(JSON.stringify({ type: 'message', stop_reason: 'end_turn',
        usage: { input_tokens: 37, output_tokens: 4 } }));
      active.resolve(complete);
      if (!overlap || modelCalls > 1) complete();
    });
    const charges = [];
    const input = packet(candidate);
    const plan = { runtime: { model }, limit: 8, context: 24576, output: 2048,
      toolHashes: { claude: prepareOpening('optimized', input).hash } };
    const open = async (_, work) => {
      const result = await work(async url => {
        const send = () => fetch(url + '/v1/messages', { method: 'POST', body: JSON.stringify(input) });
        const first = send();
        const release = await active.promise;
        if (!overlap) assert.equal((await first).status, 200);
        const second = await send();
        if (overlap) release();
        assert.equal(second.status, 403);
        assert.equal((await first).status, overlap ? 403 : 200);
        return { ok: false, stdout: '' };
      }, () => {});
      return { result, tools: [] };
    };
    const trial = await execute({ open, endpoint, agent: 'claude', arm: 'optimized', item, plan,
      onCharge: usage => charges.push(usage), firstInput() {} });
    assert.equal(modelCalls, 1);
    assert.deepEqual(charges, [{ input: 37, output: 4, cacheRead: 0, cacheWrite: 0, extraCost: 0 }]);
    assert.deepEqual(trial.calls, charges);
    assert.equal(trial.status, 'exit');
  });
}
