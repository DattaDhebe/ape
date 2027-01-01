import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkSamples } from '../field-check.mjs';

const schema = { file: 'paper.json', key: 'sku', fields: ['dock', 'bay'] };
const question = id => 'What is the dock for ' + id + ' in paper.json? Return only the value.';
const target = { id: 'AB-7829', field: 'dock' };
const query = { request: question(target.id), expect: target };
const skip = { request: 'Never open paper.json.', expect: null };
const inputs = [
  query, skip,
  { request: 'Give the location', expect: target },
  { request: question('CD-7982'), expect: target },
  { request: question('EF-121'), expect: null },
];
const cli = fileURLToPath(new URL('../field-check.mjs', import.meta.url));
const args = ['--file', schema.file, '--key', schema.key, '--fields', schema.fields.join(',')];
const run = (input, flags = args) => spawnSync(process.execPath, [cli, ...flags],
  { input, encoding: 'utf8', windowsHide: true });

test('syntax screening reports only aggregate correct, missed, wrong and unwanted selections', () => {
  const expected = checkSamples(schema, inputs);
  assert.equal(expected.lookups, 3);
  assert.equal(expected.controls, 2);
  assert.deepEqual(Object.keys(expected.counts), ['original', 'dispatch', 'parcel']);
  for (const counts of Object.values(expected.counts)) {
    assert.deepEqual(counts, { correct: 1, missed: 1, wrong: 1, unwanted: 1 });
  }
  const child = run(inputs.map(row => JSON.stringify(row)).join('\r\n') + '\r\n\r\n');
  assert.equal(child.status, 0);
  assert.equal(child.stderr, '');
  assert.deepEqual(JSON.parse(child.stdout), expected);
  assert.doesNotMatch(child.stdout, /paper|AB-7829|dock/);
});

test('a bad label, missing controls or duplicates cannot silently bias a batch', () => {
  for (const samples of [[query], [skip], [query, query, skip], [query, { ...skip, secret: 'x' }],
    [skip, { ...query, expect: { ...target, field: 'port' } }], [query, { ...skip, request: '' }],
    [query, { ...skip, expect: {} }], Array(1001).fill(skip)]) {
    assert.throws(() => checkSamples(schema, samples));
  }
});

test('the CLI never echoes malformed data or flags and never prints partial counts', () => {
  for (const [input, flags] of [['private-example'], [Buffer.from([255])], ['x'.repeat(1048577)],
    ['', [...args, '--private-example']], ['', [...args, '--key', 'sku']]]) {
    const child = run(input, flags);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /^Could not check/);
    assert.doesNotMatch(child.stderr, /private-example|SyntaxError|xxxx/);
  }
});
