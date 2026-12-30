import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../eval/agent/nearby/score.mjs';

const charge = input => ({ input, output: 0, cacheRead: 0, cacheWrite: 0, extraCost: 0 });
function fixture() {
  const rows = [];
  for (const agent of ['codex', 'claude']) for (const arm of ['baseline', 'nearby']) {
    for (const repeat of [1, 2]) for (let i = 0; i < 8; i++) {
      const nearby = arm === 'nearby';
      rows.push({
        agent, arm, repeat, id: 'near-code-0' + (i + 1), language: ['en', 'es', 'fr', 'ja'][i % 4],
        status: 'complete', working: true, verified: true, edits: 1, hints: Number(nearby),
        calls: [charge(nearby ? (agent === 'codex' ? 70 : 50) : 100)],
      });
    }
  }
  return rows;
}

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12);

test('both inclusive targets require separate agents, both rounds and both prices', () => {
  const rows = fixture();
  const result = summarize(rows);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assert.deepEqual(summarize(rows.reverse()), result);
  assert.equal(result.uses, 200);
  assert.equal(result.setupCalls, 0);
  assert.deepEqual(result.codex.decision, { inconclusive: false, meets: true, stretch: false, label: 'Reached 30%' });
  assert.deepEqual(result.claude.decision, { inconclusive: false, meets: true, stretch: true, label: 'Reached 50%' });
  assert.deepEqual(result.codex.rounds.map(v => v.baseline.attempts), [8, 8]);
  assert.equal(result.codex.pooled.nearby.attempts, 16);
  assert.deepEqual(Object.keys(result.claude.languages), ['en', 'es', 'fr', 'ja']);
  for (const v of Object.values(result.claude.languages)) {
    assert.equal(v.nearby.successes, 4);
    assert.equal(v.nearby.hints, 4);
    assert.equal(v.baseline.hints, 0);
    close(v.savings, 0.50);
    close(v.fullSavings, 0.50);
  }
});

test('all charges count even for failures, edits and checks do not replace completed verified repairs', () => {
  const rows = fixture();
  const first = rows.filter(r => r.agent === 'codex' && r.repeat === 1);
  const [a, b, c, d, e] = first.filter(r => r.arm === 'nearby');
  a.working = false;
  b.verified = false;
  c.status = 'exit';
  d.status = 'limit';
  e.status = 'invalid';
  e.edits = 3;
  e.hints = 2;
  e.calls.push({ input: 5, output: 10, cacheRead: 120, cacheWrite: 8, extraCost: 0.001 });
  const { nearby, baseline, savings, fullSavings } = summarize(rows).codex.rounds[0];
  assert.equal(nearby.successes, 3);
  assert.equal(nearby.accuracy, 3 / 8);
  assert.equal(nearby.eventualSuccess, 3 / 8);
  assert.equal(nearby.working, 7);
  assert.equal(nearby.verified, 7);
  assert.deepEqual(nearby.statuses, { complete: 5, exit: 1, limit: 1, invalid: 1, unmetered: 0 });
  assert.equal(nearby.edits, 10);
  assert.equal(nearby.hints, 9);
  assert.equal(nearby.calls, 9);
  assert.equal(nearby.tokens, 703);
  close(nearby.cost, 0.001627);
  close(nearby.fullCost, 0.001735);
  close(nearby.costPerSuccess, 0.001627 / 3);
  close(nearby.fullCostPerSuccess, 0.001735 / 3);
  close(baseline.costPerSuccess, 0.0001);
  close(savings, 1 - 0.001627 / 3 / 0.0001);
  close(fullSavings, 1 - 0.001735 / 3 / 0.0001);
});

test('pair by task and repeat, retaining one-round accuracy regressions even if pooled accuracy holds', () => {
  const rows = fixture();
  for (const r of rows) {
    if (r.agent !== 'claude' || r.id !== 'near-code-04') continue;
    r.verified = (r.arm === 'baseline') === (r.repeat === 1);
  }
  const { claude } = summarize(rows.reverse());
  assert.equal(claude.rounds[0].accuracyHeld, false);
  assert.equal(claude.pooled.accuracyHeld, true);
  assert.equal(claude.pooled.wins, 1);
  assert.equal(claude.pooled.losses, 1);
  assert.equal(claude.languages.ja.nearby.successes, 3);
  assert.equal(claude.languages.en.nearby.successes, 4);
  assert.equal(claude.decision.inconclusive, true);
  assert.equal(claude.decision.meets, false);
});

test('unknown spend, no successes, and zero baseline cost cannot establish savings', () => {
  const rows = fixture();
  const first = rows.filter(r => r.agent === 'codex' && r.repeat === 1);
  first[0].status = first[1].status = 'unmetered';
  first[0].calls = [];
  const unknown = summarize(rows).codex;
  assert.equal(unknown.pooled.baseline.calls, 15);
  assert.equal(unknown.pooled.baseline.successes, 14);
  assert.equal(unknown.pooled.baseline.cost, null);
  assert.equal(unknown.pooled.baseline.fullCostPerSuccess, null);
  assert.equal(unknown.pooled.savings, null);
  assert.equal(unknown.pooled.fullSavings, null);
  assert.equal(unknown.decision.inconclusive, true);
  close(unknown.rounds[1].savings, 0.30);
  for (const r of first) {
    r.calls = [charge(r.arm === 'baseline' ? 0 : 50)];
    r.status = 'complete';
    r.working = r.arm === 'baseline';
  }
  const failed = summarize(rows).codex;
  assert.equal(failed.rounds[0].nearby.costPerSuccess, null);
  assert.equal(failed.rounds[0].nearby.fullCostPerSuccess, null);
  close(failed.rounds[0].nearby.cost, 0.0004);
  assert.equal(failed.rounds[0].savings, null);
  for (const r of first) r.working = true;
  const free = summarize(rows).codex;
  assert.equal(free.rounds[0].baseline.costPerSuccess, 0);
  assert.equal(free.rounds[0].savings, null);
  assert.equal(free.decision.inconclusive, true);
});

test('mixed rounds or cache assumptions stay inconclusive, consistent misses fall below target', () => {
  const rows = fixture();
  for (const r of rows.filter(r => r.arm === 'nearby')) {
    if (r.agent === 'codex') r.calls[0].input = r.repeat === 1 ? 60 : 71;
    else r.calls[0].cacheRead = 30;
  }
  const { codex, claude } = summarize(rows);
  assert.ok(codex.pooled.savings > 0.30);
  assert.ok(claude.pooled.savings > 0.30 && claude.pooled.fullSavings < 0.30);
  for (const result of [codex, claude]) {
    assert.equal(result.decision.inconclusive, true);
    assert.equal(result.decision.meets, false);
  }
  for (const r of rows) r.calls = [charge(100)];
  assert.equal(summarize(rows).codex.decision.label, 'Below target');
});

test('reject incomplete, duplicated, malformed or private records and unsafe charges', () => {
  const rows = fixture();
  assert.throws(() => summarize(rows.slice(1)), /64 trials/);
  assert.throws(() => summarize([rows[1], ...rows.slice(1)]), /Duplicate/);
  const replace = changes => summarize([{ ...rows[0], ...changes }, ...rows.slice(1)]);
  for (const changes of [
    { agent: 'other' }, { arm: 'other' }, { repeat: 3 }, { id: 'near-code-09' }, { language: 'es' },
    { status: 'partial' }, { working: 1 }, { verified: null }, { edits: 1.5 }, { hints: 1 },
    { arm: 'nearby', hints: 2 }, { hints: -1 }, { request: 'extra field' }, { calls: [] }, { calls: null },
  ]) assert.throws(() => replace(changes), /Invalid trial/);
  for (const change of [
    { extraCost: -1 }, { extraCost: Infinity }, { output: 0.1 }, { input: -1 }, { cacheRead: null },
    { cacheWrite: '1' }, { cacheRead: NaN }, { raw: true },
  ]) assert.throws(() => replace({ calls: [{ ...charge(1), ...change }] }), /Invalid usage/);
  assert.throws(() => replace({ calls: [charge(Number.MAX_SAFE_INTEGER)] }), /overflow/);
});
