import assert from 'node:assert/strict';
import test from 'node:test';
import { firstCheck, prior } from '../eval/agent/changes/prior.mjs';

const save = at => ({ tool: 'write_file', ok: true, at });
const check = (at, receivedAt, passes = 7) =>
  ({ tool: 'check', ok: passes === 8, passes, at, received: receivedAt !== null, receivedAt });

test('only a completed test of the first accepted save counts, even when writes share a turn', () => {
  const denied = { ...save(1), ok: false };
  const invalid = { tool: 'check', ok: false, at: 2 };
  assert.equal(firstCheck([denied, check(2, 3)], 8), null);
  assert.deepEqual(firstCheck([save(1), invalid, save(2), check(2, 3)], 8), { checked: false });
  assert.deepEqual(firstCheck([save(1), denied, check(2, 3, 8), save(3), check(3, 4)], 8),
    { checked: true, failed: false });
  assert.deepEqual(firstCheck([check(1, 2), save(2), { ...check(2, 3, 6), via: 'save' }, save(3)], 8), {
    checked: true, failed: true, at: 2, automatic: true, sameCount: false, startingRun: true,
    startingSeen: true, received: true, timely: true,
  });
});

test('counts can match a fixture with no prior receipt and a delayed result cannot inform an earlier save', () => {
  const late = firstCheck([check(1, 3), save(2), check(2, 4), save(3)], 8);
  assert.ok(late.sameCount && late.startingRun && late.received);
  assert.ok(!late.timely && !late.startingSeen);
  const unseen = firstCheck([save(1), check(2, null), check(3, 4)], 8);
  assert.ok(unseen.sameCount && !unseen.startingRun && !unseen.received && !unseen.timely);
  assert.throws(() => firstCheck([save(1), check(2, 3, 5)], 8), /Unexpected first check/);
  assert.throws(() => firstCheck([check(1, 2, 8), save(2), check(2, 3)], 8), /Unexpected starting/);
});

test('all seven public studies retain their matched blocks, missing charges and separate repair outcomes', async () => {
  const { rows, codex, claude } = await prior();
  assert.equal(rows.length, 72);
  assert.equal(new Set(rows.map(r => [r.name, r.agent, r.arm, r.repeat].join('/'))).size, 72);
  for (const r of rows) {
    assert.equal(r.attempts, 6);
    assert.equal(r.sameCount + r.lowerCount, r.failed);
    assert.ok(r.timely <= r.received && r.received <= r.failed && r.failed <= r.checked);
    assert.ok(r.timelyPassed <= r.timelyExecutable && r.passed <= r.executable);
    assert.ok(r.laterUSD <= r.knownUSD && r.fullLaterUSD <= r.fullKnownUSD);
  }
  const count = c => [c.attempts, c.unmetered, c.saves, c.checked, c.failed, c.sameCount, c.lowerCount,
    c.timely, c.passed, c.executable, c.knownUSD, c.laterUSD, c.fullKnownUSD, c.fullLaterUSD];
  assert.deepEqual(count(codex), [216, 8, 173, 121, 52, 38, 14, 41, 5, 8, 1.8893704, 0.4313841, 7.791448, 1.526901]);
  assert.deepEqual(count(claude), [216, 5, 195, 182, 88, 76, 12, 63, 3, 10, 2.0861349, 0.6278129, 4.897968, 1.633373]);
});
