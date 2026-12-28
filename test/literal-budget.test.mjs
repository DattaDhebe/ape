import test from 'node:test';
import assert from 'node:assert/strict';
import { shortReply, withBudget } from '../profiles/literal-budget.mjs';
import { result, retryable, protocol } from '../eval/agent/ceiling/run.mjs';

const contract = { labels: ['yes', 'no'] };
const body = {
  model: 'qwen3:4b-instruct', temperature: 0, stream: false, tools: [], max_output_tokens: 128,
  instructions: 'Keep identifiers.', input: [{ type: 'message', role: 'user', content: 'Do we have mail?' }],
};

test('a trusted application can cap only a plain, short, tool-free request', () => {
  const original = structuredClone(body);
  assert.deepEqual(withBudget(body, contract), { ...body, max_output_tokens: 16 });
  assert.deepEqual(body, original);
  for (const override of [{ temperature: 1 }, { model: 'other' }, { tools: [{}] }, { stream: true },
    { input: [] }, { tool_choice: 'none' }, { previous_response_id: 'abc' }, { max_output_tokens: 32 },
    { text: {} }, { response_format: {} }, { output_config: {} }]) {
    const other = { ...body, ...override };
    assert.equal(withBudget(other, contract), other);
  }
  for (const invalid of [null, {}, { labels: ['yes', 'yes'] }, { labels: ['x/y', 'z'] },
    { labels: ['yes', 'no'], prompt: 'yes' }, { labels: ['ninechars', 'no'] }, { labels: [, 'yes'] },
    { prefix: 'B-', digits: 5, absent: 'NONE' }, { prefix: 'B-', digits: 1, absent: 'no' }]) {
    assert.equal(withBudget(body, invalid), body);
  }
});

test('one retry depends on delivery and format alone, with no correct answer supplied', () => {
  const rule = { prefix: 'NV-', digits: 3, absent: 'NULL' };
  assert.equal(shortReply(rule)('NV-005').text, 'NV-005');
  for (const status of ['limit', 'invalid', 'exit']) {
    assert.equal(retryable(result(rule, { status, answer: '' })), status !== 'exit');
  }
  for (const answer of ['NV-005', 'NV-900', 'NULL', '**NV-010**']) {
    assert.equal(retryable(result(rule, { status: 'complete', answer })), false);
  }
  assert.equal(retryable(result(rule, { status: 'complete', answer: 'Use NV-005' })), true);
});

test('the language and client comparison reverses order across two rounds', async () => {
  const { items, blocks, plan } = await protocol();
  assert.equal(items.length, 18);
  assert.equal(blocks.length, 8);
  assert.equal(plan.uses, 200);
  for (const [i, block] of blocks.entries()) {
    assert.deepEqual(block.schedule, block.repeat === 1 ? items : items.toReversed());
    assert.equal(block.agent, blocks[i ^ 1].agent);
    assert.notEqual(block.arm, blocks[i ^ 1].arm);
    assert.notEqual(block.arm, blocks.find((other, j) => other.agent === block.agent && other.repeat !== block.repeat && j % 2 === i % 2).arm);
  }
});
