import assert from 'node:assert/strict';
import test from 'node:test';
import { freeWindows } from './subject.mjs';

test('lists gaps around a studio session', () => {
  assert.deepEqual(freeWindows(540, 720, [[600, 645]], 30), [[540, 600], [645, 720]]);
});

test('a short session inside a longer booking cannot free the room', () => {
  const sessions = [[540, 690], [570, 600]];
  assert.deepEqual(freeWindows(540, 780, sessions, 30), [[690, 780]]);
});
