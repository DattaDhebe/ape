import assert from 'node:assert/strict';
import test from 'node:test';
import coverage from '../docs/compare/coverage.js';

const sample = {
  tasks: 10, passed: 8, selected: 3, selectedPassed: 2, spend: 12, selectedSpend: 5,
  uses: 200, baselineSetup: 0, optimizedSetup: 0,
};
const screen = changes => coverage({ ...sample, ...changes });
const close = (a, b) => assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-12);

test('the free perfect result leaves fallback failures and every unselected charge intact', () => {
  const out = screen();
  assert.equal(out.possiblePasses, 9);
  close(out.selectedShare, 5 / 12);
  close(out.bestSavings, 1 - (7 / 9) / (12 / 8));
  close(out.neededCut, (12 - 0.7 * 12 / 8 * 9) / 5);
  // Applying that fraction to selected spend just reaches 30%.
  close(1 - ((7 + 5 * (1 - out.neededCut)) / 9) / (12 / 8), 0.3);
  const ideal = screen({ selected: 10, selectedPassed: 8, selectedSpend: 12 });
  assert.equal(ideal.bestSavings, 1);
  assert.equal(ideal.possiblePasses, 10);
  close(ideal.neededCut, 0.125);
});

test('project setup is paid exactly once per declared volume and never scales with sample size', () => {
  const fees = { baselineSetup: 12, optimizedSetup: 20 };
  const out = screen(fees);
  close(out.bestSavings, 1 - (160 / 180) / (252 / 160));
  close(out.neededCut, (260 - 0.7 * (252 / 160) * 180) / 100);
  assert.deepEqual(screen({ ...fees, tasks: 20, passed: 16, selected: 6,
    selectedPassed: 4, spend: 24, selectedSpend: 10 }), { ...out, possiblePasses: 18 });
  assert.ok(screen({ ...fees, uses: 1 }).bestSavings < 0);
});

test('no improvement, infeasible cuts, exact boundaries and undefined comparisons stay distinct', () => {
  assert.deepEqual(screen({ selected: 0, selectedPassed: 0, selectedSpend: 0 }), {
    possiblePasses: 8, selectedShare: 0, bestSavings: 0, neededCut: null,
  });
  assert.ok(screen({ selectedSpend: 1 }).neededCut > 1);
  const threshold = screen({ spend: 10, selectedSpend: 3, selectedPassed: 3 });
  assert.equal(threshold.bestSavings, 0.3);
  assert.equal(threshold.neededCut, 1);
  assert.equal(screen({ selectedPassed: 3, spend: 10, selectedSpend: 2.999999999 }).bestSavings < 0.3, true);
  assert.equal(screen({ passed: 4, selectedPassed: 0 }).neededCut, 0);
  assert.equal(screen({ passed: 0, selectedPassed: 0 }).bestSavings, null);
  assert.equal(screen({ spend: 0, selectedSpend: 0 }).neededCut, null);
  assert.equal(screen({ spend: 0, selectedSpend: 0, baselineSetup: 10 }).bestSavings, 1);
});

test('reject impossible overlap, omitted fields, unpriced samples and non-finite costs', () => {
  for (const bad of [
    { tasks: 0 }, { uses: 0 }, { selected: 4.2 }, { selected: 6 }, { selected: 11 },
    { passed: 1 }, { passed: 11 }, { selectedPassed: 4 }, { selected: 0, selectedPassed: 0 },
    { selected: 10, selectedPassed: 8 }, { selectedSpend: 15 }, { uses: '200' },
    { spend: Infinity }, { baselineSetup: -1 }, { optimizedSetup: NaN }, { uses: 1e10 },
  ]) assert.equal(screen(bad), null);
  for (const name of Object.keys(sample)) assert.equal(screen({ [name]: undefined }), null);
  for (const bad of [null, [], 'string', 0, {}]) assert.equal(coverage(bad), null);
});
