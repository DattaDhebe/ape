import assert from 'node:assert/strict';
import test from 'node:test';
import { assessEvidence } from '../docs/state/evidence.mjs';

const arm = (cost, successes = 5) => ({
  attempts: 10, first: successes - 1, successes, discounted: cost, full: cost * 2,
});
const round = () => ({ original: arm(100), optimized: arm(70) });
const check = (rounds, reason) => assert.deepEqual(assessEvidence({ rounds }),
  { eligible: reason === 'qualified', reason });

test('30% per success qualifies at both prices, including when total spend rises', () => {
  check([round(), round()], 'qualified');
  check([round(), { original: arm(100), optimized: arm(140, 10) }], 'qualified');
  const big = { original: arm(4e15), optimized: arm(2.8e15) };
  check([big, big, big], 'qualified');
  big.optimized.full += 1;
  check([round(), big], 'full');
});

test('one missed price, first pass or eventual success vetoes a strong pooled result', () => {
  for (const [key, value, reason] of [
    ['discounted', 71, 'discounted'], ['full', 141, 'full'],
    ['first', 3, 'first-decline'], ['successes', 4, 'success-decline'],
  ]) {
    const pair = round();
    pair.optimized[key] = value;
    check([{ original: arm(1000), optimized: arm(10, 10) }, pair], reason);
  }
});

test('recheck pooled spend divided by pooled successes even when each round passes', () => {
  const high = { original: arm(100, 1), optimized: arm(700, 10) };
  const low = { original: arm(100, 10), optimized: arm(70, 10) };
  check([high, high], 'qualified');
  check([low, low], 'qualified');
  check([high, low], 'discounted');
});

test('a single comparison, unmatched attempts or undefined cost per success cannot qualify', () => {
  check([round()], 'insufficient-rounds');
  const pair = round();
  pair.original.attempts++;
  check([round(), pair], 'unmatched');
  pair.optimized.attempts++;
  check([round(), pair], 'unmatched');
  for (const name of ['original', 'optimized']) {
    const pair = round();
    pair[name].successes = pair[name].first = 0;
    check([round(), pair], 'zero-success');
  }
});

test('reject malformed, incomplete, inherited or computed evidence', () => {
  for (const bad of [undefined, {}, null, 'qualified', { eligible: true }, new Array(2)]) check(bad, 'invalid');
  for (const values of [
    { first: -1 }, { first: 6 }, { successes: 11 }, { attempts: 0 }, { full: 69 },
    { full: 2 ** 53 }, { discounted: 0 }, { full: '140' }, { discounted: 1.5 },
    { discounted: undefined }, { full: Infinity }, { full: NaN }, { unknown: 1 },
  ]) check([round(), { original: arm(100), optimized: { ...arm(70), ...values } }], 'invalid');
  check([round(), Object.create(round())], 'invalid');
  let accessed = false;
  const pair = round();
  Object.defineProperty(pair.optimized, 'full', { get() { accessed = true; return 140; } });
  check([round(), pair], 'invalid');
  assert.equal(accessed, false);
});
