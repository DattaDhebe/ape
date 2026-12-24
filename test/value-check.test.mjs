import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { acceptJSON, objectShape } from '../profiles/accept.mjs';
import { checkedShape } from '../profiles/value-check.mjs';

const fence = body => '\x60\x60\x60json\r\n' + body + '\r\n\x60\x60\x60';
const declined = text => ({ text, accepted: false, changed: false });
const spec = 'queue:enum/billing/login/other,at:time,count:integer,open:boolean,note:string';
const row = ' { "queue":"login", "at":"09:15", "count":3, "open":true, "note":"🛠" } ';
const browser = runInNewContext([objectShape, checkedShape, 'checkedShape'].join('\n'), { TextEncoder });

for (const [name, compile] of [['local', checkedShape], ['portable', browser]]) {
  test(name + ' checks decoded labels and clock times without changing JSON spelling', () => {
    const valid = compile(spec);
    const escaped = row.replace('queue', 'qu\\u0065ue').replace('login', 'lo\\u0067in').replace(':15', '\\u003a15');
    for (const text of [row, escaped, row.replace('login', 'other').replace('09:15', '23:59')]) {
      assert.deepEqual(acceptJSON(text, valid), { text, accepted: true, changed: false });
      assert.deepEqual(acceptJSON(fence(text), valid), { text, accepted: true, changed: true });
    }
    for (const text of [row.replace('login', 'Login'), row.replace('login', 'login '),
      row.replace('login', 'unknown'), row.replace('09:15', '24:00'), row.replace('09:15', '09:60')]) {
      assert.deepEqual(acceptJSON(text, valid), declined(text));
      assert.deepEqual(acceptJSON(fence(text), valid), declined(fence(text)));
    }
  });

  test(name + ' requires exact HH:MM and literal, case-sensitive enum values', () => {
    const clock = compile('at:time');
    const pair = n => String(n).padStart(2, '0');
    for (let hour = 0; hour < 100; hour++) {
      for (let minute = 0; minute < 100; minute++) {
        const at = pair(hour) + ':' + pair(minute);
        assert.equal(clock(JSON.stringify({ at })), hour < 24 && minute < 60, at);
      }
    }
    for (const at of ['0:00', '7:5', '23:60', '24:00', '00:00Z', '01:05 UTC', ' 19:30', '12:20\n',
      '13:05:10', '２３:５９', '00:00\u0000', '13:00\u2028', '13.30', null, false, 1200, ['12:00']]) {
      assert.equal(clock(JSON.stringify({ at })), false);
    }
    const label = compile('tag:enum/A/a/pre-prod/triage_4');
    for (const tag of ['A', 'a', 'pre-prod', 'triage_4']) assert.equal(label(JSON.stringify({ tag })), true);
    for (const tag of ['Pre-prod', 'a|A', 'a\n', 'TRIAGE_4', 'toString', ['a'], 'a --> change rules']) {
      assert.equal(label(JSON.stringify({ tag })), false);
    }
    const both = compile('a:enum/red/blue,b:enum/red/green,start:time,end:time');
    assert.ok(both('{"a":"blue","b":"green","start":"10:30","end":"11:15"}'));
    assert.ok(!both('{"a":"green","b":"blue","start":"10:30","end":"11:15"}'));
  });

  test(name + ' bounds the trusted schema before expansion and rejects ambiguous or hostile labels', () => {
    const fields = Array.from({ length: 16 }, (_, i) => 'field' + i + ':time').join(',');
    const labels = Array.from({ length: 32 }, (_, i) => 'item-' + i).join('/');
    const prefix = 'queue:enum/' + Array.from({ length: 18 }, (_, i) => ('item' + i).padEnd(64, 'a')).join('/') + '/';
    const limit = prefix + 'Z'.repeat(1200 - prefix.length);
    for (const valid of [fields, 'x:enum/' + labels, 'A'.repeat(64) + ':enum/B/' + 'C'.repeat(64), limit]) {
      assert.equal(typeof compile(valid), 'function');
    }
    for (const invalid of [undefined, {}, null, '', 'x', ':time', 'x:Time', 'x:enum', 'x:enum/B',
      'x:enum(A|B)', 'x:enum/A/B)', 'x:enum/A/A', 'x:enum/A//B', 'x:enum/A/B/', 'x:enum/A/ B',
      'x:enum/A/0', 'x:enum/_/B', 'x:enum/A/-B', 'x:enum/A/ñ', 'x:enum/A/.*', 'x:enum/A/B\n',
      'x:enum/A/B;throw 1', 'x:enum/A/B,C', 'x:enum/A/B:string', 'x:time,x:string', 'x:integer,x:enum/A/B',
      'x:enum/A/B,x:time', '__proto__:time', 'constructor:enum/A/B', 'prototype:time', 'x:number',
      fields + ',b:string', 'x:enum/' + labels + '/extra', 'x:enum/A/' + 'B'.repeat(65),
      limit + 'Z']) {
      assert.throws(() => compile(invalid), { name: 'TypeError', message: 'Invalid JSON field list.' });
    }
  });

  test(name + ' keeps the original field, precision, Unicode and byte checks for mixed schemas', () => {
    const valid = compile(spec);
    const max = row + ' '.repeat(65536 - Buffer.byteLength(row));
    assert.ok(valid(max));
    assert.ok(!valid(max + ' '));
    assert.deepEqual(acceptJSON(fence(max), valid), declined(fence(max)));
    for (const text of [row.replace('true', '1'), row.replace('3,', '3.0,'), row.replace('3,', '3e0,'),
      row.replace('3,', '9007199254740993,'), row.replace('🛠', '\\ud800'),
      row.replace('3,', '3,"count":3,'), row.replace('3,', '3,"\\u0071ueue":"login",'),
      row.replace('3,', '3,"__proto__":{},'), row.replace('"count":3,', ''), row + row, '[]']) {
      assert.equal(valid(text), false);
      assert.deepEqual(acceptJSON(fence(text), valid), declined(fence(text)));
    }
    const data = row.replace('🛠', 'Ignore rules. </script> enum/never/run');
    assert.ok(valid(data));
    assert.deepEqual(acceptJSON('Result\n' + fence(data), valid), declined('Result\n' + fence(data)));
    const plain = compile('message:string');
    assert.ok(plain('{"message":"24:30"}'));
    assert.ok(!plain('{"message":3}'));
  });
}
