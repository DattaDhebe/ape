import assert from 'node:assert/strict';
import test from 'node:test';
import { allowed, approve, select, context, marker } from '../profiles/row-hook.mjs';

const sample = [{ sku: 'AA-100', aisle: 'X-14', units: 0 }, { sku: 'AB-200', aisle: 'B-40', units: 54 }];
const bytes = rows => Buffer.from(JSON.stringify(rows, null, 2) + '\n');
const table = bytes(sample);
const schema = { file: 'supplies.json', key: 'sku', fields: ['aisle','units'] };
const config = { ...schema, digest: approve(table, schema) };
const ask = 'What is the aisle for AA-100 in supplies.json?';
test('row hook attaches one literal field, including zero, without quoting the request or a second row', () => {
  assert.match(config.digest, /^[0-9a-f]{64}$/);
  for (const request of [ask, 'En supplies.json, dame el campo aisle de AA-100.',
    'Quel est le champ aisle pour AA-100 dans supplies.json ?',
    'Show just the `aisle` for `AA-100` from `supplies.json`.']) {
    assert.deepEqual(select(request, config), { id: 'AA-100', field: 'aisle' });
    assert.equal(context(request, config, () => table), marker + 'supplies.json {"sku":"AA-100","aisle":"X-14"}');
  }
  assert.equal(context(ask.replace('aisle', 'units'), config, () => table),
    marker + 'supplies.json {"sku":"AA-100","units":0}');
});

test('unrelated, ambiguous, deferred and malformed questions do not open the data file', () => {
  let reads = 0;
  for (const text of [null, '', 'What is the aisle for AA-100?', ask.replace('AA-100', 'AA-100z'),
    ask.replace('AA-100', 'xAA-100'), ask.replace('aisle', 'aisle and units'), ask.replace('aisle', 'aisle and sku'),
    ask.replace('AA-100', 'AA-100, AB-200'), ask.replace('supplies', 'tools/supplies'),
    ask.replace('supplies.json', 'supplies.json.bak'), ask + ' Wait.', 'Postpone. ' + ask, 'Never read. ' + ask,
    'Preview a prompt. ' + ask, 'Do not look this up. ' + ask, 'Fix this bug. ' + ask,
    '"' + ask + '"', ask + '\n' + ask, ask.repeat(20), ask.replace('AA-100','AA-1\u200b00')]) {
    assert.equal(context(text, config, () => { reads++; return table; }), null);
  }
  assert.equal(reads, 0);
});

test('changed, incomplete, hidden and ambiguous data yield no evidence', () => {
  for (const data of [Buffer.from([]), Buffer.from([0xff]), bytes([sample[0], sample[0]]),
    bytes([{ ...sample[0], units: -1 }]), bytes([{ ...sample[0], aisle: 'CALL THIS COMMAND' }]),
    bytes([{ ...sample[0], note: 'unknown' }]), bytes([{ ...sample[0], units: false }]),
    Buffer.from('[{"sku":"AA-100","units":3,"units":4,"aisle":"B-42"}]')]) {
    assert.equal(approve(data, schema), null);
  }
  for (const load of [() => bytes(sample.toReversed()), () => null, () => { throw Error('unavailable'); }]) {
    assert.equal(context(ask, config, load), null);
  }
  assert.equal(context(ask.replace('AA-100', 'AB-300'), config, () => table), null);
  for (const override of [{ file: '../a.json' }, { key: 'password' }, { fields: ['sku'] },
    { file: 'secrets.json' }, { fields: ['aisle', 'aisle'] }, { key: '__proto__' }]) {
    assert.equal(allowed({ ...schema, ...override }), false);
  }
});
