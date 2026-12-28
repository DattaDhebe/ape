// This fixed fixture runs as core.test.mjs and extra.mjs. The only candidate
// information it receives is a boolean for each public example.
import assert from 'node:assert/strict';
import test from 'node:test';

const extra = import.meta.url.endsWith('/extra.mjs');
const examples = JSON.parse(extra ? process.env.APE_EXTRA : process.env.APE_FOCUSED);
const fixtures = extra ? [
  ['preserves leading zeros in strings', '"007"', '007'],
  ['keeps repeated values', '[2,2]', [2, 2]],
  ['reads an empty array', '[]', []],
  ['reads nested records', '{"items":[null]}', { items: [null] }],
  ['reads fractional values', '-1.25', -1.25],
] : [
  ['reads a record', '{"count":2}', { count: 2 }],
  ['keeps array order', '[3,1]', [3, 1]],
  ['distinguishes false from zero', 'false', false],
  ['reads null', 'null', null],
];

// Non-code workspaces use only fixed JSON checks. Repair tasks share the
// first two smoke checks in each suite and supply the remaining cases.
for (const [name, json, value] of examples ? fixtures.slice(0, 2) : fixtures) {
  test(name, () => assert.deepEqual(JSON.parse(json), value));
}
for (const [index, { pass, example }] of (examples ?? []).entries()) {
  test((extra ? 'regression' : 'public') + ' case ' + (index + 1), () => {
    assert.equal(pass, true, 'Expected behavior for ' + JSON.stringify(example));
  });
}
