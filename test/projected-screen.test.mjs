import assert from 'node:assert/strict';
import test from 'node:test';
import { protocol as projectedScreen } from '../eval/agent/projected/run.mjs';
import { protocol as inlineScreen } from '../eval/agent/inline-fields/run.mjs';
import { inlineFields } from '../docs/fields/inline-fields.mjs';

const noMatch = { matched: 0, incorrect: 0, falseSelections: 0 };

test('the frozen field selection screen stops with no matches on nine direct requests', async () => {
  const study = await projectedScreen();
  assert.equal(study.hash, '091836a1c1d3a3094e289d099dcdc6f996b3c30209bb4e5d65e3a5f94cc4c792');
  assert.equal(study.items.filter(task => task.direct).length, 9);
  assert.deepEqual(study.screen, { en: noMatch, es: noMatch, fr: noMatch });
  assert.equal(study.eligible, false);
});

test('the second screen preserves numeric zero on its only match and still stops before inference', async () => {
  const study = await inlineScreen();
  assert.equal(study.hash, '1c96c55cf30397636a0db689c4e9066bd601d78829b5ff056ca4709fe9fbfc96');
  assert.equal(study.items.filter(task => task.direct).length, 18);
  assert.deepEqual(study.screen, { en: { ...noMatch, matched: 1 }, es: noMatch, fr: noMatch });
  assert.equal(study.historical, 0);
  assert.equal(study.eligible, false);

  const answers = study.items.flatMap(task => {
    const hit = inlineFields(task.request);
    return hit ? [{ id: task.id, ...hit }] : [];
  });
  assert.deepEqual(answers, [
    { id: 'inline-en-03', language: 'en', text: '{"title":"A Garden at Dusk","copies":0}' },
  ]);
});
