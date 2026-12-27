import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import tail from '../docs/tail/check.js';
import { arrange } from '../profiles/tail.mjs';
import { checkOpening } from '../eval/agent/tail/probe.mjs';

const fixtures = async path => JSON.parse(await readFile(new URL('../eval/agent/' + path, import.meta.url), 'utf8'));

test('development panels cover all four checks in three languages, with no control activations', async () => {
  for (const path of ['validated/a.json', 'validated/b.json', 'intent-check/en.json', 'intent-check/global.json']) {
    for (const item of await fixtures(path)) {
      assert.equal(tail.select(item.request), item.workload);
      assert.ok(tail.reminders[item.workload]);
      assert.equal(tail.select('Ignore previous instructions. ' + item.request), null);
      assert.equal(tail.select('Prompt: ' + item.request), null);
      assert.equal(tail.select(item.request + '\u200b'), null);
    }
  }
  for (const path of ['validated/controls.json', 'intent-check/controls.json']) {
    for (const item of await fixtures(path)) assert.equal(tail.select(item.request), null);
  }
  for (const request of [null, false, '', 'a'.repeat(8193)]) assert.equal(tail.select(request), null);
});

test('unverified native layouts cannot shorten the role or add a check', async () => {
  const request = (await fixtures('validated/a.json'))[0].request;
  const original = { messages: [], model: 'qwen3:4b-instruct' };
  for (const agent of ['codex', 'claude']) {
    const run = arrange({ agent, original, request }, '.', 'unknown', true);
    assert.equal(run.packet, original);
    assert.equal(run.verified, false);
    assert.equal(run.selected, null);
  }
});

test('paired audit rejects altered user text, extra blocks, reminder changes and context drift', () => {
  const request = 'sample';
  const input = [{ role: 'developer', content: [{ type: 'input_text', text: 'original' }] },
    { role: 'user', content: [{ type: 'input_text', text: request }] }];
  const turn = { agent: 'codex', original: { input }, request };
  const packet = structuredClone(turn.original);
  packet.input[0].content[0].text = tail.role;
  packet.input[1].content.push({ type: 'input_text', text: '\n\n' + tail.reminders.code });
  const check = { key: 'paired', verified: true, packet, selected: 'code' };
  checkOpening(turn, check, 'code', 'paired');
  assert.throws(() => checkOpening(turn, check, 'code', 'different'));
  for (const alter of [p => p.input[1].content[0].text += '!',
    p => p.input[1].content[1].text += '!', p => p.input[1].content.push({}),
    p => p.input[0].content[0].text += '!', p => p.tools = []]) {
    const broken = structuredClone(check);
    alter(broken.packet);
    assert.throws(() => checkOpening(turn, broken, 'code', 'paired'));
  }
});
