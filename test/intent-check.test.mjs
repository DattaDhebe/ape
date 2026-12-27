import assert from 'node:assert/strict';
import test from 'node:test';
import api from '../docs/validated/intent.js';
import { screen } from '../eval/agent/intent-check/screen.mjs';

test('the frozen request screen stops before inference in all three languages', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'));
  const { report } = await screen();
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(report, {
    hash: '62c94722f5ff3c83ff5e5aaac7c021d3f0adc9265de6213e9573eabbc2e5912e',
    workloads: { code: 2, extraction: 1, classification: 1, writing: 1 },
    languages: {
      en: { matched: 4, errors: 1 },
      es: { matched: 0, errors: 1 },
      fr: { matched: 1, errors: 0 },
    },
    selected: 5, wrong: 0, falseSelections: 2, eligible: false,
  });
});

test('the five matches preserve the function names and word limits and the other eleven decline', async () => {
  const { items } = await screen();
  const selected = {
    'code-01': { topic: 'code', name: 'solve' },
    'code-04': { topic: 'code', name: 'solve' },
    'extraction-03': { topic: 'extraction' },
    'classification-04': { topic: 'classification' },
    'writing-04': { topic: 'writing', lo: 55, hi: 75 },
  };
  for (const { id, request } of items) {
    assert.deepEqual(api.intent(request), selected[id] ?? null, id);
  }
});

test('only the call without an outcome and the booking without a screenshot activate on controls', async () => {
  const { controls } = await screen();
  const activations = [];
  for (const [index, { language, request }] of controls.entries()) {
    const choice = api.intent(request);
    if (choice !== null) activations.push([index + 1, language, choice.topic]);
  }
  assert.deepEqual(activations, [[14, 'en', 'classification'], [35, 'es', 'extraction']]);
});
