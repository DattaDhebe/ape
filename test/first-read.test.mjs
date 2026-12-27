import assert from 'node:assert/strict';
import test from 'node:test';
import { firstRead } from '../profiles/first-read.mjs';
import { select, requestRead } from '../eval/agent/first-read/dispatch.mjs';
import { protocol } from '../eval/agent/grounded/run.mjs';
import { targetFor } from '../eval/agent/listing/policy.mjs';

const path = 'src/fee.js';
const request = 'Fix src/fee.js so that negative balances receive no fee. Test the result.';
const file = { path, bytes: 124, whole: true };
const host = { approved: true, files: [file] };

test('a project can authorize only exact, bounded files for a first read', () => {
  for (const text of [request, 'Corrige src/fee.js y comprueba el resultado.',
    'Corrige le calcul dans `src/fee.js` et lance les tests.']) {
    assert.deepEqual(firstRead(text, host), { path });
  }
  for (const config of [undefined, { ...host, approved: false }, { ...host, files: [] },
    { ...host, files: [file, { ...file, path: 'src/FEE.js' }] },
    ...[0, -1, 1.5, 4097, null].map(bytes => ({ ...host, files: [{ ...file, bytes }] })),
    { ...host, files: [{ ...file, whole: false }] }]) {
    assert.equal(firstRead(request, config), null);
  }
});

test('empty or ambiguous tasks keep the original first turn', () => {
  for (const text of [undefined, null, '', request + ' Compare old.js.', 'Translate this sentence. ' + request,
    'Read only the first 10 lines of src/fee.js.', 'Wait for permission. ' + request,
    'Do not open src/fee.js. Fix the bug.', 'Ne lis pas src/fee.js. Corrige le calcul.',
    'No leas src/fee.js. Corrige el error.', 'Read src/fee.js from yesterday.',
    'Fix ./src/fee.js', 'Fix x/src/fee.js', 'Fix ../src/fee.js', 'Fix src/FEE.js', 'Read src/fee.js:6',
    'Read src/fee.js.bak', 'Read src/fee.js\u202e', 'Read `src/fee.js', 'Read src/fee.js and src/fee.js.']) {
    assert.equal(firstRead(text, host), null, String(text));
  }
});

test('development comparison selects only the six explicit project requests', async () => {
  const { items } = await protocol();
  let selected = 0;
  for (const item of items) {
    const name = targetFor(item);
    const choice = select(item.request, item.files);
    if (choice) selected++;
    assert.deepEqual(choice, name && item.request.includes(name) ? { path: name } : null);
  }
  assert.equal(selected, 6);
});

test('a local decision contains one approved tool, no file text and zero provider usage', () => {
  for (const agent of ['codex', 'claude']) {
    const chunks = [];
    requestRead({ writeHead() {}, write: s => chunks.push(s), end() {} }, agent, { path });
    const events = chunks.map(s => JSON.parse(s.split('data: ')[1]));
    const combined = chunks.join('');
    assert.match(combined, /read_file/);
    assert.ok(combined.includes(path));
    assert.doesNotMatch(combined, /negative balances|write_file/);
    const usage = events.flatMap(e => [e.usage, e.response?.usage, e.message?.usage]).filter(Boolean);
    assert.ok(usage.length);
    for (const u of usage) {
      for (const key of ['input_tokens', 'output_tokens', 'total_tokens']) assert.equal(u[key] ?? 0, 0);
    }
  }
});
