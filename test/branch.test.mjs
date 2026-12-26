import assert from 'node:assert/strict';
import test from 'node:test';
import { decideLabel, parseDecision } from '../docs/fields/branch.mjs';

const cases = [
  ['Read `public/store.json`. If the top-level `isOpen` field is `true`, reply with `OPEN`. Otherwise, reply with `CLOSED`.', { isOpen: true }, 'OPEN'],
  ['Can you check whether the top-level `stock` count in `public/inventory.json` is at least `10`? Return only `ENOUGH` if it is or `LOW` otherwise.', { stock: 9 }, 'LOW'],
  ['Give me just `FREE` if the top-level `requiresPayment` flag is `false` or `PAID` otherwise. Check `public/event.json`.', { requiresPayment: false }, 'FREE'],
  ['Look in `public/queue.json` and return `BUSY` if the top-level `waiting` count exceeds `20`. Otherwise, return `QUIET`.', { waiting: 20 }, 'QUIET'],
  ['From `public/trip.json`, give me `RAIL` when the top-level `transport` value is `"Train"` and `OTHER` otherwise. Capitalization must match exactly.', { transport: 'train' }, 'OTHER'],
  ['Check the top-level `minutesLeft` in `public/parking.json`. Say `EXPIRING` if it’s `5` or less and `VALID` otherwise.', { minutesLeft: 5 }, 'EXPIRING'],
  ['Please read `public/booking.json`. Return only `CONFIRMED` when the top-level `confirmed` field is `true` and `PENDING` otherwise.', { confirmed: true }, 'CONFIRMED'],
  ['If the top-level `temperature` is below `0`, tell me `FREEZING`. Otherwise, tell me `MILD`. Use the value in `public/weather.json`.', { temperature: -4 }, 'FREEZING'],
];

test('local normalization keeps distinct literal types, operator direction and explicit branches', () => {
  for (const [request, file, label] of cases) {
    assert.equal(decideLabel(request, JSON.stringify(file)), label, request);
    assert.equal(decideLabel(request, '{}'), null);
    assert.equal(parseDecision('Explain this. ' + request), null);
    assert.equal(parseDecision(request + ' Next edit the file.'), null);
    assert.equal(parseDecision(request + ' Return only the label if available.'), null);
  }
});
