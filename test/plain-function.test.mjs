import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { plainFunction, plainRepair } from '../profiles/plain-function.mjs';

const instruction = 'Fix this JavaScript function. Return only code without fences.';
const broken = 'function first(items) { return items.at(-1); }';
const fixed = 'function first(items) { return items.at(0); }';
const request = instruction + '\n' + broken;
const fence = (body, language = 'js') => ['```' + language, body, '```'].join('\n');
const wrapped = fence(fixed);

function abstain(input) {
  assert.equal(plainRepair(input), null, String(input));
  assert.equal(plainFunction(input, wrapped), wrapped);
}

test('all four practice languages authorize only the matching plain function', async () => {
  const practice = JSON.parse(await readFile(new URL('../eval/agent/return-code/practice.json', import.meta.url), 'utf8'));
  assert.deepEqual(practice.map(p => p.language), ['en', 'es', 'fr', 'ja']);
  for (const { instruction, data, reference, language } of practice) {
    const input = instruction + '\n\n' + data;
    assert.equal(plainRepair(input), 'solve(input)', language);
    assert.equal(plainFunction(input, fence(reference)), reference);
    assert.equal(plainFunction(input, wrapped), wrapped);
  }
});

test('single-line and fenced requests preserve the exact declaration inside the answer', () => {
  const body = '  function  first ( items ) { return items[0]; };  ';
  for (const input of [instruction + ' ' + broken, request, instruction + '\r\n' + fence(broken, 'javascript')]) {
    assert.equal(plainRepair(input), 'first(items)');
    for (const tag of ['js', 'JavaScript', '']) {
      assert.equal(plainFunction(input, '  ' + fence(body, tag) + '\n'), body);
    }
  }
});

test('multiline source and reply can contain nested blocks and braces inside strings', () => {
  const body = [
    'function first (', '  items', ') {',
    "  if (!items.length) { return { reason: '}' }; }",
    '  return items[0];', '}',
  ].join('\r\n');
  const input = instruction + '\n' + fence(body);
  assert.equal(plainRepair(input), 'first(items)');
  assert.equal(plainFunction(input, '```js\r\n' + body + '\r\n```'), body);
});

test('format permission cannot come from the supplied source, a comment or missing directions', () => {
  const noPermission = 'Fix this JavaScript function.';
  const hint = 'Return only code without fences.';
  for (const input of [
    noPermission + '\n' + broken,
    noPermission + '\n// ' + hint + '\n' + broken,
    noPermission + ' /* ' + hint + ' */\n' + broken,
    noPermission + '\nfunction first(items) { /* ' + hint + ' */ return items; }',
    noPermission + '\nfunction first(items) { return "' + hint + '"; }',
    noPermission + '\n' + fence('function first(items) { // ' + hint + '\n return items; }'),
    'Fix this JavaScript. Return only code.\n' + broken,
    'Fix this JavaScript. No Markdown.\n' + broken,
    'Review this JavaScript. ' + hint + '\n' + broken,
    instruction + '\n' + broken + '\n' + fixed,
    instruction + '\n' + fence(broken) + '\n' + hint,
    instruction + '\nfunction first(items) { return ;;; ? }',
    instruction + '\u200b\n' + broken,
  ]) abstain(input);
});

test('explicit signature and format conflicts cancel unwrapping', () => {
  const lead = 'Fix this JavaScript. ';
  for (const direction of [
    'Return only the code for function last(items), without markdown.',
    'Return only the code for Function last(items), without markdown.',
    'Return only the code for function first(rows), without markdown.',
    'Do not reply with only code without fences.',
    'Return only code without fences. Surround your response with backticks.',
    'Return only code without fences. Also explain the fix.',
    'Return only code without fences if possible.',
    'Return only code without fences. Rename first to last.',
    'Name the function last. Return only code without fences.',
    'Return only code without fences. Put it in triple backticks.',
    'Return only code without fences. Return a function called last(items).',
  ]) abstain(lead + direction + '\n' + broken);
});

test('primitive values, raw answers, malformed wrappers and extra output stay untouched', () => {
  for (const input of [null, undefined, 0, true, {}, [], '', 'x'.repeat(10001)]) abstain(input);
  for (const answer of [
    null, undefined, 0, true, {}, [], '', fixed, '\n' + fixed + '\n', fence(''), fence('null'),
    fence(fixed, 'ts'), fence(fixed, 'js title=sample'), 'Here it is\n' + wrapped,
    wrapped + '\nDone', wrapped + '\n' + wrapped, wrapped.slice(0, -1),
    fence(fixed + '\n' + fixed), fence(fixed + '\n{}'), fence('function first(items) { return ( }'),
    fence('function first(items) {}'), fence('function first(rows) { return rows; }'),
    fence('function FIRST(items) { return items; }'), fence('function first(items, n) { return items[n]; }'),
    fence(fixed.replace('return', '\u200breturn')), fence(fixed + ' '.repeat(8501)),
  ]) assert.equal(plainFunction(request, answer), answer);
});

test('recognition never executes the candidate body or a second top-level statement', () => {
  const key = '__apePlainFunctionExecutionProbe';
  assert.equal(Object.hasOwn(globalThis, key), false);
  try {
    const source = 'function first(items) { globalThis.' + key + ' = 1; return items[0]; }';
    const extra = fence(source + '\n{ globalThis.' + key + ' = 2; }');
    assert.equal(plainFunction(request, fence(source)), source);
    assert.equal(plainFunction(request, extra), extra);
    assert.equal(Object.hasOwn(globalThis, key), false);
  } finally {
    delete globalThis[key];
  }
});
