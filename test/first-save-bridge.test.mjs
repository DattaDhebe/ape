import assert from 'node:assert/strict';
import test from 'node:test';
import { bridge } from '../eval/agent/first-save/bridge.mjs';

const send = (url, payload) => fetch(url + '/v1/responses', { method: 'POST',
  headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });

test('a client fallback to another model or protocol never reaches inference', async () => {
  const valid = { model: 'local', stream: true };
  for (const invalid of [{ ...valid, stream: false }, { ...valid, model: 'other' }]) {
    let forwarded = 0;
    const result = await bridge({
      agent: 'codex', model: 'local', limit: 8,
      async run(url) {
        assert.equal((await send(url, valid)).status, 200);
        assert.equal((await send(url, invalid)).status, 400);
        assert.equal((await send(url, valid)).status, 400);
        return { ok: true };
      },
    }, async ({ res }) => {
      forwarded++;
      res.end('done');
    });
    assert.equal(forwarded, 1);
    assert.equal(result.count, 1);
    assert.equal(result.rejected, 2);
    assert.equal(result.refused, true);
  }
});

test('failed provider responses still count against the limit and local refusals stay separate', async () => {
  let forwarded = 0;
  const result = await bridge({
    agent: 'codex', model: 'local', limit: 2,
    async run(url) {
      for (let i = 0; i < 3; i++) assert.equal((await send(url, { model: 'local', stream: true })).status, 400);
      return { ok: false };
    },
  }, async ({ index, reject }) => {
    if (!index) forwarded++;
    reject(index === 0);
  });
  assert.equal(forwarded, 1);
  assert.equal(result.rejected, 2);
  assert.equal(result.count, 2);
  assert.equal(result.capped, true);
});
