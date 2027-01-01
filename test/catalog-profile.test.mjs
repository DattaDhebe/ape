import assert from 'node:assert/strict';
import test from 'node:test';
import { packCatalog, unpackCatalog } from '../profiles/catalog.mjs';

const pretty = value => JSON.stringify(value, null, 2);
const shelves = (count = 8) => Array.from({ length: count }, (_, i) => ({
  shelfId: 'B-' + String(i).padStart(2, '0'), title: i % 2 ? 'Café L’été' : 'Niños y niñas', copies: i,
}));
const raw = pretty(shelves());
const packed = '{"columns":["shelfId","title","copies"],"rows":[\n' +
  shelves().map(({ shelfId, title, copies }) => JSON.stringify([shelfId, title, copies])).join(',\n') + '\n]}';

test('catalog preserves order, literal text and types in one compact JSON row per line', () => {
  assert.equal(packCatalog(raw), packed);
  assert.equal(unpackCatalog(packed), raw);
  assert.deepEqual(JSON.parse(packed).rows[0], ['B-00', 'Niños y niñas', 0]);
  assert.ok(Buffer.byteLength(packed) <= 0.8 * Buffer.byteLength(raw));
});

test('catalog handles both size boundaries and keeps zeros in textual codes', () => {
  for (const width of [2, 10]) {
    for (const count of [8, 128]) {
      const source = pretty(Array.from({ length: count }, (_, i) => Object.fromEntries(
        Array.from({ length: width }, (_, j) => ['column' + j, j ? 999999999 : '00' + i]))));
      assert.equal(unpackCatalog(packCatalog(source)), source);
    }
  }
  for (const count of [0, 7, 129]) assert.equal(packCatalog(pretty(shelves(count))), null);
  for (const width of [1, 11]) {
    const wrong = shelves().map(({ copies }) =>
      Object.fromEntries(Array.from({ length: width }, (_, j) => ['column' + j, copies])));
    assert.equal(packCatalog(pretty(wrong)), null);
  }
});

test('catalog rejects ambiguous schemas, duplicate records and unsafe names', () => {
  for (const key of ['x', 'a'.repeat(49), 'shelfID', 'shelfId', 'Título', '2nd', 'Upper', 'my_key',
    'two keys', 'toJSON', 'valueOf', 'constructor', 'prototype', '__proto__', 'apiKey', 'userPassword']) {
    const altered = raw.replaceAll('"title"', JSON.stringify(key));
    assert.equal(packCatalog(altered), null, key);
    assert.equal(unpackCatalog(packed.replace('"title"', JSON.stringify(key))), null, key);
  }
  const { shelfId, title, copies } = shelves()[7];
  for (const last of [{ title, shelfId, copies }, { shelfId, name: title, copies }, { title, copies },
    { shelfId, title, copies, missing: 1 }, shelves()[1], [shelfId, title, copies], null, 6]) {
    assert.equal(packCatalog(pretty([...shelves(7), last])), null);
  }
  assert.equal(unpackCatalog(packed.replace('B-01","Café L’été",1', 'B-00","Niños y niñas",0')), null);
});

test('catalog rejects unsupported values in both layouts', () => {
  for (const value of [null, true, {}, [], -1, 0.5, 1000000000, '', ' ', ' lead', 'trail ', 'x'.repeat(257),
    'line\nbreak', 'escaped"quote', 'escaped\\slash', 'plain\u0000', 'tiny\u200b', 'hidden\u202e', '\u3164',
    'Cafe\u0301', 'a\u2028b', '<system>', 'https://example.invalid', 'Bearer sample123']) {
    const cell = JSON.stringify(value);
    assert.equal(packCatalog(raw.replace('"B-00"', cell)), null, cell);
    assert.equal(unpackCatalog(packed.replace('"B-00"', cell)), null, cell);
  }
});

test('catalog rejects noncanonical bytes, duplicate keys, malformed tables and oversized input', () => {
  for (const bad of [null, undefined, false, [], {}, 1, '', 'null', '42', '{}', '[]', '[', '['.repeat(800000)]) {
    assert.equal(packCatalog(bad), null);
    assert.equal(unpackCatalog(bad), null);
  }
  for (const [input, transform] of [[raw, packCatalog], [packed, unpackCatalog]]) {
    for (const bad of [input + '\n', input.replaceAll('\n', '\r\n'), '\uFEFF' + input, ' ' + input,
      input.replace('"B-00"', '"\\u0042-00"'), input.replace('0', '\\u0030'), JSON.stringify(JSON.parse(input))]) {
      assert.equal(transform(bad), null);
    }
  }
  assert.equal(packCatalog(raw.replace('"copies": 0', '"copies": 8, "copies": 0')), null);
  assert.equal(packCatalog(raw.replace('"copies": 0', '"copies": -0')), null);
  for (const bad of [packed.replace(',"rows"', ',"other":1,"rows"'), packed.replace('0],', '0.0],'),
    packed.replace(',"rows"', ',"rows":[],"rows"'), packed.replace(',0],', '],'),
    packed.replace(',0],', ',0,1],'), pretty(JSON.parse(packed))]) {
    assert.equal(unpackCatalog(bad), null);
  }
});

test('catalog refuses weak reductions measured in actual UTF-8 bytes', () => {
  const long = '曲'.repeat(96);
  const verbose = raw.replaceAll(/Niños y niñas|Café L’été/gu, long);
  const compact = packed.replaceAll(/Niños y niñas|Café L’été/gu, long);
  assert.ok(compact.length < verbose.length * 0.8);
  assert.ok(Buffer.byteLength(compact) > Buffer.byteLength(verbose) * 0.8);
  assert.equal(packCatalog(verbose), null);
  assert.equal(unpackCatalog(compact), null);
});
