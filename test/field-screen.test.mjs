import assert from 'node:assert/strict';
import test from 'node:test';
import { report } from '../eval/agent/field-screen/report.mjs';
import { screens } from '../docs/row-hook/screens.mjs';

test('both frozen field screens reject inference and reproduce the published language counts', async () => {
  const actual = await report();
  assert.deepEqual(actual.eligible, { dispatch: false, parcel: false });
  assert.deepEqual(actual.screens, {
    dispatch: { original: [1, 0, 0], dispatch: [1, 2, 1] },
    parcel: { original: [2, 0, 0], dispatch: [3, 1, 2], parcel: [3, 1, 3] },
  });
  assert.deepEqual(screens, actual.screens);
});
