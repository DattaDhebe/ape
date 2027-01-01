import test from 'node:test';
import assert from 'node:assert/strict';
import { restore } from '../eval/agent/hook-delivery/transport.mjs';
import { protocol } from '../eval/agent/hook-delivery/run.mjs';
import { fact } from '../eval/agent/row-hook/client.mjs';

const study = await protocol();
const item = study.tasks.find(t => t.id === 'en-1');
const message = (role, text) => ({ role, type: 'message', content: [{ type: 'input_text', text }] });

function fixture() {
  const question = message('user', item.request), record = fact(item);
  const prefix = message('user', 'project instructions');
  const after = { type: 'function_call', name: 'mcp__repo__list_files' };
  const packet = { input: [prefix, question, { ...message('developer', record), id: 'opaque' }, after] };
  const adapted = { input: [prefix, message('user', record), question, after], tools: ['same'] };
  return { packet, adapted };
}

test('the installed view preserves the exact original field message after the question', () => {
  const { packet, adapted } = fixture();
  const copy = structuredClone({ packet, adapted });
  const body = restore(adapted, packet, item);
  assert.deepEqual(body.input, packet.input);
  assert.notEqual(body.input[2], packet.input[2]);
  assert.deepEqual(body.tools, adapted.tools);
  assert.deepEqual({ packet, adapted }, copy);
});

test('do not attach a field from an unexpected role, different value, altered query or unsupported task', () => {
  for (const mutate of [
    ({ packet }) => { packet.input[2].role = 'system'; },
    ({ packet }) => { packet.input[2].content[0].text += ' unwanted'; },
    ({ packet }) => { packet.input[2].content.push({ text: 'other' }); },
    ({ adapted }) => { adapted.input[1].role = 'developer'; },
    ({ adapted }) => { adapted.input[2].content[0].text += ' changed'; },
    ({ adapted }) => { adapted.input.splice(1, 1); },
  ]) {
    const pair = fixture();
    mutate(pair);
    assert.throws(() => restore(pair.adapted, pair.packet, item));
  }
  const { packet, adapted } = fixture();
  assert.throws(() => restore(adapted, packet, study.tasks.find(t => t.id === 'es-1')));
});

test('the delivery replication preserves the complete workload, client order reversal and separate adapter', () => {
  const blocks = study.blocks;
  const names = bs => bs.map(b => b.agent + '/' + b.arm);
  assert.deepEqual(names(blocks.slice(0, 5)), ['codex/baseline', 'codex/optimized', 'codex/adapter',
    'claude/optimized', 'claude/baseline']);
  assert.deepEqual(names(blocks.slice(0, 5)), names(blocks.slice(5).reverse()));
  assert.equal(blocks.flatMap(b => b.schedule).length, 180);
  for (const b of blocks) assert.deepEqual(b.schedule, b.round === 1 ? study.tasks : study.tasks.toReversed());
});
