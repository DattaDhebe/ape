// A deliberately failing test. Used only by measure.mjs, outside test discovery.
import assert from 'node:assert/strict';
import test from 'node:test';

test('retry after a rejected save', () => {
  assert.equal(false, true, 'Save should be enabled again after a rejected request');
});
