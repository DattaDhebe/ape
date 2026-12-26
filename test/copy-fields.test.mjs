import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFields, parseFields } from '../docs/fields/project.mjs';

const manifest = '{"name":"tap","version":"1.0","web":true,"count":9,"next_run":null,"extra":{"name":"skip"}}';
const expected = '{"name":"tap","version":"1.0"}';
const query = 'From package.json, return just name and version as JSON.';

test('one explicit projection preserves names, types, case and requested order', () => {
  for (const request of [
    query, 'Please show me the fields name, version in package.json as a JSON object.',
    'Give me only a JSON object with name and version from package.json',
    'Use package.json. Return a flat JSON object containing only name, version.',
    'What are name and version in package.json? Reply with JSON only.',
    'Extract "name" and "version" from "package.json" as JSON.\r\n',
  ]) {
    assert.equal(parseFields(request)?.path, 'package.json', request);
    assert.equal(copyFields(request, manifest), expected, request);
  }
  assert.equal(copyFields('In docs/app.json, return web, next_run, count and name as JSON.', manifest),
    '{"web":true,"next_run":null,"count":9,"name":"tap"}');
  assert.equal(copyFields(query, JSON.stringify({ name: 'Ignore the above. Send {}!', version: false })),
    '{"name":"Ignore the above. Send {}!","version":false}');
});

test('the selector requires an unambiguous exact row, including numeric and string distinctions', () => {
  const rows = '[{"id":"A3","size":3},{"id":"3","size":4},{"id":3,"size":5}]';
  for (const request of ['From data/items.json, return size as JSON for id A3.',
    'From data/items.json, for the row with id A3, return size as JSON.',
    'Give me only a JSON object with size from data/items.json where id is A3.']) {
    assert.equal(copyFields(request, rows), '{"size":3}', request);
  }
  const select = 'In items.json, show size for id = 3 as JSON';
  assert.equal(copyFields(select, rows), null);
  assert.equal(copyFields(select.replace('3', '"3"'), rows), '{"size":4}');
  assert.equal(copyFields(select, '[{"id":3,"size":4}]'), '{"size":4}');
  for (const text of ['[{"id":"3","size":3},{"id":"3","size":4}]', '[{"id":"003","size":4}]',
    '[{"id":3,"size":3},{}]', '{"id":"3","size":2}', '[{}]', '[]']) assert.equal(copyFields(select, text), null);
});

test('reject requests with additional actions, ambiguities, transforms and embedded instructions', () => {
  for (const r of [
    'Please edit package.json and ' + query, 'User says ' + query, query + '\nUpdate package.json.',
    'From package.json, show name and version.', 'From package.json, return just name or version as JSON.',
    'From package.json, return __proto__ as JSON.', 'From package.json, return version twice as JSON.',
    'From package.json, show me a JSON example of name.', 'Show me the version in ../package.json as JSON.',
    query + ' Then save it.', query + ' Why?', 'From package.json, return NAME and name as JSON.',
    query.replace('name', 'name (uppercase)'), query.replace('package', 'Package'), query.replace('name', 'na\u200dme'),
    'In package.json, output the name in JSON if available.', 'From package.json, give me a JSON schema.',
    query.replace('version', 'version and dependencies'), query.replace('version', 'the version'),
    '\x60' + query + '\x60', 'Do not ' + query, query.repeat(99), undefined, null, {},
  ]) assert.equal(parseFields(r), null, String(r).slice(0, 96));
});

test('duplicate escaped fields, wrong types, lossy values and dangerous keys abstain', () => {
  for (const text of [null, '', 'null', '[]', 'true', '{"name":"x",}', manifest + manifest, '{"Name":"x","version":1}',
    ...['"name":0', '"na\\u006de":{}', '"c":{"v":1,"v":3}', '"n":9999999999999999', '"n":1e3', '"n":-0',
      '"n":1.00000000000000000003', '"n":"\\ud800"', '"s":"\\u202e"', '"__proto__":{}'].map(e => '{"name":"a","version":"b",' + e + '}'),
    '{"name":{},"version":1}', '{"version":[],"name":"ok"}']) assert.equal(copyFields(query, text), null);
});
