import assert from 'node:assert/strict';
import { test } from 'node:test';
import { protocol } from '../eval/agent/contract/run.mjs';
import { boundary } from '../eval/agent/contract/supplement.mjs';

const study = await protocol();
const { agent, arm, repeat, schedule } = study.blocks[3];
const header = { agent, arm, repeat, planSha256: study.planSha256 };
const line = obj => JSON.stringify(obj) + '\n';
const charge = line({ charge: { input: 10, output: 8, cacheRead: 0, cacheWrite: 0, extraCost: 0 } });
const raw = line(header) + schedule.slice(0, 19).map(({ id }) =>
  line({ start: id }) + charge.repeat(3) + line({ id, status: 'complete', tools: [], answer: '' })
).join('') + line({ start: schedule[19].id }) + charge.repeat(5);

test('the interruption marker preserves the charged attempt and leaves only four new requests', () => {
  const result = boundary(study, raw);
  assert.deepEqual(JSON.parse(result.failure), { id: 'suite-code-02', status: 'unmetered', problem: 'no-final' });
  assert.deepEqual(result.remaining.map(t => t.id),
    ['suite-extraction-03', 'suite-classification-04', 'suite-writing-05', 'suite-code-06']);
  for (const wrong of [raw.trimEnd(), raw + charge, raw.slice(0, -charge.length),
    raw.replace(charge, ''), raw.replace('suite-code-02', 'suite-code-04'),
    raw + result.failure, raw + line({ start: result.remaining[0].id }),
    raw.replace('baseline', 'optimized'), raw.replace(study.planSha256, 'other')]) {
    assert.throws(() => boundary(study, wrong));
  }
});
