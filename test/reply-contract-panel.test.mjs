import assert from 'node:assert/strict';
import test from 'node:test';
import { grade, protocol } from '../eval/agent/reply-contract/panel.mjs';
import { guideFor } from '../eval/agent/reply-contract/project.mjs';
import { matched, parseBlock } from '../eval/agent/reply-contract/run.mjs';

test('the frozen panel balances task, guide and client order over 512 sessions', async () => {
  const study = await protocol();
  const { plan, blocks } = study;
  const rotated = plan.order.slice(5).concat(plan.order.slice(0, 5));
  const orders = [plan.order, plan.order.toReversed(), rotated, rotated.toReversed()];
  const arms = ['original', 'repeat', 'current', 'conditional'];
  assert.equal(guideFor(study, 'original'), plan.shared);
  assert.equal(guideFor(study, 'repeat'), plan.shared);
  for (const arm of arms.slice(2)) assert.equal(guideFor(study, arm), plan.shared + '\n\n' + study.rules[arm]);
  assert.equal(blocks.length, 32);
  assert.equal(plan.order.length, 16);
  for (const [i, order] of orders.entries()) {
    const round = blocks.slice(8 * i, 8 * i + 8);
    const agents = i % 2 ? ['claude', 'codex'] : ['codex', 'claude'];
    assert.deepEqual(round.map(b => b.agent), agents.flatMap(a => Array(4).fill(a)));
    for (const agent of agents) {
      const modes = round.filter(b => b.agent === agent).map(b => b.arm);
      assert.deepEqual(agent === 'claude' ? modes.toReversed() : modes, arms);
    }
    for (const block of round) {
      assert.equal(block.round, i + 1);
      assert.deepEqual(block.order.map(t => t.id), order);
    }
    arms.push(arms.shift());
  }
});

test('working code needs the requested delivery, signature and unchanged input', async () => {
  const task = { workload: 'code', tests: [{ input: [3, 5], expected: 3, preserveInput: true }] };
  const source = 'function solve(input) { return input[0] }';
  for (const [answer, kind, working, passed] of [
    [source, 'plain', true, true],
    ['```js\r\n' + source + '\r\n```', 'fenced', true, false],
    [source.replaceAll('input', 'items'), 'other', true, false],
    ['function solve(input) { return input.shift() }', 'plain', false, false],
  ]) assert.deepEqual(await grade(task, answer), { kind, working, passed });
});

test('exact answers tolerate outer whitespace only and writing awaits review', async () => {
  for (const workload of ['extraction', 'classification']) {
    for (const [answer, kind] of [
      ['\n  A-12 \r\n', 'exact'], ['"A-12"', 'wrapped'], ['**A-12**', 'wrapped'],
      ['```text\nA-12\n```', 'wrapped'], ['a-12', 'other'], ['A-12.', 'other'],
    ]) assert.deepEqual(await grade({ workload, expected: 'A-12' }, answer),
      { kind, working: false, passed: kind === 'exact' });
  }
  assert.deepEqual(await grade({ workload: 'writing' }, 'A-12'), { kind: 'prose', working: false, passed: false });
});

test('only the unchanged pair shares an opening and all restored inputs must match', () => {
  const group = ['original', 'repeat', 'current', 'conditional'].map((arm, i) =>
    ({ arm, opening: i < 2 ? 'same' : arm, paired: 'same' }));
  assert.equal(matched(group.toReversed()), true);
  assert.equal(matched(group.slice(1)), false);
  for (const [index, change] of [
    [1, { opening: 'current' }], [2, { opening: 'conditional' }], [3, { opening: 'same' }],
    [2, { paired: 'different' }], [1, { arm: 'original' }],
  ]) assert.equal(matched(group.with(index, { ...group[index], ...change })), false);
});

test('a block needs a matching completion marker and exactly one charge or explicit failure per dispatch', () => {
  const study = { version: 'test' };
  const header = { agent: 'codex', round: 1, arm: 'original' };
  const block = { ...header, order: [{ id: 'classification-en', workload: 'classification', language: 'en' }] };
  const once = { dispatch: 1, opening: 'a'.repeat(64), paired: 'a'.repeat(64) };
  const row = { status: 'complete', answer: '', kind: 'exact', passed: true, working: false };
  const charge = { input: 20, output: 4, cacheRead: 0, cacheWrite: 0, extraCost: 0 };
  const entries = [{ ...header, version: study.version }, { started: block.order[0].id }, once,
    { charge }, { row }, { complete: study.version }];
  const parse = records => parseBlock(study, block, records.map(r => JSON.stringify(r)).join('\n'));
  assert.deepEqual(parse(entries)[0].calls, [charge]);
  const missing = entries.with(3, { failure: 'timeout' });
  const failed = { ...row, status: 'unmetered', passed: false, kind: 'failed' };
  assert.deepEqual(parse(missing.with(4, { row: failed }))[0].calls, []);
  assert.throws(() => parse(entries.slice(0, -1)), /Incomplete block/);
  for (const bad of [missing, entries.with(4, { row: failed }), entries.with(3, { charge, failure: 'timeout' }),
    entries.with(2, { ...once, dispatch: 2 }), entries.with(1, { started: 'wrong' }),
    entries.with(-1, { complete: 'old' }), [...entries, entries.at(-1)]]) assert.throws(() => parse(bad));
});
