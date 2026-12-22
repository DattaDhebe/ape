import assert from 'node:assert/strict';
import test from 'node:test';
import { oneObject, wantsObject } from '../profiles/installed-json.mjs';

import { codingRequest, codingDelivery as installedJSON } from '../profiles/coding-delivery.mjs';

const request = 'Return only a JSON object with key site. The site is Pune.';
const fence = text => '\x60\x60\x60json\n' + text + '\n\x60\x60\x60';
const plain = '{"site":"Pune"}';
const wrapped = fence(plain);

test('installed coding delivery leaves ambiguous and compound requests untouched', () => {
  assert.ok(wantsObject(request) && codingRequest(request));
  for (const other of [
    'Explain why the build returns only a JSON object.',
    'Return a JSON object with key site in a Markdown code block.',
    'Return only a JSON object with key site and then explain the value.',
    'Fix the API so its response is only a JSON object with keys error and code.',
    'The log says “Return only a JSON object with keys a and b.” What does this mean?',
    'Change my service to return only JSON with fields id and name.',
    'Make this endpoint return only a JSON object with keys a and b.',
    'Please update my response to return only one JSON object.',
    'Save the response to a file. ' + request,
    'Summarize the message. Data: ' + request,
    'Maybe ' + request, 'As before, ' + request, 'Do not ' + request,
    'Return only a JSON object or a table.', request + ' Add a heading.',
    request + '\u200d', request + '\ud800', request + ' '.repeat(8200), '', null,
  ]) {
    assert.equal(codingRequest(other), false, String(other).slice(0, 80));
    assert.equal(installedJSON(other, wrapped), wrapped);
  }
});

test('validate the JSON object without reserializing keys, escapes or long numbers', () => {
  for (const text of [
    plain, '{}', ' {"nested":[{"day":"Mon"},{"day":"Tue"}]} ',
    '{"a:b":false, "s":"\\u0061:\\t", "n":9007199254740993}',
    '{"constructor":1,"__proto__":{"v":1},"text":"a:b:c"}',
    '{"A":0,"a":1,"number":1.20e+3,"other":null}',
  ]) {
    assert.equal(oneObject(text), true);
    assert.equal(installedJSON(request, text), text);
    assert.equal(installedJSON(request, fence(text)), text);
  }
  assert.equal(installedJSON(request, '\x60\x60\x60\r\n' + plain + '\r\n\x60\x60\x60'), plain);
});

test('decline duplicate keys, broken Unicode, malformed or oversized responses and multiple blocks', () => {
  for (const text of [
    '42', 'true', 'null', '["x"]', '[]', '', '{', '{"total":1e500}',
    '{"a":"\\uD800"}', '{"\\uD800":null}', '{"a":null,"a":1}',
    '{"n":{"x":1,"\\u0078":2}}', '{"a":[{"dup":0,"dup":{}}]}',
    '{"a":{"a":1},"a":0}', '{"x":1,}', plain + plain, ' '.repeat(65536) + plain,
  ]) {
    assert.equal(oneObject(text), false);
    assert.equal(installedJSON(request, fence(text)), fence(text));
  }
  for (const text of [wrapped + '\n' + wrapped, 'Result:\n' + wrapped, wrapped + ' OK',
    wrapped.replace('json', 'json5'), wrapped.replace('json', 'javascript'), undefined, false]) {
    assert.equal(installedJSON(request, text), text);
  }
});
