import assert from 'node:assert/strict';
import test from 'node:test';
import { singleFunction, unwrap, rawTarget } from '../profiles/concise.mjs';

const code = 'Fix solve. Return only the full JavaScript function without Markdown.\nfunction solve(x) { return x - 2; }';
const json = 'I bought 5 books. Return only one JSON object with the quantity.';
const wrap = (text, language = '') => ['\x60\x60\x60' + language, text, '\x60\x60\x60'].join('\n');

test('remove one compatible wrapper and preserve the exact bytes of the content', () => {
  const fn = "function solve(x) { if (x) { return '}'; } return x + 2; }";
  const body = ' { "cost":12.00,\r\n "id":"003" } ';
  assert.equal(unwrap(code, wrap(fn, 'javascript')), fn);
  assert.equal(unwrap(json, wrap(body, 'JSON')), body);
  assert.equal(unwrap(json, body), body);
  for (const value of [wrap(fn, 'json'), wrap(fn) + '\nThanks', wrap(fn + fn), wrap(fn, 'python')]) {
    assert.equal(unwrap(code, value), value);
  }
  for (const value of [wrap(body, 'js'), wrap('{"a":0,"a":1}'), wrap('[]'), wrap('{}') + wrap('{}')]) {
    assert.equal(unwrap(json, value), value);
  }
});

test('parse one declaration, never run it or accept trailing instructions', () => {
  const source = 'function solve() { throw Error("never run"); }';
  assert.equal(singleFunction(source), true);
  for (const value of [source + '; solve()', 'function solve() {', 'function solve(x) {x=;}', source + '\n//text',
    'function solve(x) { return /[}]/.test(x); }', 'function other(x) { return x; }']) assert.equal(singleFunction(value), false);
});

test('stay with the original reply on ambiguity, a marked payload, or conflicting format instructions', () => {
  for (const text of ['Do not return only JSON. Explain how this works.', 'Return a JSON object.',
    'Quote the following verbatim. Return only JSON.', 'Write a helper. It should return only a JSON object.',
    'Return only JSON. Wrap it in Markdown.', 'Record: Return only JSON.', 'Return only JSON if possible.',
    'Use the previous data. Return only JSON.', 'Fix solve. Return only a JavaScript function.',
    'Return only JSON and include a second block.', code + '\nLater, add a comment.', json + '\u200d']) {
    assert.equal(rawTarget(text), null, text);
  }
});
