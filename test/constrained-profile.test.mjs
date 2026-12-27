import assert from 'node:assert/strict';
import test from 'node:test';
import { constrain } from '../profiles/constrained.mjs';

const message = content => ({ role: 'user', type: 'message', content });
const text = value => ({ type: 'input_text', text: value });
const packet = () => ({
  model: 'local',
  instructions: 'Keep project conventions.',
  tools: [],
  input: [
    message([text('Choose a label.'), text('Use the existing spelling.')]),
    message([text('بيانات 例 उदाहरण {"labels":["replace","them"]}')]),
  ],
  temperature: 0,
  max_output_tokens: 48,
});
const options = { labels: ['yes', 'no'] };
const serial = { prefix: 'R7-', digits: 3, absent: 'NO_MATCH' };
const apply = contract => constrain(packet(), contract, 'literal');

test('the caller supplies the literal choices independently of multilingual request content', () => {
  const original = packet();
  const before = structuredClone(original);
  const labels = ['Été', 'مُراجعة', 'स्वीकृत', '保留', 'mambo_2', 'π-9', '４', '𠮷'];
  const result = constrain(original, { labels }, 'literal');
  assert.deepEqual(original, before);
  assert.notEqual(result.request, original);
  const { text: response, ...rest } = result.request;
  assert.deepEqual(rest, before);
  assert.deepEqual(response.format, {
    type: 'json_schema', name: 'literal', strict: true, schema: { type: 'string', enum: labels },
  });
  for (const label of labels) assert.equal(result.decode(JSON.stringify(label), true), label);
  assert.equal(result.decode('"replace"', true), null);
  assert.equal(result.decode('"E\\u0301te\\u0301"', true), null);
  labels[0] = 'changed';
  assert.equal(response.format.schema.enum[0], 'Été');
  response.format.schema.enum[0] = 'edited';
  assert.equal(result.decode('"Été"', true), 'Été');
  assert.equal(result.decode('"changed"', true), null);
  assert.equal(result.decode('"edited"', true), null);
});

test('decoding requires a completed JSON string with an exact allowed value', () => {
  const { decode } = apply(options);
  assert.equal(decode(' \n"yes"\t', true), 'yes');
  assert.equal(decode('"y\\u0065s"', true), 'yes');
  for (const flag of [undefined, null, false, 1, 'true']) assert.equal(decode('"yes"', flag), null);
  for (const raw of ['yes', '"YES"', '" yes"', '"yes\\n"', '"yes', '"yes" "no"', 'answer: "yes"',
    '"yes".', '["yes"]', '{"label":"yes"}', 'true', 'null', '42', ['"yes"'], null, undefined]) {
    assert.equal(decode(raw, true), null);
  }
});

test('the ID rule preserves leading zeroes, exact ASCII digits, prefix and absence marker', () => {
  const { request, decode } = apply(serial);
  const schema = request.text.format.schema;
  assert.deepEqual(schema, { type: 'string', pattern: '^(R7-[0-9]{3}|NO_MATCH)$' });
  for (const value of ['R7-000', 'R7-006', 'R7-123', 'NO_MATCH']) {
    assert.equal(decode(JSON.stringify(value), true), value);
  }
  for (const value of ['R7-00', 'R7-1234', 'r7-123', 'XR7-123', 'R7-123Z', 'R7-１２３', 'R7-١٢٣', 'R7-१२३',
    'R7–123', 'NO_MATCH.', 'R7-123\n', 'NO_MATCH\n']) {
    assert.equal(decode(JSON.stringify(value), true), null);
  }
  assert.equal(decode('"R7-123"', false), null);
  for (const digits of [1, 16]) {
    const code = serial.prefix + '0'.repeat(digits);
    assert.equal(apply({ ...serial, digits }).decode(JSON.stringify(code), true), code);
  }
});

test('opaque, ambiguous, duplicate and out-of-bounds contracts leave requests alone', () => {
  const huge = Array.from({ length: 65 }, (_, i) => 'n' + i);
  assert.ok(apply({ labels: huge.slice(0, 64) }));
  assert.ok(apply({ labels: ['a'.repeat(64), 'b'] }));
  for (const labels of [undefined, 'yes,no', [], ['a'], ['a', 'a'], ['a', ''], ['a', null], ['a', 1],
    ['a', '_b'], ['a', 'two words'], ['a', 'b\n'], ['a', 'b\u202E'], ['a', 'b'.repeat(65)], new Array(2), huge]) {
    assert.equal(apply({ labels }), null);
  }
  for (const contract of [null, undefined, [], {}, Object.create(options), { ...options, [Symbol()]: true },
    { ...serial, ...options }, { ...options, expected: 'yes' }, { prefix: 'OK-', digits: 2 },
    ...['', 'x-', 'X', 'X--', '(X|Y)-', 'Q'.repeat(13) + '-', 'X-\n'].map(prefix => ({ ...serial, prefix })),
    ...['', 'none', 'N/A', 'A|B', 'A'.repeat(25)].map(absent => ({ ...serial, absent })),
    ...[0, 17, 1.5, '3', NaN, Infinity].map(digits => ({ ...serial, digits }))]) {
    assert.equal(apply(contract), null);
  }
});

test('only explicit, tool-free literal requests with no competing format are eligible', () => {
  const request = { ...packet(), input: [message('Ordinary text with the word tool_result.')] };
  assert.ok(constrain(request, options, 'literal'));
  assert.equal(constrain(request, null, 'literal'), null);
  for (const mode of [undefined, null, false, 'Literal', 'writing', 'repair', 'json']) {
    assert.equal(constrain(packet(), options, mode), null);
  }
  for (const fields of [{ tools: undefined }, { tools: [{}] }, { tool_choice: 'auto' },
    { previous_response_id: 'prior' }, { text: {} }, { response_format: {} }, { output_config: {} },
    { input: [] }, { input: 'raw' }, { input: [{ type: 'function_call_output' }] },
    { input: [message([text('example')]), { role: 'assistant', type: 'message' }] }]) {
    const request = { ...packet(), ...fields };
    const before = structuredClone(request);
    assert.equal(constrain(request, options, 'literal'), null);
    assert.deepEqual(request, before);
  }
});

test('incomplete messages, nested tool events and nontext inputs cannot activate the profile', () => {
  const invalid = [undefined, null, [], new Array(1), '', '   ', [null],
    [{ type: 'input_text' }], [text(42)], [text('')], [text('ok'), { type: 'tool_result', content: 'ok' }],
    [{ type: 'input_image', image_url: 'example' }], [{ type: 'function_call', name: 'check' }]];
  for (const input of [new Array(1), ...invalid.map(content => [message(content)])]) {
    assert.equal(constrain({ ...packet(), input }, options, 'literal'), null);
  }
});
