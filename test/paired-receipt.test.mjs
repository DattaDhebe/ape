import assert from 'node:assert/strict';
import test from 'node:test';
import { sha256 } from '../eval/run.mjs';
import { receipts } from '../eval/agent/paired/receipt.mjs';

const write = 'mcp__repo__write_file';
const check = 'mcp__repo__check';
const save = { tool: 'write_file', ok: true, bytes: 6 };
const both = 'Before\n1 failed\nSaved.\nAfter\n8 passed';
const after = 'Saved.\nAfter\n8 passed';
const report = (text, via) => ({
  tool: 'check', ok: via === 'after', bytes: 20, passes: via === 'after' ? 8 : 7,
  digest: sha256(text), ...(via && { via }),
});
const pair = [report(both, 'before'), save, report(both, 'after')];
const single = [save, report(after, 'after')];
const flags = (log, actions) => log.mark(actions).map(a => a.received);

for (const agent of ['codex', 'claude']) {
  const codex = agent === 'codex';
  const body = (...items) => codex ? { input: items } : { messages: items };
  const call = (id, name = write) => codex ? { type: 'function_call', name, call_id: id } :
    { role: 'assistant', content: [{ type: 'tool_use', name, id }] };
  const result = (id, text) => codex ? { type: 'function_call_output', call_id: id, output: text } :
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text }] };

  test(agent + ' credits the complete write result once for one or two reports', () => {
    const log = receipts(agent);
    const text = codex ? 'Wall time: 1.2 seconds\nOutput:\n' + both + '\n' : [{ type: 'text', text: both + '\n' }];
    const packet = body(call('a'), result('a', text), call('b'), result('b', ' ' + after));
    log.observe(packet);
    log.observe(packet);
    const actions = [...pair, ...single, { tool: 'check', ok: false, bytes: 1 }];
    const marked = log.mark(actions);
    assert.deepEqual(marked.map(a => a.received), [true, undefined, true, undefined, true, undefined]);
    assert.deepEqual(marked.map(({ received, ...a }) => a), actions.map(({ digest, ...a }) => a));
    assert.deepEqual(flags(log, pair.concat(pair)), [false, undefined, false, false, undefined, false]);
    log.observe(body(call('c'), result('c', both)));
    assert.deepEqual(flags(log, pair.concat(pair)), [true, undefined, true, true, undefined, true]);
    assert.deepEqual(flags(log, pair), [false, undefined, false]);
  });

  test(agent + ' ignores partial results, missing calls, mismatched IDs, quotes and other tools', () => {
    const log = receipts(agent);
    const quoted = { role: 'user', content: JSON.stringify(body(call('q'), result('q', both))) };
    log.observe(body(quoted, result('missing', both), call('a'), result('b', both),
      call('c', 'mcp__repo__read_file'), result('c', both), call('d', write + '_copy'), result('d', both),
      call('e'), result('e', '8 passed'), call('f'), result('f', [{ type: 'text', text: both }, { type: 'text', text: '' }])));
    log.observe(body(result('a', both)));
    assert.deepEqual(flags(log, pair), [false, undefined, false]);
    assert.deepEqual(flags(log, [pair[0]]), [false]);
    log.observe(body(call('a'), result('a', both)));
    assert.deepEqual(flags(log, pair), [true, undefined, true]);
  });

  test(agent + ' separates identical manual and automatic results by tool name', () => {
    const log = receipts(agent);
    const manual = report(both);
    const actions = [manual, ...pair];
    log.observe(body(call('a', check), result('a', both)));
    assert.deepEqual(flags(log, actions), [true, false, undefined, false]);
    assert.deepEqual(flags(log, [manual, manual]), [false, false]);
    log.observe(body(call('b'), result('b', both)));
    assert.deepEqual(flags(log, actions), [true, true, undefined, true]);
    const other = receipts(agent);
    other.observe(body(call('c'), result('c', both)));
    assert.deepEqual(flags(other, actions), [false, true, undefined, true]);
  });

  test(agent + ' rejects ambiguous IDs and changed responses across requests', () => {
    const log = receipts(agent);
    assert.throws(() => log.observe(body(call('a'), call('a', check))), /Ambiguous/);
    assert.throws(() => log.observe(body(call(' '))), /Ambiguous/);
    log.observe(body(call('a'), result('a', both)));
    assert.throws(() => log.observe(body(call('a'), result('a', after))), /changed/);
    assert.throws(() => log.observe(body(call('a', check), result('a', both))), /changed/);
  });
}
