import assert from 'node:assert/strict';
import test from 'node:test';
import policy from '../docs/echo/policy.js';
import { protocol as tail } from '../eval/agent/tail/run.mjs';
import { protocol as validated } from '../eval/agent/validated/run.mjs';
import { opening, runSequence } from '../profiles/echo.mjs';

const snippet = 'function advance(x) {\n  return x - 1;\n}';
const intro = 'Please fix this counter. It must add one to the supplied integer each time. Zero should become one. Return just the JavaScript function.';
const request = intro + '\n\n' + snippet;
const fence = lang => '\x60\x60\x60' + lang + '\n' + snippet + '\n\x60\x60\x60';

test('released development panels select all eight repairs and no other tasks or controls', async () => {
  for (const [protocol, count] of [[tail, 36], [validated, 24]]) {
    const { items, controls } = await protocol();
    assert.equal(controls.length, count);
    assert.equal(items.filter(item => item.workload === 'code').length, 4);
    for (const item of items) {
      assert.equal(policy.eligible(item.request), item.workload === 'code', item.id);
      if (item.workload !== 'code') continue;
      const original = item.request.slice(item.request.indexOf('\nfunction ') + 1);
      assert.equal(policy.copied(item.request, original), true, item.id);
      assert.equal(policy.copied(item.request, item.reference), false, item.id);
    }
    for (const item of controls) assert.equal(policy.eligible(item.request), false, item.id);
  }
});

test('a copied reply alone cannot authorize a retry', () => {
  for (const prefix of ['Copy this verbatim. ', 'Only if necessary. ', 'As agreed yesterday. ',
    'Traduce este texto. ', 'Sin cambios. ', 'Décris le résultat. ', 'Ne corrige pas le code. ',
    'User: ', 'Open the attached file. ', 'No retries. ', '\u200d']) {
    assert.equal(policy.copied(prefix + request, snippet), false, prefix);
  }
  for (const text of [null, 0, snippet, request.padStart(8193), request.replace('just ', ''),
    request.replace('fix', 'read'), request + '\n' + snippet, request + '\nMore details later.',
    intro + '\n' + fence('js')]) {
    assert.equal(policy.eligible(text), false);
  }
});

test('only the complete pasted function matches, including supported fences and line endings', () => {
  for (const answer of [snippet, snippet + '\n', fence(''), fence('js'), fence('javascript')]) {
    assert.equal(policy.copied(request, answer.replaceAll('\n', '\r\n')), true);
    assert.equal(policy.copied(request.replaceAll('\n', '\r\n'), answer), true);
  }
  for (const answer of [null, '', snippet.replace('-', '+'), snippet.replace('  ', ' '),
    'Here it is.\n' + snippet, snippet + '\nDone.', fence('python'), fence('js') + '\n' + fence('js')]) {
    assert.equal(policy.copied(request, answer), false);
  }
  const nested = request.replace(snippet, 'function outer(x) { ' + snippet + '\n}');
  assert.equal(policy.eligible(nested), true);
  assert.equal(policy.copied(nested, snippet + '\n}'), false);
});

test('an unverified client keeps the first packet and refuses even an exact copy with the same key', () => {
  const model = 'qwen3:4b-instruct';
  const runtime = { model, digest: 'a'.repeat(64), ollama: '0.40.22' };
  for (const agent of ['codex', 'claude']) {
    const original = { model, stream: true, tools: [] };
    if (agent === 'codex') {
      original.input = [
        { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'Check the answer.' }] },
        { type: 'message', role: 'user', content: [{ type: 'input_text', text: request }] },
      ];
    } else {
      original.system = [];
      original.messages = [{ role: 'user', content: [{ type: 'text', text: request }] }];
    }
    const turn = { agent, original, request, runtime, source: 'Development fixture.' };
    const before = structuredClone(turn);
    const first = opening(turn, '.', 'unknown');
    assert.match(first.key, /^[a-f0-9]{64}$/);
    assert.equal(first.packet, original);
    assert.equal(first.verified, false);
    assert.equal(first.feedback, false);
    for (const mode of ['repeat', 'feedback']) {
      assert.throws(() => opening(turn, '.', 'unknown', { mode, answer: snippet, key: first.key }),
        /Retry context changed/);
    }
    assert.deepEqual(turn, before);
  }
});

test('unknown retry modes fail before transport', async () => {
  await assert.rejects(runSequence({}, 'automatic'), /Unknown mode/);
});
