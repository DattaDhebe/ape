import test from 'node:test';
import assert from 'node:assert/strict';
import { compactRows, restoreRows, maxBytes } from '../docs/rows/codec.mjs';
import { attachment, pairedDigest, delivery } from '../eval/agent/rows/attachment.mjs';
import { verifiedFix } from '../eval/agent/rows/report.mjs';

const data = Array.from({ length: 15 }, (_, i) => ({
  id: '00' + i, costPerRequest: 0.25, active: !!(i % 2), description: i ? '世界\n"test"\\' : null,
}));
const raw = JSON.stringify(data);

test('data-only attachment recovers exact UTF-8 across all supported layouts', () => {
  for (const indent of [0, 2, 4, '\t']) for (const eol of ['\n', '\r\n']) for (const end of ['', eol]) {
    const source = JSON.stringify(data, null, indent).replaceAll('\n', eol) + end;
    const short = compactRows(source);
    assert.ok(Buffer.byteLength(short) < Buffer.byteLength(source));
    assert.deepEqual(JSON.parse(short).rows, data.map(Object.values));
    assert.equal(restoreRows(short), source);
    assert.equal(compactRows(short), short);
  }
});

test('unsupported, malformed or lossy data and short arrays pass through unchanged', () => {
  for (const text of ['[{"a":1},{"a":1}]', 'note ' + raw, raw + '\n\n', '{', 'null', '[]', '["id"]',
    '\ufeff' + raw, '[' + ' '.repeat(maxBytes) + ']', raw.replace('"id"', '"id":1,"id"'),
    raw.replace('0.25', '-0'), raw.replace('0.25', '1.0'), raw.replace('0.25', '5e999'),
    raw.replace('0.25', '9007199254740992'), raw.replace('0.25', '"\\ud800"'),
    raw.replace('0.25', '[0.25]'), raw.replace('0.25', '{"c":1}'), raw.replace('id', 'name'),
    raw.replace('"id":"000","costPerRequest":0.25', '"costPerRequest":0.25,"id":"000"'),
    ...['__proto__', 'constructor', 'prototype', 'a\nb', '1'].map(k => raw.replaceAll('"id"', JSON.stringify(k)))]) {
    assert.equal(compactRows(text), text);
  }
});

test('restore rejects ambiguous envelopes, ragged tables and expansion beyond the limit', () => {
  const packed = compactRows(raw);
  const table = JSON.parse(packed);
  const patch = extra => JSON.stringify({ ...table, ...extra });
  for (const text of [null, raw, '[]', '', packed + '\n', patch({ other: 1 }), patch({ rows: [[0], [0]] }),
    patch({ columns: ['id', 'id', 'id', 'id'] }), patch({ ape: [2, 'none', '\n', false] }),
    patch({ columns: ['x'.repeat(64)], rows: Array(5000).fill([1]) })]) {
    assert.equal(restoreRows(text), null);
  }
});

test('client comparison only normalizes the attachment and keeps user and project instructions', () => {
  const original = attachment({ request: 'Keep both lines\nand punctuation!', data }, true);
  const shorter = delivery(original, 'optimized');
  assert.equal(delivery(original, 'baseline').request, original.request);
  assert.ok(shorter.request.startsWith(original.prefix));
  const body = (request, system = 'abc') => ({ system, messages: [{ role: 'user', content: [{ text: request }] }] });
  const baseline = pairedDigest('claude', body(original.request), original);
  const packet = body(shorter.request);
  assert.equal(pairedDigest('claude', packet, shorter), baseline);
  assert.equal(packet.messages[0].content[0].text, shorter.request);
  assert.notEqual(pairedDigest('claude', body(shorter.request, 'def'), shorter), baseline);
  assert.throws(() => pairedDigest('claude', body('prefix' + shorter.request), shorter));
  assert.throws(() => delivery(original, 'other'));
});

test('repairs require an executable file and a received passing report after the final save', () => {
  const save = { tool: 'write_file', ok: true };
  const check = { tool: 'check', received: true, ok: true };
  for (const tools of [[check], [save], [check, save], [save, check, save],
    [save, { ...check, received: false }], [save, { ...check, ok: false }]]) {
    assert.equal(verifiedFix({ executable: true, tools }), false);
  }
  assert.equal(verifiedFix({ executable: true, tools: [save, check] }), true);
  assert.equal(verifiedFix({ executable: false, tools: [save, check] }), false);
});
