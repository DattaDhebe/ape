import assert from 'node:assert/strict';
import test from 'node:test';
import { attachmentBytes, diagnose, strictCheck } from '../scripts/rows-audit.mjs';
import { protocol } from '../eval/agent/rows/run.mjs';

test('only flat arrays change, with minification accounted for separately', async () => {
  const study = await protocol();
  assert.equal(study.planSha256, '47efc2f4452dcb16b28c16af7f94dff8743b0b745c9517ef7f42574eb86b4f51');
  const { pretty, minified, nested, all } = attachmentBytes(study);
  assert.deepEqual(all, { attachments: 16, records: 344, original: 37557, minified: 31381, compact: 19612 });
  assert.equal(minified.original, minified.minified);
  assert.ok(pretty.original > pretty.minified && pretty.minified > pretty.compact);
  assert.ok(minified.original > minified.compact);
  assert.equal(nested.original, nested.compact);
});

test('the private spot check distinguishes parsed JSON and strict field types', () => {
  const expected = { qty: 2, tag: '002' };
  assert.equal(strictCheck(expected, '{"tag":"002", "qty": 2}'), 'confirmed');
  assert.equal(strictCheck(expected, '{"tag":"002", "qty":3}'), 'miss');
  assert.equal(strictCheck(expected, '{"tag":"002","qty":1,"qty":2}'), 'discrepancy');
  assert.equal(strictCheck(expected, '{"tag":"002","qty":2.0000000000000001}'), 'discrepancy');
});

test('fence removal alone never establishes correct values', () => {
  const expected = { qty: 2 };
  const wrap = n => '\x60\x60\x60json\n{"qty":' + n + '}\n\x60\x60\x60';
  assert.equal(diagnose(expected, wrap(2)), 'fenceOnly');
  assert.equal(diagnose(expected, wrap(3)), 'fencedWrong');
  assert.equal(diagnose(expected, '{"qty":3}'), 'typedWrong');
  assert.equal(diagnose(expected, 'done'), 'other');
});
