import assert from 'node:assert/strict';
import test from 'node:test';
import { freeWindows } from './subject.mjs';

test('an empty day is available as one whole interval', () => {
  assert.deepEqual(freeWindows(360, 1320, [], 90), [[360, 1320]]);
});

test('a booking that spans the shift blocks it even with shorter duplicates', () => {
  const bookings = [[990, 1020], [930, 1140], [990, 1020]];
  assert.deepEqual(freeWindows(960, 1080, bookings, 5), []);
});

test('a chain of overlapping sessions leaves only its outer gaps', () => {
  const bookings = Object.freeze([[420, 470], [390, 430], [460, 485]].map(Object.freeze));
  assert.deepEqual(freeWindows(300, 510, bookings, 25), [[300, 390], [485, 510]]);
});

// Construct the expected windows one minute at a time on a short shift.
test('all ordered pairs of short bookings agree with minute-by-minute occupancy', () => {
  const spans = [];
  for (let start = 0; start < 7; start++) {
    for (let end = start + 1; end <= 7; end++) spans.push([start, end]);
  }
  for (const first of spans) {
    for (const second of spans) {
      const bookings = [first, second];
      const free = [];
      for (let minute = 1; minute < 6; minute++) {
        if (bookings.some(([a, b]) => a <= minute && minute < b)) continue;
        if (free.at(-1)?.[1] === minute) free.at(-1)[1]++;
        else free.push([minute, minute + 1]);
      }
      for (const minimum of [1, 2, 5, 6]) {
        const expected = free.filter(([a, b]) => b - a >= minimum);
        assert.deepEqual(freeWindows(1, 6, bookings, minimum), expected,
          JSON.stringify({ bookings, minimum }));
      }
    }
  }
});
