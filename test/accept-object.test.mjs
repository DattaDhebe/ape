import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import * as local from '../profiles/accept.mjs';
import { oneObject } from '../profiles/installed-json.mjs';

const script = await readFile(new URL('../docs/accept/engine.js', import.meta.url), 'utf8');
const objectScript = await readFile(new URL('../docs/accept/one-object.js', import.meta.url), 'utf8');
const window = {};
runInNewContext(objectScript, { window });
runInNewContext(script, { window, TextEncoder });

const fence = text => '\x60\x60\x60json\r\n' + text + '\r\n\x60\x60\x60\r\n';
const kept = (text, accepted = false) => ({ text, accepted, changed: false });

test('one-object mode preserves nested text and refuses ambiguous replies in both validators', () => {
  assert.equal(window.apeOneObject.toString(), oneObject.toString());
  const nested = ' { "受取人": [{"nom":"Noël","n":9007199254740993}], "precio":1.50 } ';
  for (const [accept, validate] of [[local.acceptJSON, oneObject], [window.apeAccept.acceptJSON, window.apeOneObject]]) {
    assert.deepEqual({ ...accept(fence(nested), validate) }, { text: nested, accepted: true, changed: true });
    assert.deepEqual({ ...accept('{}', validate) }, kept('{}', true));
    for (const text of ['[]', '{}{}', '{"a":[{"k":1,"\\u006b":2}]}', '{"x":1e999}', '{"s":"\\ud800"}']) {
      assert.deepEqual({ ...accept(fence(text), validate) }, kept(fence(text)));
    }
  }
});

const cli = fileURLToPath(new URL('../ape-entry.mjs', import.meta.url));
const check = (input, ...flags) => spawnSync(process.execPath, [cli, 'accept', '--object', ...flags],
  { input, encoding: 'utf8', windowsHide: true });

test('object mode accepts nested multilingual keys and preserves exact numbers, spacing and escapes', () => {
  const object = ' { "状況": [true, {"délai": 999999999999999999, "tag": "\\u0041"}], "n": null } ';
  for (const input of [object, fence(object)]) {
    const result = check(input);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, object);
    assert.equal(result.stderr, '');
  }
});

test('object mode rejects invalid, ambiguous or incomplete deliveries without echoing the text', () => {
  for (const input of [
    '[]', 'null', '{}{}', 'PRIVATE\n{}', fence('{"private":1e400}'), fence('{"a":["\\ud800"]}'),
    fence('{"a":[{"x":1,"\\u0078":2}]}'), fence('{}') + fence('{}'), '{}'.padEnd(65537),
    Buffer.from([123, 34, 255, 34, 58, 48, 125]),
  ]) {
    const result = check(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.doesNotMatch(result.stderr, /private/i);
  }
  assert.equal(check('{}', '--json', 'name:string').status, 2);
});
