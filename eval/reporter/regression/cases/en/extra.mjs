import assert from 'node:assert/strict';
import test from 'node:test';
import { freeWindows } from './subject.mjs';

test('keeps a gap of the minimum length and omits shorter ones', () => {
  const bookings = [[605, 660], [675, 700]];
  assert.deepEqual(freeWindows(600, 710, bookings, 15), [[660, 675]]);
});

test('handles bookings crossing opening and closing time', () => {
  assert.deepEqual(freeWindows(480, 960, [[420, 510], [900, 1020]], 60), [[510, 900]]);
});

test('accepts unsorted back-to-back sessions without reordering the calendar', () => {
  const bookings = [[840, 900], [780, 840], [720, 780]];
  assert.deepEqual(freeWindows(720, 900, bookings, 10), []);
  assert.deepEqual(bookings, [[840, 900], [780, 840], [720, 780]]);
});
