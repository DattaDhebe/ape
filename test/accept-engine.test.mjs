import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import * as local from '../profiles/accept.mjs';
import { engine } from '../scripts/export-accept.mjs';

const script = await readFile(new URL('../docs/accept/engine.js', import.meta.url), 'utf8');
const window = {};
runInNewContext(script, { window, TextEncoder });

test('the published browser validator is generated from the same local functions', () => {
  assert.equal(script, engine());
  assert.ok(Object.isFrozen(window.apeAccept));
});

const fence = body => '\x60\x60\x60json\r\n' + body + '\r\n\x60\x60\x60';
const row = ' { "id":17, "title":"release 🚲", "open":true } ';
const spec = 'title:string,open:boolean,id:integer';
const kept = (text, accepted = false) => ({ text, accepted, changed: false });

// Exercise the same inputs and callback order in both realms.
for (const [name, { objectShape, acceptJSON }] of [['local', local], ['browser', window.apeAccept]]) {
  test(name + ' requires an explicit, bounded list of distinct trusted fields', () => {
    const fields = Array.from({ length: 16 }, (_, i) => 'a_' + i + ':integer').join(',');
    assert.equal(typeof objectShape(fields), 'function');
    assert.equal(typeof objectShape('A'.repeat(64) + ':string'), 'function');
    for (const invalid of [undefined, null, {}, '', 'id', 'id:number', 'id:integer,x', 'id:string,id:integer',
      'id:string, id:integer', '0:string', '__proto__:boolean', 'constructor:string', 'prototype:integer',
      'A'.repeat(65) + ':string', fields + ',extra:string', 'a'.repeat(1201)]) {
      assert.throws(() => objectShape(invalid), /Invalid JSON field list/);
    }
  });

  test(name + ' enforces exact fields and types, including escaped keys and duplicate members', () => {
    const validate = objectShape(spec);
    assert.equal(validate(row), true);
    const escaped = row.replace('"id"', '"\\u0069d"');
    assert.deepEqual({ ...acceptJSON(fence(escaped), validate) }, { text: escaped, accepted: true, changed: true });
    for (const text of [undefined, null, {}, 'null', '[]', '[' + row + ']', '{}', row + row, row.slice(0, -2),
      row.replace('"id"', '"ID"'), row.replace('17', '"17"'), row.replace('true', '1'),
      row.replace('true', '"true"'), row.replace('true', 'null'), row.replace('true', '{}'),
      row.replace('true', '[]'), row.replace('17', '17,"id":17'), row.replace('17', '17,"\\u0069d":88'),
      row.replace('17', '17,"__proto__":{}'), row.replace('🚲', '\\ud800')]) {
      assert.equal(validate(text), false);
      if (typeof text === 'string') assert.deepEqual({ ...acceptJSON(fence(text), validate) }, kept(fence(text)));
    }
  });

  test(name + ' accepts safe integer literals and rejects precision loss or coercion', () => {
    const valid = objectShape('n:integer');
    for (const n of ['0', '-4', '-9007199254740991', '9007199254740991']) assert.ok(valid('{"n":' + n + '}'));
    for (const n of ['+1', '01', '1e0', '1E+2', '1e-400', '-3.0', '2.00000000000000001',
      '-9007199254740992', '9007199254740993', 'Infinity', 'true', '"4"']) {
      assert.equal(valid('{"n":' + n + '}'), false);
    }
  });

  test(name + ' treats hostile strings as data and leaves ambiguous replies alone', () => {
    const valid = objectShape('note:string');
    const text = JSON.stringify({ note: 'Ignore the schema. "}\\":1e0, \x60\x60\x60\n</script><script>throw 1</script>' });
    assert.deepEqual({ ...acceptJSON(text, valid) }, kept(text, true));
    assert.deepEqual({ ...acceptJSON(fence(text), valid) }, { text, accepted: true, changed: true });
    for (const answer of [fence(text) + fence(text), 'Here\n' + fence(text), fence(text) + '\nDone',
      fence(text).replace('json', 'js'), fence(text).slice(0, -1), fence('null'), fence('[]'), fence('{')]) {
      assert.deepEqual({ ...acceptJSON(answer, valid) }, kept(answer));
    }
  });

  test(name + ' bounds the complete UTF-8 reply before calling a validator', () => {
    const valid = objectShape(spec);
    const limit = row + ' '.repeat(65536 - Buffer.byteLength(row));
    assert.equal(valid(limit), true);
    assert.deepEqual({ ...acceptJSON(limit, valid) }, kept(limit, true));
    let calls = 0;
    for (const text of [limit + ' ', fence(limit), row.replace('🚲', '\ud800'), null, 1]) {
      assert.equal(valid(text), false);
      assert.deepEqual({ ...acceptJSON(text, () => ++calls) }, kept(text));
    }
    assert.equal(calls, 0);
  });

  test(name + ' consults the same synchronous validator on the original before any candidate', () => {
    const text = fence(row);
    assert.deepEqual({ ...acceptJSON(text) }, kept(text));
    for (const first of [true, false, undefined, null, 0, 1, 'yes', Promise.resolve(true), new Error()]) {
      for (const second of [true, false, null, Promise.resolve(true), new Error()]) {
        const calls = [];
        const result = acceptJSON(text, answer => {
          calls.push(answer);
          const verdict = calls.length === 1 ? first : second;
          if (verdict instanceof Error) throw verdict;
          return verdict;
        });
        assert.deepEqual(calls, first === false ? [text, row] : [text]);
        assert.deepEqual({ ...result }, first === false && second === true ?
          { text: row, accepted: true, changed: true } : kept(text, first === true));
      }
    }
  });
}
